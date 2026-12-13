import type { TUserResponse } from '@cowrite/contracts'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from '@/features/app/app-header'
import { CApiError } from '@/lib/api-client'
import { FRenderWithProviders } from '@/test/render-with-providers'
import type { IUsersFilters } from './user-queries'
import { FListUsers } from './users-api'
import { UsersPage } from './users-page'

vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signOut: vi.fn() } }))
vi.mock('./users-api', () => ({ FListUsers: vi.fn() }))

function FUser(VOverrides: Partial<TUserResponse> = {}): TUserResponse {
  return {
    id: 'ana-id',
    name: 'Ana',
    email: 'ana@example.com',
    emailVerified: true,
    role: 'admin',
    isAnonymous: false,
    createdAt: '2026-12-01T12:00:00.000Z',
    ...VOverrides,
  }
}

const VBia = FUser({
  id: 'bia-id',
  name: '',
  email: 'bia@example.com',
  emailVerified: false,
  role: 'user',
})

function FPage(VItems: TUserResponse[], VTotal = VItems.length) {
  return { items: VItems, page: 1, pageSize: 20, total: VTotal }
}

/** Keeps the filters, as the route does in the URL. */
function Users({ initial }: { initial?: Partial<IUsersFilters> }) {
  const [filters, setFilters] = useState<IUsersFilters>({
    search: '',
    type: 'account',
    page: 1,
    ...initial,
  })
  return (
    <>
      <button type="button" onClick={() => setFilters({ search: '', type: 'account', page: 1 })}>
        Limpar
      </button>
      <UsersPage currentUserId="ana-id" filters={filters} onFiltersChange={setFilters} />
    </>
  )
}

describe('UsersPage', () => {
  beforeEach(() => vi.resetAllMocks())

  it('lists the users with role, confirmation and a link to each one', async () => {
    vi.mocked(FListUsers).mockResolvedValue(FPage([FUser(), VBia]))
    await FRenderWithProviders(<Users />)

    expect(await screen.findByText('(você)')).toBeInTheDocument()
    expect(screen.getByText('Administrador')).toBeInTheDocument()
    expect(screen.getByText('Sem nome')).toBeInTheDocument()
    expect(screen.getByText('Não confirmado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /bia@example.com/ })).toHaveAttribute(
      'href',
      '/admin/users/bia-id',
    )
  })

  it('searches once the person stops typing, back on the first page', async () => {
    vi.mocked(FListUsers).mockResolvedValue(FPage([FUser()], 50))
    await FRenderWithProviders(<Users initial={{ page: 2 }} />)
    const VInput = await screen.findByLabelText('Buscar por nome ou email')
    fireEvent.change(VInput, { target: { value: 'b' } })
    fireEvent.change(VInput, { target: { value: ' bia ' } })

    await waitFor(() =>
      expect(FListUsers).toHaveBeenLastCalledWith({
        search: 'bia',
        type: 'account',
        page: 1,
        pageSize: 20,
      }),
    )
    expect(FListUsers).toHaveBeenCalledTimes(2)
  })

  it('shows in the field a search changed from outside', async () => {
    vi.mocked(FListUsers).mockResolvedValue(FPage([]))
    await FRenderWithProviders(<Users initial={{ search: 'zeca' }} />)
    expect(await screen.findByText('Nada encontrado para “zeca”.')).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar por nome ou email')).toHaveValue('zeca')

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(screen.getByLabelText('Buscar por nome ou email')).toHaveValue('')
  })

  it('lists the guests in their own tab, without the placeholder email', async () => {
    const VGuest = FUser({
      id: 'guest-id',
      name: 'Coelho Anônimo',
      email: 'x@anonymous.placeholder.invalid',
      emailVerified: false,
      role: 'user',
      isAnonymous: true,
    })
    vi.mocked(FListUsers).mockImplementation(async ({ type: VType }) =>
      FPage(VType === 'guest' ? [VGuest] : [FUser()]),
    )
    await FRenderWithProviders(<Users />)
    await screen.findByText('ana@example.com')
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Convidados' }))

    expect(await screen.findByText('Coelho Anônimo')).toBeInTheDocument()
    expect(screen.queryByText(VGuest.email)).not.toBeInTheDocument()
    expect(screen.queryByText('Não confirmado')).not.toBeInTheDocument()
  })

  it('goes to the last page when the page is past the end', async () => {
    vi.mocked(FListUsers).mockImplementation(async ({ page: VPage }) =>
      FPage(VPage > 2 ? [] : [FUser()], 21),
    )
    await FRenderWithProviders(<Users initial={{ page: 9 }} />)
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
  })

  it('shows the error and tries again', async () => {
    vi.mocked(FListUsers).mockRejectedValueOnce(new CApiError('Forbidden', 'No.', 403))
    await FRenderWithProviders(<Users />)
    expect(await screen.findByText('Só administradores podem fazer isso.')).toBeInTheDocument()

    vi.mocked(FListUsers).mockResolvedValue(FPage([FUser()]))
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('ana@example.com')).toBeInTheDocument()
  })
})

describe('AppHeader', () => {
  it('links to the users only for an admin', async () => {
    const { unmount } = await FRenderWithProviders(<AppHeader />)
    expect(await screen.findByRole('button', { name: 'Sair' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument()
    unmount()

    await FRenderWithProviders(<AppHeader isAdmin />)
    expect(await screen.findByRole('link', { name: 'Usuários' })).toHaveAttribute(
      'href',
      '/admin/users',
    )
  })
})
