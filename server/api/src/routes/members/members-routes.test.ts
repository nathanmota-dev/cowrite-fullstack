import {
  type TDocumentResponse,
  type TErrorResponse,
  type TShareRole,
  VDocumentMemberResponseSchema,
} from '@cowrite/contracts'
import type { InjectOptions, LightMyRequestResponse } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../../app'
import { FNotifyPermissionChanged } from '../../documents/permission-events'
import { FCreateGuest, FCreateSignedInUser } from '../../test/auth-helpers'
import { FResetDatabase } from '../../test/database'

vi.mock('../../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))
vi.mock('../../documents/permission-events', () => ({
  FNotifyPermissionChanged: vi.fn(async () => {}),
}))

type TPerson = { cookie: string; userId: string }

describe('members routes', () => {
  const VApp = FBuildApp({ logger: false })
  let VAna: TPerson
  let VBia: TPerson
  let VCaio: TPerson
  let VDocument: TDocumentResponse
  let VMembersUrl: string

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    VAna = await FCreateSignedInUser(VApp, 'ana@example.com')
    VBia = await FCreateSignedInUser(VApp, 'bia@example.com')
    VCaio = await FCreateSignedInUser(VApp, 'caio@example.com')
    VDocument = (
      await FRequest(VAna, { method: 'POST', url: '/documents', payload: { title: 'Plano' } })
    ).json()
    VMembersUrl = `/documents/${VDocument.id}/members`
    vi.mocked(FNotifyPermissionChanged).mockClear()
  })

  function FRequest(VPerson: { cookie: string } | null, VOptions: InjectOptions) {
    return VApp.inject({ ...VOptions, headers: VPerson ? { cookie: VPerson.cookie } : {} })
  }

  function FInvite(VEmail: string, VRole: TShareRole, VPerson: { cookie: string } = VAna) {
    return FRequest(VPerson, {
      method: 'POST',
      url: VMembersUrl,
      payload: { email: VEmail, role: VRole },
    })
  }

  function FExpectError(VResponse: LightMyRequestResponse, VStatus: number, VCode: string) {
    expect(VResponse.statusCode).toBe(VStatus)
    expect(VResponse.json<TErrorResponse>().code).toBe(VCode)
  }

  it('invites an account, which then sees and opens the document', async () => {
    const VResponse = await FInvite('Bia@Example.com', 'commenter')

    expect(VResponse.statusCode).toBe(201)
    expect(VDocumentMemberResponseSchema.safeParse(VResponse.json()).success).toBe(true)
    expect(VResponse.json()).toMatchObject({
      userId: VBia.userId,
      email: 'bia@example.com',
      role: 'commenter',
    })
    expect(FNotifyPermissionChanged).toHaveBeenCalledExactlyOnceWith(VDocument.id)

    const VShared = await FRequest(VBia, { method: 'GET', url: '/documents?scope=shared' })
    expect(VShared.json()).toMatchObject({
      total: 1,
      items: [{ id: VDocument.id, role: 'commenter', ownerId: VAna.userId }],
    })
    const VOwned = await FRequest(VBia, { method: 'GET', url: '/documents' })
    expect(VOwned.json().total).toBe(0)
    const VGet = await FRequest(VBia, { method: 'GET', url: `/documents/${VDocument.id}` })
    expect(VGet.statusCode).toBe(200)
    expect(VGet.json().role).toBe('commenter')
  })

  it('changes the role when the person is already a member', async () => {
    await FInvite('bia@example.com', 'viewer')
    await FInvite('bia@example.com', 'editor')

    const VList = await FRequest(VAna, { method: 'GET', url: VMembersUrl })
    expect(VList.statusCode).toBe(200)
    expect(VList.json()).toHaveLength(1)
    expect(VList.json()[0].role).toBe('editor')
  })

  it('refuses an email without account, a guest, the owner and invalid input', async () => {
    const VGuest = await FCreateGuest(VApp)

    FExpectError(await FInvite('ninguem@example.com', 'viewer'), 404, 'UserNotFound')
    FExpectError(await FInvite(VGuest.email, 'viewer'), 404, 'UserNotFound')
    FExpectError(await FInvite('ana@example.com', 'viewer'), 409, 'Conflict')
    FExpectError(await FInvite('bia', 'viewer'), 400, 'InvalidParameters')
    FExpectError(await FInvite('bia@example.com', 'owner' as TShareRole), 400, 'InvalidParameters')
    expect(FNotifyPermissionChanged).not.toHaveBeenCalled()
  })

  it('lets only the owner list, invite and change roles', async () => {
    await FInvite('bia@example.com', 'editor')
    const VChange: InjectOptions = {
      method: 'PATCH',
      url: `${VMembersUrl}/${VBia.userId}`,
      payload: { role: 'viewer' },
    }

    for (const [VPerson, VStatus, VCode] of [
      [VBia, 403, 'Forbidden'],
      [VCaio, 404, 'DocumentNotFound'],
      [await FCreateGuest(VApp), 403, 'AccountRequired'],
      [null, 401, 'Unauthorized'],
    ] as const) {
      FExpectError(await FRequest(VPerson, { method: 'GET', url: VMembersUrl }), VStatus, VCode)
      FExpectError(await FRequest(VPerson, VChange), VStatus, VCode)
      FExpectError(
        await FRequest(VPerson, {
          method: 'POST',
          url: VMembersUrl,
          payload: { email: 'caio@example.com', role: 'viewer' },
        }),
        VStatus,
        VCode,
      )
    }
  })

  it('changes the role of a member, and answers 404 for who is not one', async () => {
    await FInvite('bia@example.com', 'viewer')
    vi.mocked(FNotifyPermissionChanged).mockClear()

    const VResponse = await FRequest(VAna, {
      method: 'PATCH',
      url: `${VMembersUrl}/${VBia.userId}`,
      payload: { role: 'editor' },
    })
    expect(VResponse.statusCode).toBe(200)
    expect(VResponse.json()).toMatchObject({ userId: VBia.userId, role: 'editor' })
    expect(FNotifyPermissionChanged).toHaveBeenCalledExactlyOnceWith(VDocument.id)

    FExpectError(
      await FRequest(VAna, {
        method: 'PATCH',
        url: `${VMembersUrl}/${VCaio.userId}`,
        payload: { role: 'editor' },
      }),
      404,
      'UserNotFound',
    )
  })

  it('lets the owner remove a member, who loses the access', async () => {
    await FInvite('bia@example.com', 'viewer')
    vi.mocked(FNotifyPermissionChanged).mockClear()
    const VRemove: InjectOptions = { method: 'DELETE', url: `${VMembersUrl}/${VBia.userId}` }

    expect((await FRequest(VAna, VRemove)).statusCode).toBe(204)
    expect(FNotifyPermissionChanged).toHaveBeenCalledExactlyOnceWith(VDocument.id)
    FExpectError(
      await FRequest(VBia, { method: 'GET', url: `/documents/${VDocument.id}` }),
      404,
      'DocumentNotFound',
    )
    FExpectError(await FRequest(VAna, VRemove), 404, 'UserNotFound')
  })

  it('lets a member leave, but not remove someone else', async () => {
    await FInvite('bia@example.com', 'editor')
    await FInvite('caio@example.com', 'viewer')

    FExpectError(
      await FRequest(VBia, { method: 'DELETE', url: `${VMembersUrl}/${VCaio.userId}` }),
      403,
      'Forbidden',
    )
    const VLeave = await FRequest(VBia, {
      method: 'DELETE',
      url: `${VMembersUrl}/${VBia.userId}`,
    })
    expect(VLeave.statusCode).toBe(204)
    const VShared = await FRequest(VBia, { method: 'GET', url: '/documents?scope=shared' })
    expect(VShared.json().total).toBe(0)
  })

  it.each([
    ['editor', 200],
    ['commenter', 403],
    ['viewer', 403],
  ] as const)('a member %s reads, renames with %i and never deletes', async (VRole, VStatus) => {
    await FInvite('bia@example.com', VRole)
    const VUrl = `/documents/${VDocument.id}`

    expect((await FRequest(VBia, { method: 'GET', url: VUrl })).statusCode).toBe(200)
    const VRename = await FRequest(VBia, { method: 'PATCH', url: VUrl, payload: { title: 'X' } })
    expect(VRename.statusCode).toBe(VStatus)
    FExpectError(await FRequest(VBia, { method: 'DELETE', url: VUrl }), 403, 'Forbidden')
  })

  it('notifies when the document is deleted', async () => {
    await FRequest(VAna, { method: 'DELETE', url: `/documents/${VDocument.id}` })
    expect(FNotifyPermissionChanged).toHaveBeenCalledExactlyOnceWith(VDocument.id)
  })
})
