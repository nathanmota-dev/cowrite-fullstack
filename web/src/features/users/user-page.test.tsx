import type { TUserDetailResponse, TUserSessionResponse } from '@cowrite/contracts'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CApiError } from '@/lib/api-client'
import { FRenderWithProviders } from '@/test/render-with-providers'
import { UserPage } from './user-page'
import {
  FDeleteUser,
  FGetUser,
  FListUserSessions,
  FRevokeUserSessions,
  FUpdateUser,
} from './users-api'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signOut: vi.fn() } }))
vi.mock('./users-api', () => ({
  FGetUser: vi.fn(),
  FUpdateUser: vi.fn(),
  FDeleteUser: vi.fn(),
  FListUserSessions: vi.fn(),
  FRevokeUserSessions: vi.fn(),
}))

const VBia: TUserDetailResponse = {
  id: 'bia-id',
  name: 'Bia',
  email: 'bia@example.com',
  emailVerified: true,
  role: 'user',
  isAnonymous: false,
  createdAt: '2026-12-01T12:00:00.000Z',
  ownedDocumentsCount: 3,
}

const VNow = new Date().toISOString()

function FSession(VOverrides: Partial<TUserSessionResponse> = {}): TUserSessionResponse {
  return {
    id: 'session-1',
    ipAddress: '10.0.0.1',
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 Safari/537.36',
    isCurrent: false,
    createdAt: VNow,
    updatedAt: VNow,
    expiresAt: VNow,
    ...VOverrides,
  }
}

async function FOpen(VUser = VBia, VCurrentUserId = 'ana-id') {
  vi.mocked(FGetUser).mockResolvedValue(VUser)
  const VResult = await FRenderWithProviders(
    <UserPage userId={VUser.id} currentUserId={VCurrentUserId} />,
  )
  await screen.findByRole('heading', { level: 1 })
  return VResult
}

async function FChooseRole(VLabel: string) {
  fireEvent.keyDown(screen.getByLabelText('Papel'), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: VLabel }))
  return screen.findByRole('alertdialog')
}

describe('UserPage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(FListUserSessions).mockResolvedValue([FSession()])
  })

  it('validates and saves the name', async () => {
    vi.mocked(FUpdateUser).mockResolvedValue({ ...VBia, name: 'Beatriz' })
    await FOpen()
    const VSave = screen.getByRole('button', { name: 'Salvar' })
    expect(VSave).toBeDisabled()

    const VInput = screen.getByLabelText('Nome')
    fireEvent.change(VInput, { target: { value: 'a'.repeat(101) } })
    fireEvent.click(VSave)
    expect(await screen.findByText('Use até 100 caracteres')).toBeInTheDocument()
    expect(FUpdateUser).not.toHaveBeenCalled()

    fireEvent.change(VInput, { target: { value: 'Beatriz' } })
    fireEvent.click(VSave)
    await waitFor(() => expect(FUpdateUser).toHaveBeenCalledWith('bia-id', { name: 'Beatriz' }))
    expect(await screen.findByRole('heading', { name: 'Beatriz' })).toBeInTheDocument()
  })

  it('changes the role only after the confirmation', async () => {
    vi.mocked(FUpdateUser).mockResolvedValue({ ...VBia, role: 'admin' })
    await FOpen()
    const VDialog = await FChooseRole('Administrador')
    expect(within(VDialog).getByText('Tornar Bia administrador?')).toBeInTheDocument()
    expect(FUpdateUser).not.toHaveBeenCalled()

    fireEvent.click(within(VDialog).getByRole('button', { name: 'Tornar administrador' }))
    await waitFor(() => expect(FUpdateUser).toHaveBeenCalledWith('bia-id', { role: 'admin' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Papel alterado.'))
  })

  it('keeps the role when the confirmation is cancelled', async () => {
    await FOpen()
    const VDialog = await FChooseRole('Administrador')
    fireEvent.click(within(VDialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Papel')).toHaveTextContent('Usuário')
    expect(FUpdateUser).not.toHaveBeenCalled()
  })

  it('revokes one session, then all of them', async () => {
    vi.mocked(FRevokeUserSessions).mockResolvedValue(null)
    await FOpen()
    expect(await screen.findByText('Chrome no Linux')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Revogar a sessão Chrome no Linux' }))
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revogar' }),
    )
    await waitFor(() => expect(FRevokeUserSessions).toHaveBeenCalledWith('bia-id', 'session-1'))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(FListUserSessions).toHaveBeenCalledTimes(2)

    fireEvent.click(screen.getByRole('button', { name: 'Revogar todas' }))
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revogar' }),
    )
    await waitFor(() => expect(FRevokeUserSessions).toHaveBeenLastCalledWith('bia-id', undefined))
  })

  it('tells when there is no session', async () => {
    vi.mocked(FListUserSessions).mockResolvedValue([])
    await FOpen()
    expect(await screen.findByText('Nenhuma sessão ativa no momento.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Revogar todas' })).not.toBeInTheDocument()
  })

  it('deletes only after typing the email, warning about the documents', async () => {
    vi.mocked(FDeleteUser).mockResolvedValue(null)
    const { router } = await FOpen()
    fireEvent.click(screen.getByRole('button', { name: 'Apagar usuário' }))

    const VDialog = within(await screen.findByRole('alertdialog'))
    expect(VDialog.getByText(/3 documentos dela também serão apagados/)).toBeInTheDocument()
    const VConfirm = VDialog.getByRole('button', { name: 'Apagar usuário' })
    const VInput = VDialog.getByLabelText('Digite bia@example.com para confirmar')
    fireEvent.change(VInput, { target: { value: 'bia@example' } })
    expect(VConfirm).toBeDisabled()

    fireEvent.change(VInput, { target: { value: ' BIA@example.com ' } })
    fireEvent.click(VConfirm)
    // A double click deletes only once.
    fireEvent.click(VConfirm)
    await waitFor(() => expect(FDeleteUser).toHaveBeenCalledExactlyOnceWith('bia-id'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/users'))
  })

  it('blocks the role and the deletion on your own user', async () => {
    vi.mocked(FListUserSessions).mockResolvedValue([FSession({ isCurrent: true })])
    await FOpen({ ...VBia, role: 'admin' }, VBia.id)

    expect(screen.getByLabelText('Papel')).toBeDisabled()
    expect(screen.getByText(/Você não pode mudar o seu próprio papel/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apagar usuário' })).toBeDisabled()
    expect(await screen.findByText('Sessão atual')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Revogar/ })).not.toBeInTheDocument()
  })

  it('does not offer to edit a guest', async () => {
    await FOpen({ ...VBia, isAnonymous: true, name: 'Coelho Anônimo' })
    expect(screen.queryByLabelText('Nome')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Papel')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apagar usuário' })).toBeEnabled()
  })

  it('tells when the user does not exist', async () => {
    vi.mocked(FGetUser).mockRejectedValue(new CApiError('UserNotFound', 'User not found.', 404))
    await FRenderWithProviders(<UserPage userId="nope" currentUserId="ana-id" />)
    expect(await screen.findByText('Usuário não encontrado')).toBeInTheDocument()
  })
})
