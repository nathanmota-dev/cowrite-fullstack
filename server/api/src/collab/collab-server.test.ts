import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { connect, createServer, type Socket } from 'node:net'
import type { TCreatedShareLinkResponse, TDocumentResponse, TShareRole } from '@cowrite/contracts'
import { yDocToProsemirrorJSON } from '@tiptap/y-tiptap'
import { eq } from 'drizzle-orm'
import { Redis } from 'ioredis'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { FBuildApp } from '../app'
import { VAuth } from '../auth/auth'
import { VEnv } from '../config/env'
import { VDb, VSql } from '../db'
import { VDocUpdates, VDocuments, VSession, VShareLinks, VUser } from '../db/schema'
import * as VAccess from '../documents/document-access'
import { FMigrateContents } from '../scripts/migrate-document-contents'
import { FCreateGuest, FCreateSignedInUser, FPostJson, VWebOrigin } from '../test/auth-helpers'
import {
  FConnect,
  FListen,
  FPresenceLists,
  FRefusedStatus,
  FWaitForPresence,
  type ICollabClient,
} from '../test/collab-helpers'
import { FResetDatabase } from '../test/database'
import { VCollabMaxPayloadBytes } from './collab-server'
import { CUpdateBuffer, FLoadDocument } from './persistence'
import { FUpdate } from './protocol'
import { CRoomRegistry } from './room-registry'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

const VMissingId = '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10'

async function FRunContentMigration(VFile: string): Promise<void> {
  const VMigration = await readFile(new URL(`../../drizzle/${VFile}`, import.meta.url), 'utf8')
  await VSql.begin(async (VTransaction) => {
    await VTransaction.unsafe(VMigration).simple()
  })
}

interface IPersonSession {
  cookie: string
  userId: string
}

describe('collab server', () => {
  const VRooms = new CRoomRegistry(100)
  const VApp = FBuildApp({ logger: false }, { rooms: VRooms })
  let VBaseUrl: string
  let VAna: IPersonSession
  let VBia: IPersonSession
  let VDocument: TDocumentResponse
  let VDocumentUrl: string
  const VClients: ICollabClient[] = []

  beforeAll(async () => {
    VBaseUrl = await FListen(VApp)
  })
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    VDocument = await FCreateDocument()
    VDocumentUrl = FDocumentUrl(VDocument.id)
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    for (const VClient of VClients.splice(0)) VClient.socket.terminate()
    await vi.waitFor(() => expect(VRooms.MSize()).toBe(0))
  })

  function FDocumentUrl(VDocumentId: string): string {
    return `${VBaseUrl}/collab/${VDocumentId}`
  }

  async function FCreateDocument(): Promise<TDocumentResponse> {
    return (await FPostJson(VApp, '/documents', {}, VAna.cookie)).json()
  }

  async function FCreateLink(VDocumentId = VDocument.id): Promise<TCreatedShareLinkResponse> {
    const VUrl = `/documents/${VDocumentId}/share-links`
    return (await FPostJson(VApp, VUrl, { role: 'viewer' }, VAna.cookie)).json()
  }

  async function FInviteBia(VRole: TShareRole): Promise<void> {
    const VUrl = `/documents/${VDocument.id}/members`
    const VBody = { email: 'bia@example.com', role: VRole }
    expect((await FPostJson(VApp, VUrl, VBody, VAna.cookie)).statusCode).toBeLessThan(300)
  }

  async function FOpen(...VArgs: Parameters<typeof FConnect>): Promise<ICollabClient> {
    const VClient = await FConnect(...VArgs)
    VClients.push(VClient)
    return VClient
  }

  describe('distributed rooms', () => {
    const VOther = FBuildApp({ logger: false }, { rooms: new CRoomRegistry(150) })
    if (!VEnv.REDIS_URL) throw new Error('Distributed room tests require REDIS_URL')
    const VRedisUrl = new URL(VEnv.REDIS_URL)
    const VRedis = new Redis(VRedisUrl.href, { lazyConnect: true })
    let VOtherUrl: string
    beforeAll(async () => {
      await VRedis.connect()
      VOtherUrl = await FListen(VOther)
    })
    afterAll(async () => {
      VRedis.disconnect()
      await VOther.close()
    })
    async function FRemote(VCookie: string, VToken?: string) {
      return FOpen(`${VOtherUrl}/collab/${VDocument.id}`, { cookie: VCookie, linkToken: VToken })
    }
    async function FDelete(VPath: string) {
      const VResult = await VApp.inject({
        method: 'DELETE',
        url: `/documents/${VDocument.id}${VPath}`,
        headers: { cookie: VAna.cookie },
      })
      expect(VResult.statusCode).toBeLessThan(300)
    }

    it('syncs the unflushed prefix and subsequent edits without logging replicas', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      await VA.synced
      VA.doc.getText().insert(0, 'one')
      VA.socket.ping()
      await once(VA.socket, 'pong')
      expect(await VDb.select().from(VDocUpdates)).toHaveLength(0)
      const VB = await FRemote(VBia.cookie)
      await vi.waitFor(() => expect(VB.doc.getText().toString()).toBe('one'))
      VB.doc.getText().insert(3, ' two')
      await vi.waitFor(() => expect(VA.doc.getText().toString()).toBe('one two'))
      await vi.waitFor(async () => expect(await VDb.select().from(VDocUpdates)).toHaveLength(2), {
        timeout: 2000,
      })
      expect((await FLoadDocument(VDocument.id)).getText().toString()).toBe('one two')
    })

    it('recovers an edit held only by the surviving replica when the sender disappears', async () => {
      const VB = await FRemote(VAna.cookie)
      await VB.synced
      const VLost = new Y.Doc()
      VLost.getText().insert(0, 'unflushed')
      // The failed peer published this frame but never committed its batch.
      const VFrame = FUpdate(Y.encodeStateAsUpdate(VLost))
      await VRedis.publish(
        `doc:${VDocument.id}:sync`,
        JSON.stringify({
          type: 'sync',
          instanceId: VMissingId,
          frame: Buffer.from(VFrame).toString('base64'),
        }),
      )
      await vi.waitFor(() => expect(VB.doc.getText().toString()).toBe('unflushed'))
      const VRejoined = await FOpen(`${VOtherUrl}/collab/${VDocument.id}`, {
        cookie: VAna.cookie,
        doc: VLost,
      })
      await VRejoined.synced
      expect(await VDb.select().from(VDocUpdates)).toHaveLength(0)
      VB.socket.close()
      VRejoined.socket.close()
      await vi.waitFor(async () =>
        expect((await FLoadDocument(VDocument.id)).getText().toString()).toBe('unflushed'),
      )
    })
    it('discovers existing peers, merges tabs and removes departing peers', async () => {
      await FInviteBia('viewer')
      const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      const VB = await FRemote(VBia.cookie)
      await FWaitForPresence(VA, [VAna.userId, VBia.userId])
      await FWaitForPresence(VB, [VBia.userId, VAna.userId])
      const VTab = await FRemote(VAna.cookie)
      await FWaitForPresence(VTab, [VBia.userId, VAna.userId])
      VB.socket.close()
      await FWaitForPresence(VA, [VAna.userId])
    })
    it('delivers role changes and removals across apps', async () => {
      await FInviteBia('viewer')
      const VB = await FRemote(VBia.cookie)
      await FWaitForPresence(VB, [VBia.userId])
      await FInviteBia('editor')
      await vi.waitFor(() => expect(VB.messages).toContainEqual({ type: 'role', role: 'editor' }))
      await FDelete(`/members/${VBia.userId}`)
      expect(await VB.closed).toBe(4403)
    })
    it('revokes a link but retains membership until deletion', async () => {
      await FInviteBia('viewer')
      const VLink = (
        await FPostJson(
          VApp,
          `/documents/${VDocument.id}/share-links`,
          { role: 'editor' },
          VAna.cookie,
        )
      ).json<TCreatedShareLinkResponse>()
      const VGuest = await FCreateGuest(VApp)
      const VB = await FRemote(VBia.cookie, VLink.token)
      const VG = await FRemote(VGuest.cookie, VLink.token)
      await FDelete(`/share-links/${VLink.id}`)
      expect(await VG.closed).toBe(4403)
      await vi.waitFor(() => expect(VB.messages).toContainEqual({ type: 'role', role: 'viewer' }))
      await FDelete('')
      expect(await VB.closed).toBe(4403)
    })
    it('unsubscribes after rapid churn', async () => {
      const VChannel = `doc:${VDocument.id}:presence`
      for (let VIndex = 0; VIndex < 5; VIndex++) {
        const VA = await FRemote(VAna.cookie)
        VA.socket.close()
        await VA.closed
      }
      await vi.waitFor(async () =>
        expect(await VRedis.pubsub('NUMSUB', VChannel, `perm:${VDocument.id}`)).toEqual([
          VChannel,
          0,
          `perm:${VDocument.id}`,
          0,
        ]),
      )
    })
    it('drops invalid announcements and ages out a silent instance', async () => {
      const VShort = FBuildApp({ logger: false }, { presenceTtlMs: 250 })
      try {
        const VA = await FOpen(`${await FListen(VShort)}/collab/${VDocument.id}`, {
          cookie: VAna.cookie,
        })
        const VChannel = `doc:${VDocument.id}:presence`
        await vi.waitFor(async () => expect(await VRedis.publish(VChannel, '{')).toBe(1))
        const VMessage = {
          type: 'presence',
          instanceId: VMissingId,
          users: [{ userId: VBia.userId, name: 'Bia', isAnonymous: false }],
        }
        await VRedis.publish(VChannel, JSON.stringify({ ...VMessage, users: [{}] }))
        await VRedis.publish(VChannel, JSON.stringify(VMessage))
        await FWaitForPresence(VA, [VAna.userId, VBia.userId])
        await FWaitForPresence(VA, [VAna.userId])
      } finally {
        await VShort.close()
      }
    })
    it('rechecks a revoked session and expired link after a transient failure', async () => {
      const VShort = FBuildApp({ logger: false }, { revalidateMs: 100 })
      try {
        const VUrl = `${await FListen(VShort)}/collab/${VDocument.id}`
        const VLink = await FCreateLink()
        const VA = await FOpen(VUrl, { cookie: VAna.cookie })
        const VB = await FOpen(VUrl, { cookie: VBia.cookie, linkToken: VLink.token })
        const VSpy = vi.spyOn(VAccess, 'FResolveDocumentRole').mockRejectedValueOnce(new Error())
        await vi.waitFor(() => expect(VSpy.mock.calls.length).toBeGreaterThan(2))
        expect(VA.socket.readyState).toBe(1)
        expect(VB.socket.readyState).toBe(1)
        await VDb.delete(VSession).where(eq(VSession.userId, VAna.userId))
        await VDb.update(VShareLinks)
          .set({ expiresAt: new Date(0) })
          .where(eq(VShareLinks.id, VLink.id))
        expect(await Promise.all([VA.closed, VB.closed])).toEqual([4403, 4403])
      } finally {
        await VShort.close()
      }
    })
    it('keeps local rooms and invites working while Redis is unreachable and recovers', async () => {
      let VOffline = true
      const VProxy = createServer((VSocket: Socket) => {
        if (VOffline) {
          VSocket.destroy()
          return
        }
        const VTarget = connect(Number(VRedisUrl.port), VRedisUrl.hostname)
        VSocket.on('close', () => VTarget.destroy())
        VSocket.on('error', () => VTarget.destroy())
        VTarget.on('error', () => VSocket.destroy())
        VSocket.pipe(VTarget).pipe(VSocket)
      })
      VProxy.listen(0, '127.0.0.1')
      await once(VProxy, 'listening')
      const VAddress = VProxy.address()
      if (!VAddress || typeof VAddress === 'string') throw new Error()
      const VLocal = FBuildApp(
        { logger: false },
        { redisUrl: `redis://127.0.0.1:${VAddress.port}` },
      )
      try {
        const VA = await FOpen(`${await FListen(VLocal)}/collab/${VDocument.id}`, {
          cookie: VAna.cookie,
        })
        await FWaitForPresence(VA, [VAna.userId])
        expect(
          (
            await FPostJson(
              VLocal,
              `/documents/${VDocument.id}/members`,
              { email: 'bia@example.com', role: 'viewer' },
              VAna.cookie,
            )
          ).statusCode,
        ).toBeLessThan(300)
        const VB = await FRemote(VBia.cookie)
        await Promise.all([VA.synced, VB.synced])
        VA.doc.getText().insert(0, 'offline')
        VOffline = false
        await vi.waitFor(() => expect(VB.doc.getText().toString()).toBe('offline'), {
          timeout: 3000,
        })
        await FWaitForPresence(VA, [VAna.userId, VBia.userId])
        await FWaitForPresence(VB, [VBia.userId, VAna.userId])
      } finally {
        await VLocal.close()
        VProxy.close()
      }
    })
  })
  describe('upgrade', () => {
    it('refuses without a session', async () => {
      expect(await FRefusedStatus(VDocumentUrl)).toBe(401)
    })

    it('answers the same without a role and for a document that does not exist', async () => {
      expect(await FRefusedStatus(VDocumentUrl, { cookie: VBia.cookie })).toBe(403)
      expect(await FRefusedStatus(FDocumentUrl(VMissingId), { cookie: VBia.cookie })).toBe(403)
    })

    it.each([
      null,
      'null',
      'https://evil.example',
      'http://localhost:5174',
      `${VWebOrigin}.evil.io`,
    ])('refuses the origin %s, even with the session of the owner', async (VOrigin) => {
      expect(await FRefusedStatus(VDocumentUrl, { cookie: VAna.cookie, origin: VOrigin })).toBe(403)
    })

    it('answers 404 for another path and for an id that is not a uuid', async () => {
      for (const VPath of ['/', '/collab', '/collab/', '/collab/abc', `/documents/${VMissingId}`]) {
        expect(await FRefusedStatus(`${VBaseUrl}${VPath}`, { cookie: VAna.cookie })).toBe(404)
      }
      expect(await FRefusedStatus(`${VDocumentUrl}/more`, { cookie: VAna.cookie })).toBe(404)
    })

    it('accepts the owner and every role of a member', async () => {
      await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      for (const VRole of ['editor', 'commenter', 'viewer'] as const) {
        await FInviteBia(VRole)
        const VClient = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
        await FWaitForPresence(VClient, [VAna.userId, VBia.userId])
      }
    })

    it('accepts a guest with a valid link and refuses them without it', async () => {
      const VGuest = await FCreateGuest(VApp)
      const VLink = await FCreateLink()

      expect(await FRefusedStatus(VDocumentUrl, { cookie: VGuest.cookie })).toBe(403)
      const VClient = await FOpen(VDocumentUrl, { cookie: VGuest.cookie, linkToken: VLink.token })

      await FWaitForPresence(VClient, [VGuest.userId])
      expect(FPresenceLists(VClient)).toEqual([
        [{ userId: VGuest.userId, name: VGuest.name, isAnonymous: true }],
      ])
    })

    it('refuses a link that was revoked, expired or made for another document', async () => {
      const VGuest = await FCreateGuest(VApp)
      const VRevoked = await FCreateLink()
      await VApp.inject({
        method: 'DELETE',
        url: `/documents/${VDocument.id}/share-links/${VRevoked.id}`,
        headers: { cookie: VAna.cookie },
      })
      const VExpired = await FCreateLink()
      await VDb.update(VShareLinks)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(VShareLinks.id, VExpired.id))
      const VOther = await FCreateLink((await FCreateDocument()).id)

      for (const { token: VToken } of [VRevoked, VExpired, VOther]) {
        expect(
          await FRefusedStatus(VDocumentUrl, { cookie: VGuest.cookie, linkToken: VToken }),
        ).toBe(403)
      }
    })

    it('answers 500 for an unexpected error and keeps working', async () => {
      vi.spyOn(VAuth.api, 'getSession').mockRejectedValueOnce(new Error('database down'))

      expect(await FRefusedStatus(VDocumentUrl, { cookie: VAna.cookie })).toBe(500)
      await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    })

    it('survives a client that resets the connection during the checks', async () => {
      const VGetSession = VAuth.api.getSession
      let VRelease = () => {}
      const VGate = new Promise<void>((VResolve) => {
        VRelease = VResolve
      })
      const VSpy = vi.spyOn(VAuth.api, 'getSession').mockImplementationOnce((async (
        VInput: Parameters<typeof VGetSession>[0],
      ) => {
        await VGate
        return VGetSession(VInput)
      }) as never)

      const { hostname: VHost, port: VPort, pathname: VPath } = new URL(VDocumentUrl)
      const VRaw = connect(Number(VPort), VHost)
      await once(VRaw, 'connect')
      VRaw.write(
        `GET ${VPath} HTTP/1.1\r\nHost: ${VHost}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
          `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n` +
          `Origin: ${VWebOrigin}\r\nCookie: ${VAna.cookie}\r\n\r\n`,
      )
      await vi.waitFor(() => expect(VSpy).toHaveBeenCalled())
      VRaw.resetAndDestroy()
      await once(VRaw, 'close')
      VRelease()

      // Only the next person is in the room: the one who left never joined.
      await FInviteBia('viewer')
      const VClient = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      await FWaitForPresence(VClient, [VBia.userId])
      expect(FPresenceLists(VClient)).toHaveLength(1)
    })
  })

  describe('presence', () => {
    beforeEach(() => FInviteBia('viewer'))

    it('tells who is here when someone arrives and when they leave', async () => {
      const VAnaClient = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      await FWaitForPresence(VAnaClient, [VAna.userId])
      const VBiaClient = await FOpen(VDocumentUrl, { cookie: VBia.cookie })

      await FWaitForPresence(VAnaClient, [VAna.userId, VBia.userId])
      await FWaitForPresence(VBiaClient, [VAna.userId, VBia.userId])

      VBiaClient.socket.close()
      await FWaitForPresence(VAnaClient, [VAna.userId])
    })

    it('counts a person with two tabs once, until the last one closes', async () => {
      const VAnaClient = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      const VFirstTab = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      await FWaitForPresence(VAnaClient, [VAna.userId, VBia.userId])
      const VListsBefore = FPresenceLists(VAnaClient).length

      const VSecondTab = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      await FWaitForPresence(VSecondTab, [VAna.userId, VBia.userId])
      VFirstTab.socket.close()
      await VFirstTab.closed
      expect(FPresenceLists(VAnaClient)).toHaveLength(VListsBefore)

      VSecondTab.socket.close()
      await FWaitForPresence(VAnaClient, [VAna.userId])
      expect(FPresenceLists(VAnaClient)).toHaveLength(VListsBefore + 1)
    })

    it('keeps documents apart', async () => {
      const VOther = await FCreateDocument()
      const VHere = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      const VThere = await FOpen(FDocumentUrl(VOther.id), { cookie: VAna.cookie })

      await FWaitForPresence(VHere, [VBia.userId])
      await FWaitForPresence(VThere, [VAna.userId])
      expect(FPresenceLists(VHere)).toHaveLength(1)
      expect(FPresenceLists(VThere)).toHaveLength(1)
    })

    it('puts the same document in one room, however the id is written', async () => {
      await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      const VClient = await FOpen(FDocumentUrl(VDocument.id.toUpperCase()), {
        cookie: VBia.cookie,
      })

      await FWaitForPresence(VClient, [VAna.userId, VBia.userId])
    })

    it('takes the name from the session and never sends the email', async () => {
      await VDb.update(VUser).set({ name: 'Ana Lima' }).where(eq(VUser.id, VAna.userId))
      const VClient = await FOpen(VDocumentUrl, { cookie: VAna.cookie })

      await FWaitForPresence(VClient, [VAna.userId])
      expect(FPresenceLists(VClient)).toEqual([
        [{ userId: VAna.userId, name: 'Ana Lima', isAnonymous: false }],
      ])
      expect(VClient.frames.join()).not.toContain('example.com')
    })
  })

  describe('client messages', () => {
    it('ignores text and invalid JSON', async () => {
      await FInviteBia('viewer')
      const VAnaClient = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      const VBiaClient = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      await FWaitForPresence(VAnaClient, [VAna.userId, VBia.userId])
      const VFramesBefore = VAnaClient.frames.length

      VBiaClient.socket.send(JSON.stringify({ type: 'presence', users: [], name: 'Mallory' }))
      VBiaClient.socket.send('{not json')

      // The server answers the ping only after it reads the messages sent before it.
      VBiaClient.socket.ping()
      await once(VBiaClient.socket, 'pong')

      expect(VAnaClient.frames).toHaveLength(VFramesBefore)
      expect(VBiaClient.socket.readyState).toBe(VBiaClient.socket.OPEN)
    })

    it('closes the connection that sends more than the limit', async () => {
      const VClient = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      VClient.socket.on('error', () => {})

      VClient.socket.send(Buffer.alloc(VCollabMaxPayloadBytes + 1))

      expect(await VClient.closed).toBe(1009)
      await vi.waitFor(() => expect(VRooms.MSize()).toBe(0))
    })
  })

  it('closes only the malformed sender', async () => {
    const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    const VB = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    VA.socket.send(FUpdate(new Uint8Array([255])))
    expect(await VA.closed).toBe(1007)
    await VB.synced
    expect(VB.socket.readyState).toBe(1)
  })

  it('merges simultaneous edits and syncs late readers', async () => {
    await FInviteBia('editor')
    const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    const VB = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
    await Promise.all([VA.synced, VB.synced])
    VA.doc.getText().insert(0, 'a')
    VB.doc.getText().insert(0, 'b')
    await vi.waitFor(() => expect(VA.doc.getText().length).toBe(2))
    const VC = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    await VC.synced
    for (const VPeer of [VB, VC])
      expect(VPeer.doc.getText().toString()).toBe(VA.doc.getText().toString())
  })

  it.each(['viewer', 'commenter'] as const)(
    'rejects %s updates after a downgrade',
    async (VRole) => {
      await FInviteBia('editor')
      const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      const VB = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      await VB.synced
      await FInviteBia(VRole)
      await vi.waitFor(() => expect(VB.messages).toContainEqual({ type: 'role', role: VRole }))
      VB.doc.getText().insert(0, 'bad')
      VB.doc.getText().insert(0, 'again')
      VB.socket.ping()
      await once(VB.socket, 'pong')
      expect(VB.messages.filter((VMsg) => VMsg.type === 'permission-denied')).toEqual([
        { type: 'permission-denied', reason: 'read-only' },
      ])
      VB.socket.close()
      await VB.closed
      expect(VA.doc.getText().length).toBe(0)
      expect(await VDb.select().from(VDocUpdates)).toHaveLength(0)
    },
  )

  it('accepts edits from anonymous editors', async () => {
    const VGuest = await FCreateGuest(VApp)
    const VLink = (
      await FPostJson(
        VApp,
        `/documents/${VDocument.id}/share-links`,
        { role: 'editor' },
        VAna.cookie,
      )
    ).json<TCreatedShareLinkResponse>()
    const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    const VB = await FOpen(VDocumentUrl, { cookie: VGuest.cookie, linkToken: VLink.token })
    await VB.synced
    VB.doc.getText().insert(0, 'guest')
    await vi.waitFor(() => expect(VA.doc.getText().toString()).toBe('guest'))
  })

  it('flushes at 50, retries failed batches and discards deleted documents', async () => {
    const VBuffer = new CUpdateBuffer(VDocument.id, VApp.log)
    const VDoc = new Y.Doc()
    VDoc.on('update', (VBytes: Uint8Array) => VBuffer.MAdd(VBytes))
    const VWrite = vi.spyOn(VDb, 'transaction')
    for (let VI = 0; VI < 50; VI++) VDoc.getText().insert(0, 'x')
    expect(VWrite).toHaveBeenCalledTimes(1)
    await VBuffer.MFlush()
    VWrite.mockRejectedValueOnce(new Error('offline'))
    VDoc.getText().insert(0, 'y')
    expect(await VBuffer.MFlush()).toBe(false)
    expect(await VBuffer.MFlush()).toBe(true)
    expect((await FLoadDocument(VDocument.id)).getText().length).toBe(51)
    VDoc.getText().insert(0, 'z')
    await VDb.delete(VDocuments).where(eq(VDocuments.id, VDocument.id))
    expect(await VBuffer.MFlush()).toBe(true)
    expect(await VDb.select().from(VDocUpdates)).toHaveLength(0)
  })

  it('preserves rich content through conversion and blocks dropping pending legacy rows', async () => {
    const VText = { type: 'text', text: 'hello' }
    const VContent = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [VText] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ ...VText, marks: [{ type: 'bold' }, { type: 'italic' }] }],
                },
              ],
            },
          ],
        },
        { type: 'codeBlock', attrs: { language: 'js' }, content: [VText] },
      ],
    }
    async function FInsertLegacyContent(VDocumentId: string) {
      await VSql`insert into document_contents (document_id, content)
        values (${VDocumentId}, ${JSON.stringify(VContent)}::jsonb)`
    }

    // Global setup applies all migrations. Recreate the legacy table to test the upgrade.
    await FRunContentMigration('0003_document_contents.sql')
    const VDropMigration = '0005_drop_document_contents.sql'
    try {
      await FInsertLegacyContent(VDocument.id)
      expect(await FMigrateContents(true)).toEqual({ converted: 1, skipped: 0, failed: 0 })
      expect(await FMigrateContents(false)).toEqual({ converted: 1, skipped: 0, failed: 0 })

      const VPending = await FCreateDocument()
      await FInsertLegacyContent(VPending.id)
      await expect(FRunContentMigration(VDropMigration)).rejects.toThrow(
        'Cannot drop document_contents while legacy documents are missing doc_updates',
      )

      expect(await FMigrateContents(false)).toEqual({ converted: 1, skipped: 1, failed: 0 })
      expect(await FMigrateContents(false)).toEqual({ converted: 0, skipped: 2, failed: 0 })
      await FRunContentMigration(VDropMigration)
      const [VTable] = await VSql`select to_regclass('document_contents') as "legacyTable"`
      expect(VTable).toEqual({ legacyTable: null })
      expect(await VDb.select().from(VDocUpdates)).toHaveLength(2)
    } finally {
      await VSql`drop table if exists document_contents`
    }
    const VA = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    await VA.synced
    expect(yDocToProsemirrorJSON(VA.doc, 'default')).toMatchObject(VContent)
  })
})

describe('collab server lifecycle', () => {
  beforeEach(() => FResetDatabase())

  async function FSetup(VOptions: Parameters<typeof FBuildApp>[1]) {
    const VApp = FBuildApp({ logger: false }, VOptions)
    const VBaseUrl = await FListen(VApp)
    const VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    const VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    const VDocument: TDocumentResponse = (
      await FPostJson(VApp, '/documents', {}, VAna.cookie)
    ).json()
    const VMembersUrl = `/documents/${VDocument.id}/members`
    await FPostJson(VApp, VMembersUrl, { email: 'bia@example.com', role: 'viewer' }, VAna.cookie)
    return { app: VApp, url: `${VBaseUrl}/collab/${VDocument.id}`, ana: VAna, bia: VBia }
  }

  it('drops a client that does not answer the ping and keeps the others', async () => {
    const VTest = await FSetup({ heartbeatIntervalMs: 100 })
    try {
      const VAlive = await FConnect(VTest.url, { cookie: VTest.ana.cookie })
      const VDead = await FConnect(VTest.url, { cookie: VTest.bia.cookie, autoPong: false })
      await FWaitForPresence(VAlive, [VTest.ana.userId, VTest.bia.userId])

      expect(await VDead.closed).toBe(1006)
      await FWaitForPresence(VAlive, [VTest.ana.userId])
      expect(VAlive.messages).toContainEqual({ type: 'heartbeat' })
      expect(VAlive.socket.readyState).toBe(VAlive.socket.OPEN)
    } finally {
      await VTest.app.close()
    }
  })

  it('closes with clients connected, telling them to come back', async () => {
    const VTest = await FSetup({})
    const VClients = [
      await FConnect(VTest.url, { cookie: VTest.ana.cookie }),
      await FConnect(VTest.url, { cookie: VTest.bia.cookie }),
    ]

    const VA = VClients[0]
    if (!VA) throw new Error()
    await VA.synced
    VA.doc.getText().insert(0, 'shutdown')
    await vi.waitFor(() => expect(VClients[1]?.doc.getText().length).toBe(8))
    await VTest.app.close()
    expect((await FLoadDocument(VTest.url.split('/').at(-1) ?? '')).getText().toString()).toBe(
      'shutdown',
    )

    expect(await Promise.all(VClients.map((VClient) => VClient.closed))).toEqual([1001, 1001])
  })

  it('cuts a client that does not finish closing', async () => {
    const VTest = await FSetup({ closeTimeoutMs: 100 })
    const VStuck = await FConnect(VTest.url, { cookie: VTest.ana.cookie })
    // Stops reading, so the close frame is never answered.
    VStuck.socket.pause()

    const VStart = performance.now()
    await VTest.app.close()

    expect(performance.now() - VStart).toBeLessThan(3000)
    VStuck.socket.terminate()
  })
})
