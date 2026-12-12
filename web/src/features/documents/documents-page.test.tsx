import type { TDocumentResponse } from '@cowrite/contracts'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CApiError } from '@/lib/api-client'
import { FRenderWithProviders } from '@/test/render-with-providers'
import { FCreateDocument, FDeleteDocument, FListDocuments, FRenameDocument } from './documents-api'
import { DocumentsPage } from './documents-page'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signOut: vi.fn() } }))
vi.mock('./documents-api', () => ({
  FListDocuments: vi.fn(),
  FCreateDocument: vi.fn(),
  FRenameDocument: vi.fn(),
  FDeleteDocument: vi.fn(),
  FGetDocument: vi.fn(),
}))

const VNow = new Date().toISOString()

function FDocument(VOverrides: Partial<TDocumentResponse> = {}): TDocumentResponse {
  return {
    id: '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10',
    title: 'Plano de lançamento',
    ownerId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b',
    role: 'owner',
    createdAt: VNow,
    updatedAt: VNow,
    ...VOverrides,
  }
}

function FPage(VItems: TDocumentResponse[], VTotal = VItems.length) {
  return { items: VItems, page: 1, pageSize: 20, total: VTotal }
}

/** Opens the actions menu of a row (Radix opens it from the keyboard in jsdom). */
async function FOpenActions(VTitle: string) {
  fireEvent.keyDown(screen.getByRole('button', { name: `Ações de ${VTitle}` }), { key: 'Enter' })
  return screen.findByRole('menu')
}

describe('DocumentsPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists the documents, with "Sem título" for an empty title', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(
      FPage([FDocument(), FDocument({ id: '7a1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10', title: '' })]),
    )

    await FRenderWithProviders(<DocumentsPage />)

    expect(await screen.findByText('Plano de lançamento')).toBeInTheDocument()
    expect(screen.getByText('Sem título')).toBeInTheDocument()
    expect(screen.getAllByText('Editado agora')).toHaveLength(2)
  })

  it('shows the empty state when there is no document', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([]))

    await FRenderWithProviders(<DocumentsPage />)

    expect(await screen.findByText('Nenhum documento ainda')).toBeInTheDocument()
  })

  it('creates a document and opens it', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([]))
    vi.mocked(FCreateDocument).mockResolvedValue(FDocument({ id: 'new-document-id' }))

    await FRenderWithProviders(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Novo documento' }))

    expect(await screen.findByText('Página: documento new-document-id')).toBeInTheDocument()
    expect(FCreateDocument).toHaveBeenCalledWith({})
  })

  it('toasts the API error when creating fails', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([]))
    vi.mocked(FCreateDocument).mockRejectedValue(
      new CApiError('Unauthorized', 'Authentication is required.', 401),
    )

    await FRenderWithProviders(<DocumentsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Novo documento' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Sua sessão expirou. Entre de novo para continuar.'),
    )
  })

  it('validates the title in the rename dialog, then renames', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([FDocument()]))
    vi.mocked(FRenameDocument).mockResolvedValue(FDocument({ title: 'Novo nome' }))

    await FRenderWithProviders(<DocumentsPage />)
    await screen.findByText('Plano de lançamento')
    fireEvent.click(within(await FOpenActions('Plano de lançamento')).getByText('Renomear'))

    const VInput = await screen.findByLabelText('Título')
    expect(VInput).toHaveValue('Plano de lançamento')
    fireEvent.change(VInput, { target: { value: 'a'.repeat(201) } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('O título pode ter até 200 caracteres')).toBeInTheDocument()
    expect(FRenameDocument).not.toHaveBeenCalled()

    fireEvent.change(VInput, { target: { value: 'Novo nome' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() =>
      expect(FRenameDocument).toHaveBeenCalledWith(FDocument().id, { title: 'Novo nome' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('asks for confirmation before deleting', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([FDocument()]))
    vi.mocked(FDeleteDocument).mockResolvedValue(null)

    await FRenderWithProviders(<DocumentsPage />)
    await screen.findByText('Plano de lançamento')
    fireEvent.click(within(await FOpenActions('Plano de lançamento')).getByText('Apagar'))

    const VDialog = await screen.findByRole('alertdialog')
    expect(within(VDialog).getByText('Apagar “Plano de lançamento”?')).toBeInTheDocument()
    expect(FDeleteDocument).not.toHaveBeenCalled()

    fireEvent.click(within(VDialog).getByRole('button', { name: 'Apagar' }))

    await waitFor(() => expect(FDeleteDocument).toHaveBeenCalledWith(FDocument().id))
    expect(toast.success).toHaveBeenCalledWith('Documento apagado.')
  })
})
