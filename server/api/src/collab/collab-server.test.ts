import { once } from 'node:events'
import { connect } from 'node:net'
import type { TCreatedShareLinkResponse, TDocumentResponse, TShareRole } from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../app'
import { VAuth } from '../auth/auth'
import { VDb } from '../db'
import { VShareLinks, VUser } from '../db/schema'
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
import { CRoomRegistry } from './room-registry'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

const VMissingId = '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10'

interface IPersonSession {
  cookie: string
  userId: string
}

describe('collab server', () => {
  const VRooms = new CRoomRegistry()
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
    it('ignores text, invalid JSON and binary', async () => {
      await FInviteBia('viewer')
      const VAnaClient = await FOpen(VDocumentUrl, { cookie: VAna.cookie })
      const VBiaClient = await FOpen(VDocumentUrl, { cookie: VBia.cookie })
      await FWaitForPresence(VAnaClient, [VAna.userId, VBia.userId])
      const VFramesBefore = VAnaClient.frames.length

      VBiaClient.socket.send(JSON.stringify({ type: 'presence', users: [], name: 'Mallory' }))
      VBiaClient.socket.send('{not json')
      VBiaClient.socket.send(Buffer.from([0, 1, 2, 255]))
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

  it('leaves saving by REST as it was while the socket is open', async () => {
    await FOpen(VDocumentUrl, { cookie: VAna.cookie })
    const VContent = { type: 'doc', content: [{ type: 'paragraph' }] }

    const VSaved = await VApp.inject({
      method: 'PUT',
      url: `/documents/${VDocument.id}/content`,
      payload: { content: VContent },
      headers: { cookie: VAna.cookie },
    })

    expect(VSaved.json().content).toEqual(VContent)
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

    await VTest.app.close()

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
