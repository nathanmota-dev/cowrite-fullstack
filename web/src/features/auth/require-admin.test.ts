import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VAuthClient } from '@/lib/auth-client'
import { FRequireAdmin } from './require-admin'

vi.mock('@/lib/auth-client', () => ({ VAuthClient: { getSession: vi.fn() } }))

function FMockUser(VUser: object | null) {
  vi.mocked(VAuthClient.getSession).mockResolvedValueOnce({
    data: VUser && { user: VUser },
    error: null,
  } as never)
}

describe('FRequireAdmin', () => {
  beforeEach(() => vi.resetAllMocks())

  it('accepts an admin', async () => {
    const VUser = { id: 'ana', isAnonymous: false, role: 'admin' }
    FMockUser(VUser)
    expect(await FRequireAdmin()).toEqual({ session: { user: VUser } })
  })

  it('sends a common user to the documents', async () => {
    FMockUser({ id: 'bia', isAnonymous: false, role: 'user' })
    await expect(FRequireAdmin()).rejects.toMatchObject({ options: { to: '/home' } })
  })

  it('sends a guest or nobody to the login', async () => {
    for (const VUser of [{ id: 'coelho', isAnonymous: true, role: 'user' }, null]) {
      FMockUser(VUser)
      await expect(FRequireAdmin()).rejects.toMatchObject({ options: { to: '/auth/login' } })
    }
  })
})
