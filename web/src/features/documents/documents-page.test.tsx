import type { TDocumentResponse } from '@cowrite/contracts'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FRemoveMember } from '@/features/sharing/sharing-api'
import { CApiError } from '@/lib/api-client'
import { FRenderWithProviders } from '@/test/render-with-providers'
import { type TDocumentsScope, VDocumentKeys } from './document-queries'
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

vi.mock('@/features/sharing/sharing-api', () => ({ FRemoveMember: vi.fn() }))

const VUserId = '1c9f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b'

/** Keeps the open tab, as the route does in the URL. */
function Home() {
  const [scope, setScope] = useState<TDocumentsScope>('owned')
  return <DocumentsPage userId={VUserId} scope={scope} onScopeChange={setScope} />
}

const VNow = new Date().toISOString()

function FDocument(VOverrides: Partial<TDocumentResponse> = {}): TDocumentResponse {
  return {
    id: '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10',
    title: 'Plano de lançamento',
    ownerId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b',
    ownerName: 'Ana',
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

const VShared = FDocument({ id: 'shared-id', title: 'Da Ana', role: 'viewer' })

async function FOpenSharedTab(VDocument = VShared) {
  vi.mocked(FListDocuments).mockImplementation(async ({ scope: VScope }) =>
    FPage(VScope === 'shared' ? [VDocument] : [FDocument()]),
  )
  const VPage = await FRenderWithProviders(<Home />)
  await screen.findByText('Plano de lançamento')
  // Radix selects the tab on mouse down.
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Compartilhados comigo' }))
  await screen.findByText(VDocument.title)
  return VPage
}

describe('DocumentsPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists the documents, with "Sem título" for an empty title', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(
      FPage([FDocument(), FDocument({ id: '7a1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10', title: '' })]),
    )

    await FRenderWithProviders(<Home />)

    expect(await screen.findByText('Plano de lançamento')).toBeInTheDocument()
    expect(screen.getByText('Sem título')).toBeInTheDocument()
    expect(screen.getAllByText('Editado agora')).toHaveLength(2)
  })

  it('shows the empty state when there is no document', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([]))

    await FRenderWithProviders(<Home />)

    expect(await screen.findByText('Nenhum documento ainda')).toBeInTheDocument()
  })

  it('creates and opens a document from the button beside the page title', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([]))
    vi.mocked(FCreateDocument).mockResolvedValue(FDocument({ id: 'new-document-id' }))

    await FRenderWithProviders(<Home />)
    const VMain = within(screen.getByRole('main'))
    expect(VMain.getByRole('heading', { name: 'Documentos' })).toBeInTheDocument()
    const VCreate = VMain.getByRole('button', { name: 'Novo documento' })
    expect(
      within(screen.getByRole('banner')).queryByRole('button', { name: 'Novo documento' }),
    ).toBeNull()
    fireEvent.click(VCreate)

    expect(await screen.findByText('Página: documento new-document-id')).toBeInTheDocument()
    expect(FCreateDocument).toHaveBeenCalledWith({})
  })

  it('toasts the API error when creating fails', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([]))
    vi.mocked(FCreateDocument).mockRejectedValue(
      new CApiError('Unauthorized', 'Authentication is required.', 401),
    )

    await FRenderWithProviders(<Home />)
    fireEvent.click(screen.getByRole('button', { name: 'Novo documento' }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Sua sessão expirou. Entre de novo para continuar.'),
    )
  })

  it('validates the title in the rename dialog, then renames', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([FDocument()]))
    vi.mocked(FRenameDocument).mockResolvedValue(FDocument({ title: 'Novo nome' }))

    await FRenderWithProviders(<Home />)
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
      expect(FRenameDocument).toHaveBeenCalledWith(
        FDocument().id,
        { title: 'Novo nome' },
        undefined,
      ),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('asks for confirmation before deleting', async () => {
    vi.mocked(FListDocuments).mockResolvedValue(FPage([FDocument()]))
    vi.mocked(FDeleteDocument).mockResolvedValue(null)

    await FRenderWithProviders(<Home />)
    await screen.findByText('Plano de lançamento')
    fireEvent.click(within(await FOpenActions('Plano de lançamento')).getByText('Apagar'))

    const VDialog = await screen.findByRole('alertdialog')
    expect(within(VDialog).getByText('Apagar “Plano de lançamento”?')).toBeInTheDocument()
    expect(FDeleteDocument).not.toHaveBeenCalled()

    fireEvent.click(within(VDialog).getByRole('button', { name: 'Apagar' }))

    await waitFor(() => expect(FDeleteDocument).toHaveBeenCalledWith(FDocument().id))
    expect(toast.success).toHaveBeenCalledWith('Documento apagado.')
  })

  describe('shared with me', () => {
    it('lists the documents of the open tab, with the owner and my role', async () => {
      await FOpenSharedTab()

      expect(FListDocuments).toHaveBeenNthCalledWith(1, { scope: 'owned', page: 1, pageSize: 20 })
      expect(FListDocuments).toHaveBeenLastCalledWith({ scope: 'shared', page: 1, pageSize: 20 })
      expect(screen.getByText('Plano de lançamento')).not.toBeVisible()
      expect(screen.getByText('De Ana')).toBeInTheDocument()
      expect(screen.getByText('Leitor')).toBeInTheDocument()
    })

    it('keeps the last page visible while refreshing it after a tab switch', async () => {
      let VOpenedSecondPage = false
      let FFinishRefresh!: (VPage: ReturnType<typeof FPage>) => void
      const VRefresh = new Promise<ReturnType<typeof FPage>>((FResolve) => {
        FFinishRefresh = FResolve
      })
      vi.mocked(FListDocuments).mockImplementation(async ({ scope: VScope, page: VPage }) => {
        if (VScope === 'shared') return FPage([VShared])
        if (VPage === 1) return FPage([FDocument()], 21)
        if (VOpenedSecondPage) return VRefresh
        VOpenedSecondPage = true
        return FPage([FDocument({ title: 'Documento da segunda página' })], 21)
      })

      await FRenderWithProviders(<Home />)
      await screen.findByText('Plano de lançamento')
      expect(FListDocuments).toHaveBeenCalledExactlyOnceWith({
        scope: 'owned',
        page: 1,
        pageSize: 20,
      })
      fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
      const VSecondPage = await screen.findByText('Documento da segunda página')

      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Compartilhados comigo' }))
      await screen.findByText('Da Ana')
      expect(VSecondPage).not.toBeVisible()

      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Meus documentos' }))
      expect(VSecondPage).toBeVisible()
      expect(screen.getByText('Página 2 de 2')).toBeVisible()
      expect(screen.queryByRole('status', { name: 'Carregando documentos' })).toBeNull()
      await waitFor(() => expect(FListDocuments).toHaveBeenCalledTimes(4))
      expect(FListDocuments).toHaveBeenLastCalledWith({ scope: 'owned', page: 2, pageSize: 20 })

      await act(async () =>
        FFinishRefresh(FPage([FDocument({ title: 'Documento atualizado' })], 21)),
      )
      expect(await screen.findByText('Documento atualizado')).toBeVisible()
    })

    it('keeps cached rows after a failed refresh and hides them if access expires', async () => {
      const { queryClient: VQueryClient } = await FOpenSharedTab()
      vi.mocked(FListDocuments).mockRejectedValue(new TypeError('Failed to fetch'))

      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Meus documentos' }))
      await waitFor(() =>
        expect(VQueryClient.getQueryState(VDocumentKeys.list('owned', 1))?.status).toBe('error'),
      )
      expect(screen.getByText('Plano de lançamento')).toBeVisible()
      expect(screen.queryByText('Não foi possível carregar seus documentos')).toBeNull()

      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Compartilhados comigo' }))
      vi.mocked(FListDocuments).mockRejectedValue(
        new CApiError('Unauthorized', 'Authentication is required.', 401),
      )
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Meus documentos' }))
      expect(
        await screen.findByText('Sua sessão expirou. Entre de novo para continuar.'),
      ).toBeVisible()
      expect(screen.queryByText('Plano de lançamento')).toBeNull()
    })

    it('lets a viewer remove their own access after confirmation', async () => {
      vi.mocked(FRemoveMember).mockResolvedValue(null)
      await FOpenSharedTab()

      const VMenu = within(await FOpenActions('Da Ana'))
      expect(VMenu.queryByText('Renomear')).not.toBeInTheDocument()
      expect(VMenu.queryByText('Apagar')).not.toBeInTheDocument()
      fireEvent.click(VMenu.getByText('Remover meu acesso'))

      const VDialog = await screen.findByRole('alertdialog')
      expect(VDialog).toHaveAccessibleName('Remover seu acesso a “Da Ana”?')
      expect(VDialog).toHaveAccessibleDescription(/sairá da lista “Compartilhados comigo”/)
      expect(FRemoveMember).not.toHaveBeenCalled()
      fireEvent.click(within(VDialog).getByRole('button', { name: 'Remover acesso' }))

      await waitFor(() => expect(FRemoveMember).toHaveBeenCalledWith('shared-id', VUserId))
      await waitFor(() =>
        expect(toast.success).toHaveBeenCalledWith('Seu acesso pelo convite foi removido.'),
      )
    })

    it('lets an editor rename, but not delete', async () => {
      await FOpenSharedTab({ ...VShared, role: 'editor' })

      const VMenu = within(await FOpenActions('Da Ana'))
      expect(VMenu.getByText('Renomear')).toBeInTheDocument()
      expect(VMenu.queryByText('Apagar')).not.toBeInTheDocument()
    })
  })
})
