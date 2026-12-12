import type { TDocumentMemberResponse, TDocumentResponse } from '@cowrite/contracts'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CApiError } from '@/lib/api-client'
import { FRenderWithProviders } from '@/test/render-with-providers'
import { ShareDialog } from './share-dialog'
import {
  FCreateShareLink,
  FInviteMember,
  FListMembers,
  FListShareLinks,
  FRemoveMember,
  FRevokeShareLink,
  FUpdateMember,
} from './sharing-api'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('./sharing-api', () => ({
  FListMembers: vi.fn(),
  FInviteMember: vi.fn(),
  FUpdateMember: vi.fn(),
  FRemoveMember: vi.fn(),
  FListShareLinks: vi.fn(),
  FCreateShareLink: vi.fn(),
  FRevokeShareLink: vi.fn(),
}))

const VDate = '2026-12-11T10:00:00.000Z'
const VDocument: TDocumentResponse = {
  id: 'doc-id',
  title: 'Plano',
  ownerId: 'ana-id',
  ownerName: 'Ana',
  role: 'owner',
  createdAt: VDate,
  updatedAt: VDate,
}
const VBia: TDocumentMemberResponse = {
  userId: 'bia-id',
  name: 'Bia',
  email: 'bia@example.com',
  role: 'viewer',
  createdAt: VDate,
}
const VLink = { id: 'link-id', role: 'viewer', expiresAt: null, createdAt: VDate } as const

function FRenderDialog() {
  return FRenderWithProviders(<ShareDialog document={VDocument} open onClose={() => {}} />)
}

/** Picks an option of a Radix select (opened from the keyboard in jsdom). */
async function FPick(VLabel: string, VOption: string) {
  fireEvent.keyDown(screen.getByRole('combobox', { name: VLabel }), { key: 'Enter' })
  fireEvent.keyDown(await screen.findByRole('option', { name: VOption }), { key: 'Enter' })
}

describe('ShareDialog', () => {
  const FWriteText = vi.fn()

  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(FListMembers).mockResolvedValue([])
    vi.mocked(FListShareLinks).mockResolvedValue([])
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: FWriteText },
      configurable: true,
    })
  })

  it('validates the email, then invites with the chosen role', async () => {
    vi.mocked(FInviteMember).mockResolvedValue({ ...VBia, role: 'editor' })
    await FRenderDialog()
    const VInput = await screen.findByLabelText('Email da pessoa')

    fireEvent.change(VInput, { target: { value: 'bia' } })
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }))
    expect(await screen.findByText('Informe um email válido')).toBeInTheDocument()
    expect(FInviteMember).not.toHaveBeenCalled()

    fireEvent.change(VInput, { target: { value: 'bia@example.com' } })
    await FPick('Papel do convite', 'Editor')
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }))

    await waitFor(() =>
      expect(FInviteMember).toHaveBeenCalledWith('doc-id', {
        email: 'bia@example.com',
        role: 'editor',
      }),
    )
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Bia agora tem acesso como editor.'),
    )
    expect(VInput).toHaveValue('')
  })

  it('suggests a link when the email has no account, and keeps the email', async () => {
    vi.mocked(FInviteMember).mockRejectedValue(new CApiError('UserNotFound', '', 404))
    await FRenderDialog()
    const VInput = await screen.findByLabelText('Email da pessoa')

    fireEvent.change(VInput, { target: { value: 'x@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Convidar' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Nenhuma conta usa esse email. Crie um link para compartilhar com essa pessoa.',
      ),
    )
    expect(VInput).toHaveValue('x@example.com')
  })

  it('changes the role of a member and removes them', async () => {
    vi.mocked(FListMembers).mockResolvedValue([VBia])
    vi.mocked(FUpdateMember).mockResolvedValue({ ...VBia, role: 'commenter' })
    vi.mocked(FRemoveMember).mockResolvedValue(null)
    await FRenderDialog()
    await screen.findByText('bia@example.com')

    await FPick('Papel de Bia', 'Comentarista')
    await waitFor(() =>
      expect(FUpdateMember).toHaveBeenCalledWith('doc-id', 'bia-id', { role: 'commenter' }),
    )

    const VRemove = screen.getByRole('button', { name: 'Remover Bia' })
    await waitFor(() => expect(VRemove).toBeEnabled())
    fireEvent.click(VRemove)
    await waitFor(() => expect(FRemoveMember).toHaveBeenCalledWith('doc-id', 'bia-id'))
  })

  it('creates a link, shows its URL once and copies it', async () => {
    vi.mocked(FCreateShareLink).mockResolvedValue({ ...VLink, token: 'secret-token' })
    const { unmount: FUnmount } = await FRenderDialog()
    await screen.findByText('Nenhum link ativo.')

    await FPick('Validade do link', '7 dias')
    vi.mocked(FListShareLinks).mockResolvedValue([VLink])
    fireEvent.click(screen.getByRole('button', { name: 'Criar link' }))

    const VUrl = `${window.location.origin}/docs/doc-id?link=secret-token`
    expect(await screen.findByLabelText('Link criado')).toHaveValue(VUrl)
    expect(FCreateShareLink).toHaveBeenCalledWith('doc-id', { role: 'viewer', expiresInDays: 7 })
    expect(screen.getByText('Copie agora: este link não aparece de novo')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }))
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()
    expect(FWriteText).toHaveBeenCalledWith(VUrl)

    FUnmount()
    await FRenderDialog()
    await screen.findByRole('list', { name: 'Links ativos' })
    expect(screen.queryByLabelText('Link criado')).not.toBeInTheDocument()
  })

  it('asks before revoking a link', async () => {
    vi.mocked(FListShareLinks).mockResolvedValue([VLink])
    vi.mocked(FRevokeShareLink).mockResolvedValue(null)
    await FRenderDialog()

    fireEvent.click(await screen.findByRole('button', { name: 'Revogar' }))
    const VConfirm = await screen.findByRole('alertdialog')
    expect(FRevokeShareLink).not.toHaveBeenCalled()
    fireEvent.click(within(VConfirm).getByRole('button', { name: 'Revogar' }))

    await waitFor(() => expect(FRevokeShareLink).toHaveBeenCalledWith('doc-id', 'link-id'))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})
