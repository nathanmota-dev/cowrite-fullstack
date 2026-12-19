import { createMemoryHistory, createRouter } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VAuthClient } from '@/lib/auth-client'
import { routeTree } from '@/route-tree.gen'
import { FRedirectIfSignedIn } from './redirect-if-signed-in'
import { FRequireDocumentSession } from './require-document-session'
import { FRequireSession } from './require-session'

vi.mock('@/lib/auth-client', () => ({
  VAuthClient: { getSession: vi.fn(), signIn: { anonymous: vi.fn() } },
}))

const VAccount = { user: { id: 'ana', isAnonymous: false } }
const VGuest = { user: { id: 'coelho', isAnonymous: true } }
const VToLogin = { options: { to: '/auth/login' } }

function FMockSession(...VSessions: unknown[]) {
  for (const VData of VSessions) {
    vi.mocked(VAuthClient.getSession).mockResolvedValueOnce({ data: VData, error: null } as never)
  }
}

describe('route sessions', () => {
  beforeEach(() => vi.resetAllMocks())

  it('FRequireSession accepts an account and sends a guest or nobody to the login', async () => {
    FMockSession(VAccount, VGuest, null)
    expect(await FRequireSession()).toEqual({ session: VAccount })
    await expect(FRequireSession()).rejects.toMatchObject(VToLogin)
    await expect(FRequireSession()).rejects.toMatchObject(VToLogin)
  })

  it('checks the session on entry to home without blocking a tab switch with another check', async () => {
    FMockSession(VAccount, VAccount)
    const VRouter = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/home'] }),
    })

    await VRouter.load()
    await VRouter.navigate({ to: '/home', search: { scope: 'shared' }, replace: true })
    expect(VRouter.state.location.search).toEqual({ scope: 'shared' })
    expect(VAuthClient.getSession).toHaveBeenCalledTimes(1)

    await VRouter.navigate({ to: '/' })
    await VRouter.navigate({ to: '/home' })
    expect(VAuthClient.getSession).toHaveBeenCalledTimes(2)
  })

  it('FRedirectIfSignedIn lets a guest sign in or create an account', async () => {
    FMockSession(VGuest, VAccount)
    await expect(FRedirectIfSignedIn()).resolves.toBeUndefined()
    await expect(FRedirectIfSignedIn()).rejects.toMatchObject({ options: { to: '/home' } })
  })

  describe('FRequireDocumentSession', () => {
    it('needs an account without a link', async () => {
      FMockSession(null, VGuest)
      await expect(FRequireDocumentSession(undefined)).rejects.toMatchObject(VToLogin)
      await expect(FRequireDocumentSession(undefined)).rejects.toMatchObject(VToLogin)
      expect(VAuthClient.signIn.anonymous).not.toHaveBeenCalled()
    })

    it('keeps the current session with a link', async () => {
      FMockSession(VAccount, VGuest)
      expect(await FRequireDocumentSession('tok')).toEqual({ session: VAccount })
      expect(await FRequireDocumentSession('tok')).toEqual({ session: VGuest })
      expect(VAuthClient.signIn.anonymous).not.toHaveBeenCalled()
    })

    it('signs in a guest with a link and no session', async () => {
      FMockSession(null, VGuest)
      vi.mocked(VAuthClient.signIn.anonymous).mockResolvedValue({ data: {}, error: null } as never)
      expect(await FRequireDocumentSession('tok')).toEqual({ session: VGuest })
    })

    it('fails, instead of going to the login, when the API fails', async () => {
      FMockSession(null)
      vi.mocked(VAuthClient.signIn.anonymous).mockResolvedValue({
        data: null,
        error: { status: 429 },
      } as never)
      await expect(FRequireDocumentSession('tok')).rejects.toThrow('guest')
    })
  })
})
