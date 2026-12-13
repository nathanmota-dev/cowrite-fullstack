import {
  FPaginatedResponseSchema,
  type TErrorResponse,
  type TUserSessionResponse,
  VUserDetailResponseSchema,
  VUserResponseSchema,
  VUserSessionResponseSchema,
} from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import type { InjectOptions, LightMyRequestResponse } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { FBuildApp } from '../../app'
import { VDb } from '../../db'
import { VDocuments, VSession, VUser } from '../../db/schema'
import { FNotifyPermissionChanged } from '../../documents/permission-events'
import {
  FCookieHeader,
  FCreateGuest,
  FCreateSignedInUser,
  FGetSession,
  FPostJson,
} from '../../test/auth-helpers'
import { FResetDatabase } from '../../test/database'

vi.mock('../../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))
vi.mock('../../documents/permission-events', () => ({
  FNotifyPermissionChanged: vi.fn(async () => {}),
}))

type TPerson = { cookie: string; userId: string }

const VUnknownId = '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10'

describe('users routes', () => {
  const VApp = FBuildApp({ logger: false })
  let VAdmin: TPerson
  let VBia: TPerson

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    VAdmin = await FCreateSignedInUser(VApp, 'admin@example.com')
    await FPromote(VAdmin)
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    vi.mocked(FNotifyPermissionChanged).mockClear()
  })

  async function FPromote(VPerson: TPerson) {
    await VDb.update(VUser).set({ role: 'admin' }).where(eq(VUser.id, VPerson.userId))
  }

  function FRequest(
    VPerson: { cookie: string } | null,
    VMethod: InjectOptions['method'],
    VPath = '',
    VPayload?: object,
  ) {
    return VApp.inject({
      method: VMethod,
      url: `/admin/users${VPath}`,
      payload: VPayload,
      headers: VPerson ? { cookie: VPerson.cookie } : {},
    })
  }

  function FExpectError(VResponse: LightMyRequestResponse, VStatus: number, VCode: string) {
    expect(VResponse.statusCode).toBe(VStatus)
    expect(VResponse.json<TErrorResponse>().code).toBe(VCode)
  }

  async function FSignIn(VEmail: string): Promise<string> {
    return FCookieHeader(
      await FPostJson(VApp, '/api/auth/sign-in/email', {
        email: VEmail,
        password: 'correct-horse-battery',
      }),
    )
  }

  async function FSessions(VUserId: string): Promise<TUserSessionResponse[]> {
    return (await FRequest(VAdmin, 'GET', `/${VUserId}/sessions`)).json()
  }

  async function FCreateDocument(VPerson: TPerson): Promise<string> {
    const VResponse = await VApp.inject({
      method: 'POST',
      url: '/documents',
      payload: { title: 'Plano' },
      headers: { cookie: VPerson.cookie },
    })
    return VResponse.json<{ id: string }>().id
  }

  it('refuses every route to anyone who is not an admin', async () => {
    const VGuest = await FCreateGuest(VApp)
    const VRoutes: [InjectOptions['method'], string, object?][] = [
      ['GET', ''],
      ['GET', `/${VAdmin.userId}`],
      ['PATCH', `/${VBia.userId}`, { role: 'admin' }],
      ['DELETE', `/${VAdmin.userId}`],
      ['GET', `/${VAdmin.userId}/sessions`],
      ['DELETE', `/${VAdmin.userId}/sessions`],
      ['DELETE', `/${VAdmin.userId}/sessions/${VUnknownId}`],
    ]
    for (const [VMethod, VPath, VPayload] of VRoutes) {
      FExpectError(await FRequest(null, VMethod, VPath, VPayload), 401, 'Unauthorized')
      FExpectError(await FRequest(VBia, VMethod, VPath, VPayload), 403, 'Forbidden')
      FExpectError(await FRequest(VGuest, VMethod, VPath, VPayload), 403, 'Forbidden')
    }
  })

  it('answers 400 for invalid parameters on every route', async () => {
    const VResponses = [
      await FRequest(VAdmin, 'GET', '?page=0'),
      await FRequest(VAdmin, 'GET', '/nope'),
      await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, {}),
      await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, { role: 'owner' }),
      await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, { name: 'a'.repeat(101) }),
      await FRequest(VAdmin, 'DELETE', '/nope'),
      await FRequest(VAdmin, 'GET', '/nope/sessions'),
      await FRequest(VAdmin, 'DELETE', '/nope/sessions'),
      await FRequest(VAdmin, 'DELETE', `/${VBia.userId}/sessions/nope`),
    ]
    for (const VResponse of VResponses) FExpectError(VResponse, 400, 'InvalidParameters')
  })

  it('answers 404 for an unknown user on every route', async () => {
    const VResponses = [
      await FRequest(VAdmin, 'GET', `/${VUnknownId}`),
      await FRequest(VAdmin, 'PATCH', `/${VUnknownId}`, { name: 'X' }),
      await FRequest(VAdmin, 'DELETE', `/${VUnknownId}`),
      await FRequest(VAdmin, 'GET', `/${VUnknownId}/sessions`),
      await FRequest(VAdmin, 'DELETE', `/${VUnknownId}/sessions`),
      await FRequest(VAdmin, 'DELETE', `/${VUnknownId}/sessions/${VUnknownId}`),
    ]
    for (const VResponse of VResponses) FExpectError(VResponse, 404, 'UserNotFound')
  })

  describe('list', () => {
    it('lists the accounts, newest first, page by page', async () => {
      await FCreateGuest(VApp)

      const VResponse = await FRequest(VAdmin, 'GET')
      expect(VResponse.statusCode).toBe(200)
      expect(
        FPaginatedResponseSchema(VUserResponseSchema).safeParse(VResponse.json()).success,
      ).toBe(true)
      expect(VResponse.json()).toMatchObject({
        total: 2,
        items: [{ email: 'bia@example.com' }, { email: 'admin@example.com', role: 'admin' }],
      })

      const VSecond = await FRequest(VAdmin, 'GET', '?page=2&pageSize=1')
      expect(VSecond.json()).toMatchObject({ total: 2, items: [{ email: 'admin@example.com' }] })
    })

    it('lists the guests apart', async () => {
      const VGuest = await FCreateGuest(VApp)
      const VResponse = await FRequest(VAdmin, 'GET', '?type=guest')
      expect(VResponse.json()).toMatchObject({
        total: 1,
        items: [{ id: VGuest.userId, isAnonymous: true }],
      })
    })

    it('searches name and email, taking wildcards as text', async () => {
      await VDb.update(VUser).set({ name: '100%_Bia\\' }).where(eq(VUser.id, VBia.userId))
      for (const [VSearch, VTotal] of [
        ['BIA@', 1],
        ['100%', 1],
        ['%_b', 1],
        ['a\\', 1],
        ['1%a', 0],
        ['b_a', 0],
        ['   ', 2],
      ] as const) {
        const VResponse = await FRequest(VAdmin, 'GET', `?search=${encodeURIComponent(VSearch)}`)
        expect(VResponse.json().total, VSearch).toBe(VTotal)
      }
    })
  })

  describe('get and update', () => {
    it('returns the user with the number of documents', async () => {
      await FCreateDocument(VBia)
      const VResponse = await FRequest(VAdmin, 'GET', `/${VBia.userId}`)
      expect(VResponse.statusCode).toBe(200)
      expect(VUserDetailResponseSchema.safeParse(VResponse.json()).success).toBe(true)
      expect(VResponse.json()).toMatchObject({ id: VBia.userId, ownedDocumentsCount: 1 })
    })

    it('changes only the fields sent, and the role applies to the open session', async () => {
      const VRenamed = await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, { name: ' Bia ' })
      expect(VRenamed.statusCode).toBe(200)
      expect(VRenamed.json()).toMatchObject({ name: 'Bia', role: 'user' })

      const VPromoted = await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, { role: 'admin' })
      expect(VPromoted.json()).toMatchObject({ name: 'Bia', role: 'admin' })
      expect((await FRequest(VBia, 'GET')).statusCode).toBe(200)

      await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, { role: 'user' })
      FExpectError(await FRequest(VBia, 'GET'), 403, 'Forbidden')
    })

    it('ignores the email', async () => {
      const VResponse = await FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, {
        name: 'Bia',
        email: 'other@example.com',
      })
      expect(VResponse.json()).toMatchObject({ email: 'bia@example.com' })
    })

    it('lets admins rename themselves, but not change their own role', async () => {
      const VPath = `/${VAdmin.userId}`
      const VRenamed = await FRequest(VAdmin, 'PATCH', VPath, { name: 'Ana', role: 'admin' })
      expect(VRenamed.json()).toMatchObject({ name: 'Ana', role: 'admin' })
      FExpectError(await FRequest(VAdmin, 'PATCH', VPath, { role: 'user' }), 409, 'Conflict')
    })

    it('does not edit a guest', async () => {
      const VGuest = await FCreateGuest(VApp)
      FExpectError(
        await FRequest(VAdmin, 'PATCH', `/${VGuest.userId}`, { role: 'admin' }),
        409,
        'Conflict',
      )
    })

    it('keeps one admin when two demote each other at the same time', async () => {
      await FPromote(VBia)
      const VResponses = await Promise.all([
        FRequest(VAdmin, 'PATCH', `/${VBia.userId}`, { role: 'user' }),
        FRequest(VBia, 'PATCH', `/${VAdmin.userId}`, { role: 'user' }),
      ])
      expect(VResponses.map((VResponse) => VResponse.statusCode).sort()).toEqual([200, 403])
      expect(await VDb.select().from(VUser).where(eq(VUser.role, 'admin'))).toHaveLength(1)
    })
  })

  describe('delete', () => {
    it('deletes the user, the sessions and the documents, and notifies the documents', async () => {
      const VOwned = await FCreateDocument(VBia)
      const VShared = await FCreateDocument(VAdmin)
      await VApp.inject({
        method: 'POST',
        url: `/documents/${VShared}/members`,
        payload: { email: 'bia@example.com', role: 'editor' },
        headers: { cookie: VAdmin.cookie },
      })
      vi.mocked(FNotifyPermissionChanged).mockClear()

      const VResponse = await FRequest(VAdmin, 'DELETE', `/${VBia.userId}`)

      expect(VResponse.statusCode).toBe(204)
      expect((await FGetSession(VApp, VBia.cookie)).json()).toBeNull()
      const VRemaining = await VDb.select({ id: VDocuments.id }).from(VDocuments)
      expect(VRemaining).toEqual([{ id: VShared }])
      const VNotified = vi.mocked(FNotifyPermissionChanged).mock.calls.map(([VId]) => VId)
      expect(VNotified.sort()).toEqual([VOwned, VShared].sort())
      FExpectError(await FRequest(VAdmin, 'DELETE', `/${VBia.userId}`), 404, 'UserNotFound')
    })

    it('deletes a guest, but never the admin who asks', async () => {
      const VGuest = await FCreateGuest(VApp)
      expect((await FRequest(VAdmin, 'DELETE', `/${VGuest.userId}`)).statusCode).toBe(204)
      FExpectError(await FRequest(VAdmin, 'DELETE', `/${VAdmin.userId}`), 409, 'Conflict')
    })
  })

  describe('sessions', () => {
    it('lists the active sessions without the token', async () => {
      await FSignIn('bia@example.com')
      const [VExpired] = await VDb.insert(VSession)
        .values({ userId: VBia.userId, token: 'expired-token', expiresAt: new Date(0) })
        .returning()

      const VResponse = await FRequest(VAdmin, 'GET', `/${VBia.userId}/sessions`)

      expect(VResponse.statusCode).toBe(200)
      expect(z.array(VUserSessionResponseSchema).safeParse(VResponse.json()).success).toBe(true)
      const VSessions = VResponse.json<TUserSessionResponse[]>()
      expect(VSessions).toHaveLength(2)
      expect(VSessions.map((VItem) => VItem.id)).not.toContain(VExpired?.id)
      for (const VItem of VSessions) {
        expect(VItem).not.toHaveProperty('token')
        expect(VItem.isCurrent).toBe(false)
      }
    })

    it('revokes one session and keeps the others', async () => {
      const [VFirst] = await FSessions(VBia.userId)
      const VOtherCookie = await FSignIn('bia@example.com')

      const VPath = `/${VBia.userId}/sessions/${VFirst?.id}`
      expect((await FRequest(VAdmin, 'DELETE', VPath)).statusCode).toBe(204)

      expect((await FGetSession(VApp, VBia.cookie)).json()).toBeNull()
      expect((await FGetSession(VApp, VOtherCookie)).json()).not.toBeNull()
      FExpectError(await FRequest(VAdmin, 'DELETE', VPath), 404, 'SessionNotFound')
    })

    it('does not revoke a session through another user', async () => {
      const VCaio = await FCreateSignedInUser(VApp, 'caio@example.com')
      const [VSessionOfBia] = await FSessions(VBia.userId)
      FExpectError(
        await FRequest(VAdmin, 'DELETE', `/${VCaio.userId}/sessions/${VSessionOfBia?.id}`),
        404,
        'SessionNotFound',
      )
      expect((await FGetSession(VApp, VBia.cookie)).json()).not.toBeNull()
    })

    it('revokes every session of a user', async () => {
      const VOtherCookie = await FSignIn('bia@example.com')
      expect((await FRequest(VAdmin, 'DELETE', `/${VBia.userId}/sessions`)).statusCode).toBe(204)
      expect((await FGetSession(VApp, VBia.cookie)).json()).toBeNull()
      expect((await FGetSession(VApp, VOtherCookie)).json()).toBeNull()
    })

    it('keeps the current session of the admin', async () => {
      const VOtherCookie = await FSignIn('admin@example.com')
      const VCurrent = (await FSessions(VAdmin.userId)).find((VItem) => VItem.isCurrent)
      FExpectError(
        await FRequest(VAdmin, 'DELETE', `/${VAdmin.userId}/sessions/${VCurrent?.id}`),
        409,
        'Conflict',
      )

      expect((await FRequest(VAdmin, 'DELETE', `/${VAdmin.userId}/sessions`)).statusCode).toBe(204)
      expect(await FSessions(VAdmin.userId)).toMatchObject([{ isCurrent: true }])
      expect((await FGetSession(VApp, VOtherCookie)).json()).toBeNull()
    })
  })
})
