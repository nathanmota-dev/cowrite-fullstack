import {
  type TCreatedShareLinkResponse,
  type TCreateShareLinkRequest,
  type TDocumentResponse,
  type TErrorResponse,
  VCreatedShareLinkResponseSchema,
  VShareLinkResponseSchema,
} from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import type { InjectOptions, LightMyRequestResponse } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { FBuildApp } from '../../app'
import { VDb } from '../../db'
import { VShareLinks, VUser } from '../../db/schema'
import { FNotifyPermissionChanged } from '../../documents/permission-events'
import {
  FCookieHeader,
  FCreateGuest,
  FCreateSignedInUser,
  FPostJson,
} from '../../test/auth-helpers'
import { FResetDatabase } from '../../test/database'

vi.mock('../../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))
vi.mock('../../documents/permission-events', () => ({
  FNotifyPermissionChanged: vi.fn(async () => {}),
}))

describe('share links routes', () => {
  const VApp = FBuildApp({ logger: false })
  let VAna: { cookie: string; userId: string }
  let VBia: { cookie: string; userId: string }
  let VDocument: TDocumentResponse
  let VLinksUrl: string

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    VDocument = await FCreateDocument()
    VLinksUrl = `/documents/${VDocument.id}/share-links`
    vi.mocked(FNotifyPermissionChanged).mockClear()
  })

  function FRequest(VPerson: { cookie: string } | null, VOptions: InjectOptions) {
    return VApp.inject({ ...VOptions, headers: VPerson ? { cookie: VPerson.cookie } : {} })
  }

  async function FCreateDocument(): Promise<TDocumentResponse> {
    return (await FRequest(VAna, { method: 'POST', url: '/documents', payload: {} })).json()
  }

  async function FCreateLink(VBody: TCreateShareLinkRequest): Promise<TCreatedShareLinkResponse> {
    const VResponse = await FRequest(VAna, { method: 'POST', url: VLinksUrl, payload: VBody })
    expect(VResponse.statusCode).toBe(201)
    return VResponse.json()
  }

  function FOpen(VPerson: { cookie: string }, VToken: string) {
    return FRequest(VPerson, { method: 'GET', url: `/documents/${VDocument.id}?link=${VToken}` })
  }

  function FExpectError(VResponse: LightMyRequestResponse, VStatus: number, VCode: string) {
    expect(VResponse.statusCode).toBe(VStatus)
    expect(VResponse.json<TErrorResponse>().code).toBe(VCode)
  }

  it('returns the token only once and stores only its hash', async () => {
    const VLink = await FCreateLink({ role: 'viewer' })
    expect(VCreatedShareLinkResponseSchema.safeParse(VLink).success).toBe(true)
    expect(VLink.expiresAt).toBeNull()

    const VList = await FRequest(VAna, { method: 'GET', url: VLinksUrl })
    expect(z.array(VShareLinkResponseSchema).safeParse(VList.json()).success).toBe(true)
    expect(VList.json()).toHaveLength(1)
    expect(VList.body).not.toContain('token')
    const [VRow] = await VDb.select().from(VShareLinks)
    expect(VRow?.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(VRow)).not.toContain(VLink.token)
  })

  it('gives the role of the link to a signed-in person, without listing the document', async () => {
    const VLink = await FCreateLink({ role: 'commenter' })

    const VResponse = await FOpen(VBia, VLink.token)
    expect(VResponse.statusCode).toBe(200)
    expect(VResponse.json().role).toBe('commenter')
    const VShared = await FRequest(VBia, { method: 'GET', url: '/documents?scope=shared' })
    expect(VShared.json().total).toBe(0)
  })

  it('stops giving access after it is revoked', async () => {
    const VLink = await FCreateLink({ role: 'viewer' })
    const VRevoke: InjectOptions = { method: 'DELETE', url: `${VLinksUrl}/${VLink.id}` }

    expect((await FRequest(VAna, VRevoke)).statusCode).toBe(204)
    expect(FNotifyPermissionChanged).toHaveBeenCalledExactlyOnceWith(VDocument.id)
    FExpectError(await FOpen(VBia, VLink.token), 404, 'DocumentNotFound')
    expect((await FRequest(VAna, { method: 'GET', url: VLinksUrl })).json()).toEqual([])
    // A repeated click is harmless.
    expect((await FRequest(VAna, VRevoke)).statusCode).toBe(204)
  })

  it('stops giving access after it expires', async () => {
    const VLink = await FCreateLink({ role: 'viewer', expiresInDays: 7 })
    const VDays = (Date.parse(VLink.expiresAt ?? '') - Date.now()) / 86_400_000
    expect(VDays).toBeGreaterThan(6.99)
    expect(VDays).toBeLessThanOrEqual(7)
    expect((await FOpen(VBia, VLink.token)).statusCode).toBe(200)

    await VDb.update(VShareLinks)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(VShareLinks.id, VLink.id))

    FExpectError(await FOpen(VBia, VLink.token), 404, 'DocumentNotFound')
    expect((await FRequest(VAna, { method: 'GET', url: VLinksUrl })).json()).toEqual([])
  })

  it('answers 404 ShareLinkNotFound for a link of another document', async () => {
    const VLink = await FCreateLink({ role: 'viewer' })
    const VOther = await FCreateDocument()

    FExpectError(
      await FRequest(VAna, {
        method: 'DELETE',
        url: `/documents/${VOther.id}/share-links/${VLink.id}`,
      }),
      404,
      'ShareLinkNotFound',
    )
    expect((await FOpen(VBia, VLink.token)).statusCode).toBe(200)
  })

  it('refuses the owner role and a validity out of 1 to 365 days', async () => {
    for (const VPayload of [
      { role: 'owner' },
      { role: 'viewer', expiresInDays: 0 },
      { role: 'viewer', expiresInDays: 366 },
    ]) {
      FExpectError(
        await FRequest(VAna, { method: 'POST', url: VLinksUrl, payload: VPayload }),
        400,
        'InvalidParameters',
      )
    }
  })

  it('lets only the owner manage links, even when someone enters by an editor link', async () => {
    const VLink = await FCreateLink({ role: 'editor' })
    const VPayload = { role: 'editor' }

    FExpectError(
      await FRequest(VBia, { method: 'POST', url: VLinksUrl, payload: VPayload }),
      404,
      'DocumentNotFound',
    )
    for (const VOptions of [
      { method: 'GET', url: `${VLinksUrl}?link=${VLink.token}` },
      { method: 'POST', url: `${VLinksUrl}?link=${VLink.token}`, payload: VPayload },
      { method: 'DELETE', url: `${VLinksUrl}/${VLink.id}?link=${VLink.token}` },
    ] satisfies InjectOptions[]) {
      FExpectError(await FRequest(VBia, VOptions), 403, 'Forbidden')
    }
    FExpectError(await FRequest(null, { method: 'GET', url: VLinksUrl }), 401, 'Unauthorized')
  })

  describe('guest', () => {
    it('gets an animal name and opens the document with the role of the link', async () => {
      const VLink = await FCreateLink({ role: 'viewer' })
      const VGuest = await FCreateGuest(VApp)

      expect(VGuest.name).toMatch(/^\S+ Anônimo$/)
      const VResponse = await FOpen(VGuest, VLink.token)
      expect(VResponse.statusCode).toBe(200)
      expect(VResponse.json().role).toBe('viewer')
      FExpectError(
        await FRequest(VGuest, { method: 'GET', url: `/documents/${VDocument.id}` }),
        404,
        'DocumentNotFound',
      )
    })

    it('renames with an editor link, and not with a commenter link', async () => {
      const VGuest = await FCreateGuest(VApp)
      const FRename = async (VRole: 'editor' | 'commenter') =>
        FRequest(VGuest, {
          method: 'PATCH',
          url: `/documents/${VDocument.id}?link=${(await FCreateLink({ role: VRole })).token}`,
          payload: { title: 'Do convidado' },
        })

      FExpectError(await FRename('commenter'), 403, 'Forbidden')
      expect((await FRename('editor')).json()).toMatchObject({
        title: 'Do convidado',
        role: 'editor',
      })
    })

    it('cannot create or list documents', async () => {
      const VGuest = await FCreateGuest(VApp)

      FExpectError(
        await FRequest(VGuest, { method: 'POST', url: '/documents', payload: {} }),
        403,
        'AccountRequired',
      )
      for (const VScope of ['owned', 'shared']) {
        FExpectError(
          await FRequest(VGuest, { method: 'GET', url: `/documents?scope=${VScope}` }),
          403,
          'AccountRequired',
        )
      }
    })

    it('is replaced by the account when the person signs in', async () => {
      const VGuest = await FCreateGuest(VApp)
      const VSignIn = await FPostJson(
        VApp,
        '/api/auth/sign-in/email',
        { email: 'bia@example.com', password: 'correct-horse-battery' },
        VGuest.cookie,
      )

      expect(VSignIn.statusCode).toBe(200)
      const VList = await FRequest(
        { cookie: FCookieHeader(VSignIn) },
        { method: 'GET', url: '/documents' },
      )
      expect(VList.statusCode).toBe(200)
      expect(await VDb.select().from(VUser).where(eq(VUser.id, VGuest.userId))).toEqual([])
    })
  })
})
