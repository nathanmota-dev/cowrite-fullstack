import { type TDocumentResponse, VCollabTrackedUpdateFrame } from '@cowrite/contracts'
import * as E from 'lib0/encoding'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { FBuildApp } from '../app'
import { VDb } from '../db'
import { FCreateSignedInUser, FPostJson } from '../test/auth-helpers'
import { FConnect, FCursors, FListen, FSendCursor, FWaitForPresence } from '../test/collab-helpers'
import { FResetDatabase } from '../test/database'
import { FLoadDocument } from './persistence'
import { FRedisBus } from './redis-bus'
import { CRoomRegistry } from './room-registry'

vi.hoisted(() => {
  vi.stubEnv('COLLAB_REDIS_ENABLED', 'false')
  vi.stubEnv('REDIS_URL', undefined)
})

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))
vi.mock('./redis-bus', () => ({
  FRedisBus: vi.fn(() => {
    throw new Error('Local collaboration must not open Redis connections')
  }),
}))

describe('collaboration with Redis disabled', () => {
  const VApps = new Set<ReturnType<typeof FBuildApp>>()

  beforeEach(() => FResetDatabase())
  afterEach(async () => {
    vi.restoreAllMocks()
    await Promise.all([...VApps].map((VApp) => VApp.close()))
    VApps.clear()
  })
  afterAll(() => vi.unstubAllEnvs())

  async function FStart() {
    const VRooms = new CRoomRegistry(100)
    const VApp = FBuildApp({ logger: false }, { rooms: VRooms })
    VApps.add(VApp)
    const VBaseUrl = await FListen(VApp)
    return { app: VApp, rooms: VRooms, baseUrl: VBaseUrl }
  }

  async function FSetup() {
    const VServer = await FStart()
    const VOwner = await FCreateSignedInUser(VServer.app, 'ana@example.com')
    const VDocument = (
      await FPostJson(VServer.app, '/documents', {}, VOwner.cookie)
    ).json<TDocumentResponse>()
    return {
      ...VServer,
      owner: VOwner,
      id: VDocument.id,
      url: `${VServer.baseUrl}/collab/${VDocument.id}`,
    }
  }

  it('shares content, presence and cursors locally and enforces a role change', async () => {
    const { app: VApp, owner: VOwner, id: VId, url: VUrl } = await FSetup()
    expect((await VApp.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200)
    expect(FRedisBus).not.toHaveBeenCalled()

    const VEditor = await FCreateSignedInUser(VApp, 'bia@example.com')
    const VMemberUrl = `/documents/${VId}/members`
    const VInvite = await FPostJson(
      VApp,
      VMemberUrl,
      { email: 'bia@example.com', role: 'editor' },
      VOwner.cookie,
    )
    expect(VInvite.statusCode).toBeLessThan(300)
    const VA = await FConnect(VUrl, { cookie: VOwner.cookie })
    const VB = await FConnect(VUrl, { cookie: VEditor.cookie })
    await Promise.all([VA.synced, VB.synced])
    await FWaitForPresence(VA, [VOwner.userId, VEditor.userId])
    await FWaitForPresence(VB, [VOwner.userId, VEditor.userId])

    VB.doc.getText().insert(0, 'local')
    const VCursor = { cursor: { anchor: { type: null, tname: 'default', item: null, assoc: 0 } } }
    FSendCursor(VA, VCursor)
    const VAwareness = { ...VCursor, user: { id: VOwner.userId, name: '' } }
    await vi.waitFor(() => {
      expect(VA.doc.getText().toString()).toBe('local')
      expect(FCursors(VB).get(VA.awareness.clientID)).toEqual(VAwareness)
    })

    const VLate = await FConnect(VUrl, { cookie: VEditor.cookie })
    await VLate.synced
    expect(VLate.doc.getText().toString()).toBe('local')
    await FWaitForPresence(VLate, [VOwner.userId, VEditor.userId])
    await vi.waitFor(() => expect(FCursors(VLate).get(VA.awareness.clientID)).toEqual(VAwareness))

    const VDowngrade = await FPostJson(
      VApp,
      VMemberUrl,
      { email: 'bia@example.com', role: 'viewer' },
      VOwner.cookie,
    )
    expect(VDowngrade.statusCode).toBeLessThan(300)
    await vi.waitFor(() => expect(VB.messages).toContainEqual({ type: 'role', role: 'viewer' }))
    VB.doc.getText().insert(0, 'blocked')
    await vi.waitFor(() =>
      expect(VB.messages).toContainEqual({ type: 'permission-denied', reason: 'read-only' }),
    )
    expect(VA.doc.getText().toString()).toBe('local')
  })

  it('reloads persisted edits after shutdown and gets offline edits from the client', async () => {
    const { app: VApp, owner: VOwner, id: VId, url: VUrl } = await FSetup()
    const VClient = await FConnect(VUrl, { cookie: VOwner.cookie })
    const VObserver = await FConnect(VUrl, { cookie: VOwner.cookie })
    await Promise.all([VClient.synced, VObserver.synced])
    VClient.doc.getText().insert(0, 'saved')
    await vi.waitFor(() => expect(VObserver.doc.getText().toString()).toBe('saved'))
    await VApp.close()
    VApps.delete(VApp)
    expect(await VClient.closed).toBe(1001)
    VClient.doc.getText().insert(5, ' offline')

    const { baseUrl: VNewBaseUrl } = await FStart()
    const VNewUrl = `${VNewBaseUrl}/collab/${VId}`
    const VFresh = await FConnect(VNewUrl, { cookie: VOwner.cookie })
    await VFresh.synced
    expect(VFresh.doc.getText().toString()).toBe('saved')

    const VBack = await FConnect(VNewUrl, { cookie: VOwner.cookie, doc: VClient.doc })
    await VBack.synced
    await vi.waitFor(() => expect(VFresh.doc.getText().toString()).toBe('saved offline'))
  })

  it('confirms tracked updates only after writing and also confirms idempotent replays', async () => {
    const { id: VId, owner: VOwner, url: VUrl } = await FSetup()
    const VClient = await FConnect(VUrl, { cookie: VOwner.cookie })
    const VObserver = await FConnect(VUrl, { cookie: VOwner.cookie })
    await Promise.all([VClient.synced, VObserver.synced])
    expect(VClient.messages).toContainEqual({ type: 'save-support' })

    const VDoc = new Y.Doc()
    VDoc.getText().insert(0, 'tracked')
    const VUpdate = Y.encodeStateAsUpdate(VDoc)
    VDoc.destroy()
    const FSendTracked = (VUpdateId: number) => {
      const VEncoder = E.createEncoder()
      E.writeVarUint(VEncoder, VCollabTrackedUpdateFrame)
      E.writeVarUint(VEncoder, VUpdateId)
      E.writeVarUint8Array(VEncoder, VUpdate)
      VClient.socket.send(E.toUint8Array(VEncoder))
    }
    const VWrite = vi.spyOn(VDb, 'transaction').mockRejectedValueOnce(new Error('write failed'))
    FSendTracked(1)
    await vi.waitFor(() => expect(VObserver.doc.getText().toString()).toBe('tracked'))
    await vi.waitFor(() => expect(VWrite).toHaveBeenCalledTimes(1))
    expect(VClient.messages).not.toContainEqual({ type: 'saved', updateId: 1 })
    await vi.waitFor(
      () => expect(VClient.messages).toContainEqual({ type: 'saved', updateId: 1 }),
      { timeout: 3000 },
    )
    expect((await FLoadDocument(VId)).getText().toString()).toBe('tracked')

    FSendTracked(2)
    await vi.waitFor(
      () => expect(VClient.messages).toContainEqual({ type: 'saved', updateId: 2 }),
      { timeout: 3000 },
    )
    expect((await FLoadDocument(VId)).getText().toString()).toBe('tracked')
  })

  it('keeps an idle room until the last edit is persisted after a write failure', async () => {
    const { owner: VOwner, id: VId, url: VUrl, rooms: VRooms } = await FSetup()
    const VClient = await FConnect(VUrl, { cookie: VOwner.cookie })
    const VObserver = await FConnect(VUrl, { cookie: VOwner.cookie })
    await Promise.all([VClient.synced, VObserver.synced])

    let FReleaseWrite: (() => void) | undefined
    const VPendingWrite = new Promise<void>((VResolve) => {
      FReleaseWrite = VResolve
    })
    const VWrite = vi.spyOn(VDb, 'transaction').mockImplementationOnce(async () => {
      await VPendingWrite
      throw new Error('Postgres temporarily unavailable')
    })
    try {
      VClient.doc.getText().insert(0, 'retry')
      await vi.waitFor(() => expect(VObserver.doc.getText().toString()).toBe('retry'))
      VClient.socket.close()
      VObserver.socket.close()
      await Promise.all([VClient.closed, VObserver.closed])
      await vi.waitFor(() => expect(VWrite).toHaveBeenCalled())
      expect(VRooms.MSize()).toBe(1)
    } finally {
      FReleaseWrite?.()
    }

    await vi.waitFor(() => expect(VRooms.MSize()).toBe(0))
    const VStored = await FLoadDocument(VId)
    expect(VStored.getText().toString()).toBe('retry')
    VStored.destroy()
  })
})
