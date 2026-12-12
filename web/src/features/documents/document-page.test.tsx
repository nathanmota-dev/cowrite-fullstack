import type { TDocumentResponse } from '@cowrite/contracts'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VRoleLabels } from '@/features/sharing/share-roles'
import { CApiError } from '@/lib/api-client'
import { FRenderWithProviders } from '@/test/render-with-providers'
import { DocumentPage } from './document-page'
import {
  FGetDocument,
  FGetDocumentContent,
  FRenameDocument,
  FSaveDocumentContent,
} from './documents-api'
import { VAutosaveDelayMs } from './editor/use-autosave'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signOut: vi.fn() } }))
vi.mock('./documents-api', () => ({
  FListDocuments: vi.fn(),
  FCreateDocument: vi.fn(),
  FRenameDocument: vi.fn(),
  FDeleteDocument: vi.fn(),
  FGetDocument: vi.fn(),
  FGetDocumentContent: vi.fn(),
  FSaveDocumentContent: vi.fn(),
}))

const VSavedContent = {
  content: {
    type: 'doc' as const,
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Primeira linha' }] }],
  },
  updatedAt: '2026-12-11T10:00:00.000Z',
}

const VDocument: TDocumentResponse = {
  id: '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10',
  title: 'Plano',
  ownerId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b',
  ownerName: 'Ana',
  role: 'owner',
  createdAt: '2026-12-11T10:00:00.000Z',
  updatedAt: '2026-12-11T10:00:00.000Z',
}

const VGuest = { id: 'guest-id', name: 'Coelho Anônimo' }

function FRenderGuest() {
  return FRenderWithProviders(
    <DocumentPage documentId={VDocument.id} linkToken="tok" guest={VGuest} />,
  )
}

describe('DocumentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(FGetDocumentContent).mockResolvedValue(VSavedContent)
    vi.mocked(FSaveDocumentContent).mockResolvedValue(VSavedContent)
  })

  it('renames from the title field when it loses focus', async () => {
    vi.mocked(FGetDocument).mockResolvedValue(VDocument)
    vi.mocked(FRenameDocument).mockResolvedValue({ ...VDocument, title: 'Plano final' })

    await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
    const VInput = await screen.findByLabelText('Título do documento')
    expect(VInput).toHaveValue('Plano')

    fireEvent.change(VInput, { target: { value: 'Plano final' } })
    fireEvent.blur(VInput)

    await waitFor(() =>
      expect(FRenameDocument).toHaveBeenCalledWith(
        VDocument.id,
        { title: 'Plano final' },
        undefined,
      ),
    )
  })

  it('does not call the API when the title did not change', async () => {
    vi.mocked(FGetDocument).mockResolvedValue(VDocument)

    await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
    fireEvent.blur(await screen.findByLabelText('Título do documento'))

    await new Promise((VResolve) => setTimeout(VResolve, 20))
    expect(FRenameDocument).not.toHaveBeenCalled()
  })

  it('shows the owner the delete action', async () => {
    vi.mocked(FGetDocument).mockResolvedValue(VDocument)

    await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)

    expect(await screen.findByRole('button', { name: 'Apagar' })).toBeInTheDocument()
  })

  it('shows "not found" for a document the person cannot access', async () => {
    vi.mocked(FGetDocument).mockRejectedValue(
      new CApiError('DocumentNotFound', 'Document not found.', 404),
    )

    await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)

    expect(await screen.findByText('Documento não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para meus documentos' })).toBeInTheDocument()
  })

  it.each([
    ['owner', true, true],
    ['editor', true, false],
    ['commenter', false, false],
    ['viewer', false, false],
  ] as const)('shows the %s only the actions of the role', async (VRole, VRenames, VOwns) => {
    vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: VRole })

    await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
    await screen.findByText(VRoleLabels[VRole])

    expect(screen.queryByLabelText('Título do documento') !== null).toBe(VRenames)
    expect(screen.queryByRole('button', { name: 'Compartilhar' }) !== null).toBe(VOwns)
    expect(screen.queryByRole('button', { name: 'Apagar' }) !== null).toBe(VOwns)
    expect(screen.queryByText(/Você está como/)).not.toBeInTheDocument()
  })

  describe('editor', () => {
    it.each([
      ['owner', true],
      ['editor', true],
      ['commenter', false],
      ['viewer', false],
    ] as const)(
      'shows the %s the saved content, editable only from editor up',
      async (VRole, VEdits) => {
        vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: VRole })

        await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
        const VContent = await screen.findByLabelText('Conteúdo do documento')

        expect(VContent).toHaveTextContent('Primeira linha')
        expect(VContent).toHaveAttribute('contenteditable', String(VEdits))
        expect(screen.queryByRole('toolbar', { name: 'Formatação' }) !== null).toBe(VEdits)
      },
    )

    it('saves the content with Ctrl+S and shows when it is saved', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)

      await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
      await screen.findByLabelText('Conteúdo do documento')
      fireEvent.click(screen.getByRole('button', { name: 'Título 1' }))
      expect(await screen.findByText('Alterações não salvas')).toBeInTheDocument()

      fireEvent.keyDown(window, { key: 's', ctrlKey: true })

      await waitFor(() => expect(FSaveDocumentContent).toHaveBeenCalledTimes(1))
      expect(vi.mocked(FSaveDocumentContent).mock.calls[0]?.[0]).toBe(VDocument.id)
      expect(await screen.findByText('Salvo')).toBeInTheDocument()
    })

    it('saves on its own after a pause, with the link token', async () => {
      vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: 'editor' })

      await FRenderGuest()
      await screen.findByLabelText('Conteúdo do documento')
      fireEvent.click(screen.getByRole('button', { name: 'Título 1' }))

      await waitFor(() => expect(FSaveDocumentContent).toHaveBeenCalled(), {
        timeout: VAutosaveDelayMs + 1000,
      })
      const [VId, VContent, VToken] = vi.mocked(FSaveDocumentContent).mock.calls[0] ?? []
      expect(VId).toBe(VDocument.id)
      expect(JSON.stringify(VContent)).toContain('"heading"')
      expect(VToken).toBe('tok')
    })

    it('offers a retry when saving fails', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      vi.mocked(FSaveDocumentContent).mockRejectedValueOnce(new TypeError('Failed to fetch'))

      await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
      await screen.findByLabelText('Conteúdo do documento')
      fireEvent.click(screen.getByRole('button', { name: 'Título 1' }))
      fireEvent.keyDown(window, { key: 's', ctrlKey: true })

      expect(await screen.findByText('Não foi possível salvar')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))

      await waitFor(() => expect(FSaveDocumentContent).toHaveBeenCalledTimes(2))
      expect(await screen.findByText('Salvo')).toBeInTheDocument()
    })

    it('says when the content cannot be loaded and loads it again', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      vi.mocked(FGetDocumentContent).mockRejectedValueOnce(new TypeError('Failed to fetch'))

      await FRenderWithProviders(<DocumentPage documentId={VDocument.id} />)
      expect(await screen.findByText('Não foi possível carregar o conteúdo')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))

      expect(await screen.findByLabelText('Conteúdo do documento')).toHaveTextContent(
        'Primeira linha',
      )
    })
  })

  describe('guest by link', () => {
    it('sees who they are and how to create an account, and no account actions', async () => {
      vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: 'viewer' })

      await FRenderGuest()
      await screen.findByText('Leitor')

      expect(FGetDocument).toHaveBeenCalledWith(VDocument.id, 'tok')
      expect(screen.getByRole('note')).toHaveTextContent('Você está como Coelho Anônimo')
      expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute(
        'href',
        '/auth/register',
      )
      expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Meus documentos' })).not.toBeInTheDocument()
    })

    it('renames with the link token', async () => {
      vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: 'editor' })
      vi.mocked(FRenameDocument).mockResolvedValue({ ...VDocument, role: 'editor', title: 'X' })

      await FRenderGuest()
      const VInput = await screen.findByLabelText('Título do documento')
      fireEvent.change(VInput, { target: { value: 'X' } })
      fireEvent.blur(VInput)

      await waitFor(() =>
        expect(FRenameDocument).toHaveBeenCalledWith(VDocument.id, { title: 'X' }, 'tok'),
      )
    })

    it('is told that the link may be revoked or expired', async () => {
      vi.mocked(FGetDocument).mockRejectedValue(
        new CApiError('DocumentNotFound', 'Document not found.', 404),
      )

      await FRenderGuest()

      expect(await screen.findByText(/expirado ou sido revogado/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Entrar com uma conta' })).toBeInTheDocument()
    })
  })
})
