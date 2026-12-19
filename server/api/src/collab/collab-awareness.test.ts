import { once } from 'node:events'
import type { TDocumentResponse, TShareRole } from '@cowrite/contracts'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { FBuildApp } from '../app'
import { VDb } from '../db'
import { VDocUpdates } from '../db/schema'
import { FCreateGuest, FCreateSignedInUser, FPostJson } from '../test/auth-helpers'
import {
  FConnect,
  FCursors,
  FListen,
  FSendCursor,
  type ICollabClient,
} from '../test/collab-helpers'
import { FResetDatabase } from '../test/database'
import { FAwarenessFrame, FEncodeAwareness } from './protocol'
import { VMaxAwarenessBytes } from './room'
import { CRoomRegistry } from './room-registry'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

const VCursor = { cursor: { anchor: { type: null, tname: 'default', item: null, assoc: 0 } } }

describe('collab awareness and rate limit', () => {
  const VRooms = [new CRoomRegistry(100), new CRoomRegistry(100), new CRoomRegistry(100)]
  const VApp = FBuildApp({ logger: false }, { rooms: VRooms[0] })
  const VOther = FBuildApp({ logger: false }, { rooms: VRooms[1] })
  // Short enough for a test to see a connection closed for staying over the limit.
  const VLimited = FBuildApp(
    { logger: false },
    { rooms: VRooms[2], rateLimit: { closeAfterMs: 1_500 } },
  )
  let VUrls: string[] = []
  let VAna: { cookie: string; userId: string }
  let VBia: { cookie: string; userId: string }
  let VDocument: TDocumentResponse
  const VClients: ICollabClient[] = []

  beforeAll(async () => {
    VUrls = await Promise.all([VApp, VOther, VLimited].map(FListen))
  })
  afterAll(() => Promise.all([VApp, VOther, VLimited].map((VInstance) => VInstance.close())))
  beforeEach(async () => {
    await FResetDatabase()
    VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    VDocument = (await FPostJson(VApp, '/documents', {}, VAna.cookie)).json()
  })
  afterEach(async () => {
    for (const VClient of VClients.splice(0)) VClient.socket.terminate()
    await vi.waitFor(() => expect(VRooms.map((VRoom) => VRoom.MSize())).toEqual([0, 0, 0]))
  })

  /** Opens the document on instance `VInstance` (0, 1 or 2) and waits for the content. */
  async function FOpen(
    VCookie: string,
    VOptions: { instance?: number; linkToken?: string; doc?: Y.Doc } = {},
  ) {
    const VUrl = `${VUrls[VOptions.instance ?? 0]}/collab/${VDocument.id}`
    const VClient = await FConnect(VUrl, { cookie: VCookie, ...VOptions })
    VClients.push(VClient)
    await VClient.synced
    return VClient
  }

  async function FInviteBia(VRole: TShareRole) {
    const VBody = { email: 'bia@example.com', role: VRole }
    const VResult = await FPostJson(VApp, `/documents/${VDocument.id}/members`, VBody, VAna.cookie)
    expect(VResult.statusCode).toBeLessThan(300)
  }

  async function FLink(VRole: TShareRole): Promise<string> {
    const VUrl = `/documents/${VDocument.id}/share-links`
    return (await FPostJson(VApp, VUrl, { role: VRole }, VAna.cookie)).json().token
  }

  /** Waits until `VClient` sees exactly these people's cursors. */
  async function FWaitForCursors(VClient: ICollabClient, VUserIds: string[]) {
    await vi.waitFor(() =>
      expect(
        [...FCursors(VClient).values()].map((VState) => (VState.user as { id: string }).id).sort(),
      ).toEqual([...VUserIds].sort()),
    )
  }

  function FSendRaw(VClient: ICollabClient, VEntries: Parameters<typeof FEncodeAwareness>[0]) {
    VClient.socket.send(FAwarenessFrame(FEncodeAwareness(VEntries)))
  }

  describe('awareness', () => {
    it('shows a cursor to the others, on this and on another instance', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      const VB = await FOpen(VBia.cookie)
      const VRemote = await FOpen(VBia.cookie, { instance: 1 })

      FSendCursor(VA, VCursor)

      for (const VClient of [VB, VRemote]) {
        await FWaitForCursors(VClient, [VAna.userId])
        expect(FCursors(VClient).get(VA.awareness.clientID)).toEqual({
          ...VCursor,
          user: { id: VAna.userId, name: '' },
        })
      }
    })

    it('shows the cursor of a viewer and of a commenter guest', async () => {
      await FInviteBia('viewer')
      const VGuest = await FCreateGuest(VApp)
      const VA = await FOpen(VAna.cookie)
      const VViewer = await FOpen(VBia.cookie)
      const VCommenter = await FOpen(VGuest.cookie, { linkToken: await FLink('commenter') })

      FSendCursor(VViewer, VCursor)
      FSendCursor(VCommenter, VCursor)

      await FWaitForCursors(VA, [VBia.userId, VGuest.userId])
      expect(FCursors(VA).get(VCommenter.awareness.clientID)?.user).toEqual({
        id: VGuest.userId,
        name: VGuest.name,
      })
    })

    it('gives who arrives later the current cursors, also from another instance', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      FSendCursor(VA, VCursor)
      const VWatcher = await FOpen(VAna.cookie)
      await FWaitForCursors(VWatcher, [VAna.userId])

      const VLocal = await FOpen(VBia.cookie)
      const VRemote = await FOpen(VBia.cookie, { instance: 1 })

      await FWaitForCursors(VLocal, [VAna.userId])
      await FWaitForCursors(VRemote, [VAna.userId])
    })

    it('removes the cursor of who leaves, everywhere, and stores none', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      const VB = await FOpen(VBia.cookie)
      const VRemote = await FOpen(VBia.cookie, { instance: 1 })
      FSendCursor(VA, VCursor)
      await FWaitForCursors(VRemote, [VAna.userId])
      await FWaitForCursors(VB, [VAna.userId])

      VA.socket.close()

      await FWaitForCursors(VB, [])
      await FWaitForCursors(VRemote, [])
      expect(await VDb.select().from(VDocUpdates)).toEqual([])
    })

    it('takes the name and the id from the session, never from the client', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      const VB = await FOpen(VBia.cookie)

      FSendCursor(VB, { ...VCursor, user: { id: VAna.userId, name: 'Ana', admin: true } })

      await FWaitForCursors(VA, [VBia.userId])
      expect(FCursors(VA).get(VB.awareness.clientID)?.user).toEqual({ id: VBia.userId, name: '' })
    })

    it("ignores a client that moves or removes someone else's cursor", async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      const VB = await FOpen(VBia.cookie)
      const VWatcher = await FOpen(VAna.cookie)
      FSendCursor(VA, VCursor)
      FSendCursor(VB, { cursor: { mine: true } })
      await FWaitForCursors(VWatcher, [VAna.userId, VBia.userId])
      const VAnaId = VA.awareness.clientID
      const VClock = VWatcher.awareness.meta.get(VAnaId)?.clock ?? 0

      // Bia already has her client id: Ana's is not hers to change.
      FSendRaw(VB, [
        { clientId: VAnaId, clock: VClock + 5, state: null },
        { clientId: VB.awareness.clientID, clock: 99, state: { cursor: { moved: true } } },
      ])
      // A new connection cannot take Ana's id as its first one either.
      const VIntruder = await FOpen(VBia.cookie)
      FSendRaw(VIntruder, [{ clientId: VAnaId, clock: VClock + 9, state: { cursor: 'x' } }])

      await vi.waitFor(() =>
        expect(FCursors(VWatcher).get(VB.awareness.clientID)?.cursor).toEqual({ moved: true }),
      )
      expect(FCursors(VWatcher).get(VAnaId)).toEqual({
        ...VCursor,
        user: { id: VAna.userId, name: '' },
      })
    })

    it('drops a state that is too large', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      const VB = await FOpen(VBia.cookie)

      FSendCursor(VB, { cursor: 'x'.repeat(VMaxAwarenessBytes) })
      FSendCursor(VB, VCursor)

      await FWaitForCursors(VA, [VBia.userId])
      expect(FCursors(VA).get(VB.awareness.clientID)?.cursor).toEqual(VCursor.cursor)
    })

    it('shows the cursor again when the same tab comes back', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie)
      const VB = await FOpen(VBia.cookie)
      FSendCursor(VB, VCursor)
      await FWaitForCursors(VA, [VBia.userId])
      VB.socket.close()
      await FWaitForCursors(VA, [])

      // Same client id and clock as before, as a tab that reconnects sends.
      const VBack = await FOpen(VBia.cookie)
      FSendRaw(VBack, [{ clientId: VB.awareness.clientID, clock: 1, state: VCursor }])

      await FWaitForCursors(VA, [VBia.userId])
    })
  })

  describe('rate limit', () => {
    function FType(VClient: ICollabClient, VCount: number) {
      for (let VIndex = 0; VIndex < VCount; VIndex += 1) VClient.doc.getText().insert(0, 'a')
    }

    async function FTextOn(VClient: ICollabClient) {
      VClient.socket.ping()
      await once(VClient.socket, 'pong')
      return VClient.doc.getText().toString()
    }

    it('drops a burst over the limit and converges once the pace is normal', async () => {
      await FInviteBia('editor')
      const VA = await FOpen(VAna.cookie, { doc: new Y.Doc() })
      const VB = await FOpen(VBia.cookie)

      FType(VA, 200)

      await vi.waitFor(() => expect(VB.doc.getText().length).toBe(200), { timeout: 4000 })
      await vi.waitFor(
        async () => expect(await VDb.select().from(VDocUpdates)).not.toHaveLength(0),
        { timeout: 2000 },
      )
      expect(VA.socket.readyState).toBe(VA.socket.OPEN)
    })

    it('gives an anonymous guest a lower limit', async () => {
      await FInviteBia('editor')
      const VGuest = await FCreateGuest(VApp)
      const VWatcher = await FOpen(VAna.cookie)
      // Without their own document, these clients never answer the resync: what was dropped
      // stays out.
      const VAccount = await FOpen(VBia.cookie)
      FType(VAccount, 45)
      await vi.waitFor(() => expect(VWatcher.doc.getText().length).toBe(45))

      const VAnonymous = await FOpen(VGuest.cookie, { linkToken: await FLink('editor') })
      FType(VAnonymous, 45)
      await FTextOn(VAnonymous)
      await FTextOn(VWatcher)
      expect(VWatcher.doc.getText().length).toBeLessThan(90)
      // The guest's first sync message also counts.
      expect(VWatcher.doc.getText().length).toBeGreaterThanOrEqual(45 + 25)
    })

    it('does not limit fast typing', async () => {
      const VGuest = await FCreateGuest(VApp)
      const VWatcher = await FOpen(VAna.cookie)
      const VTyping = await FOpen(VGuest.cookie, { linkToken: await FLink('editor') })

      // The web client sends at most one update and one cursor every 50 ms.
      for (let VTick = 0; VTick < 40; VTick += 1) {
        FType(VTyping, 1)
        FSendCursor(VTyping, { cursor: VTick })
        await new Promise((VResolve) => setTimeout(VResolve, 50))
      }

      await vi.waitFor(() => expect(VWatcher.doc.getText().length).toBe(40))
      expect(FCursors(VWatcher).get(VTyping.awareness.clientID)?.cursor).toBe(39)
    })

    it('closes with 4429 a connection that stays over the limit', async () => {
      const VA = await FOpen(VAna.cookie, { instance: 2 })
      const VFlood = setInterval(() => FSendCursor(VA, { cursor: Math.random() }), 5)

      try {
        expect(await VA.closed).toBe(4429)
      } finally {
        clearInterval(VFlood)
      }
    })
  })
})
