import { type TDocumentResponse, VCollabTrackedUpdateFrame } from '@cowrite/contracts'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { VI18n } from '@/i18n'
import { CApiError } from '@/lib/api-client'
import { FFakeWebSockets } from '@/test/fake-web-socket'
import { FRenderWithProviders } from '@/test/render-with-providers'
import { FSync } from '../collab/sync'
import { DocumentPage } from './document-page'
import { FGetDocument, FRenameDocument } from './documents-api'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))
vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signOut: vi.fn() } }))
vi.mock('./documents-api', () => ({
  FListDocuments: vi.fn(),
  FCreateDocument: vi.fn(),
  FRenameDocument: vi.fn(),
  FDeleteDocument: vi.fn(),
  FGetDocument: vi.fn(),
}))

const VDocument: TDocumentResponse = {
  id: '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10',
  title: 'Plano',
  ownerId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b',
  ownerName: 'Ana',
  role: 'owner',
  createdAt: '2026-12-11T10:00:00.000Z',
  updatedAt: '2026-12-11T10:00:00.000Z',
}

const VGuest = { id: '3d5f7a9b-1c2e-4f60-8a7b-9c0d1e2f3a4b', name: 'Coelho Anônimo' }

function FRenderGuest() {
  return FRenderWithProviders(
    <DocumentPage documentId={VDocument.id} userId={VGuest.id} linkToken="tok" guest={VGuest} />,
  )
}

let VSockets: ReturnType<typeof FFakeWebSockets>

/** Opens the page as the owner and waits for the socket it opens. */
function FHandshake(VRole: TDocumentResponse['role'], VSupportsSave = false) {
  const VSocket = VSockets.last()
  let VReady = false
  const VServer = FSync((VBytes) => {
    if (VReady) VSocket.receive(new Uint8Array(VBytes).buffer)
  })
  const VP = new Y.XmlElement('paragraph')
  const VText = new Y.XmlText()
  VText.insert(0, 'Primeira linha')
  VP.insert(0, [VText])
  VServer.doc.getXmlFragment('default').insert(0, [VP])
  VReady = true
  VSocket.send.mockImplementation((VFrame) => {
    VServer.receive(VFrame, true)
  })
  VSocket.receive({ type: 'role', role: VRole })
  if (VSupportsSave) VSocket.receive({ type: 'save-support' })
  VSocket.accept()
  VServer.start()
  return VServer
}

async function FOpenPage(VRole: TDocumentResponse['role'] = 'owner') {
  const VPage = await FRenderWithProviders(
    <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
  )
  await waitFor(() => expect(VSockets.all).toHaveLength(1))
  expect(screen.queryByLabelText('Conteúdo do documento')).toBeNull()
  expect(screen.getByRole('status', { name: 'Carregando conteúdo' })).toHaveTextContent(
    'Carregando…',
  )
  act(() => {
    FHandshake(VRole)
  })
  await screen.findByLabelText('Conteúdo do documento')
  expect(screen.queryByText('Carregando…')).not.toBeInTheDocument()
  return VPage
}

describe('DocumentPage', () => {
  afterEach(() => vi.unstubAllGlobals())
  beforeEach(() => {
    vi.clearAllMocks()
    VSockets = FFakeWebSockets()
  })

  it('switches editing both ways and stops after revocation', async () => {
    vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: 'editor' })
    await FOpenPage('editor')
    const VContent = { editable: () => screen.getByLabelText('Conteúdo do documento') }

    // Losing the edition drops the local changes: a new connection syncs a new document.
    act(() => VSockets.last().receive({ type: 'role', role: 'viewer' }))
    expect(VSockets.all).toHaveLength(2)
    act(() => {
      FHandshake('viewer')
    })
    await waitFor(() => expect(VContent.editable()).toHaveAttribute('contenteditable', 'false'))
    act(() => VSockets.last().receive({ type: 'role', role: 'editor' }))
    await waitFor(() => expect(VContent.editable()).toHaveAttribute('contenteditable', 'true'))
    expect(VSockets.all).toHaveLength(2)

    act(() => VSockets.last().lose(4403))
    expect(await screen.findByText('Seu acesso a este documento foi removido')).toBeInTheDocument()
    expect(screen.queryByLabelText('Conteúdo do documento')).toBeNull()
    window.dispatchEvent(new Event('online'))
    expect(VSockets.all).toHaveLength(2)
  })

  it('renames from the title field when it loses focus', async () => {
    vi.mocked(FGetDocument).mockResolvedValue(VDocument)
    vi.mocked(FRenameDocument).mockResolvedValue({ ...VDocument, title: 'Plano final' })

    await FRenderWithProviders(
      <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
    )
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

    await FRenderWithProviders(
      <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
    )
    fireEvent.blur(await screen.findByLabelText('Título do documento'))

    await new Promise((VResolve) => setTimeout(VResolve, 20))
    expect(FRenameDocument).not.toHaveBeenCalled()
  })

  it('submits the changed title once when Enter is followed by blur before the save completes', async () => {
    vi.mocked(FGetDocument).mockResolvedValue(VDocument)
    let FCompleteSave!: (VResult: TDocumentResponse) => void
    vi.mocked(FRenameDocument).mockReturnValue(
      new Promise((FResolve) => {
        FCompleteSave = FResolve
      }),
    )

    await FRenderWithProviders(
      <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
    )
    const VInput = await screen.findByLabelText('Título do documento')
    fireEvent.change(VInput, { target: { value: 'Plano final' } })
    const VForm = VInput.closest('form')
    if (!VForm) throw new Error('Missing document title form')
    fireEvent.submit(VForm)
    await waitFor(() => expect(FRenameDocument).toHaveBeenCalledTimes(1))
    await act(async () => {
      fireEvent.blur(VInput)
    })

    expect(FRenameDocument).toHaveBeenCalledTimes(1)
    await act(async () => FCompleteSave({ ...VDocument, title: 'Plano final' }))
  })

  it('shows the owner the document actions beside the link back to the list', async () => {
    vi.mocked(FGetDocument).mockResolvedValue(VDocument)

    await FRenderWithProviders(
      <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
    )

    const VMain = within(screen.getByRole('main'))
    expect(await VMain.findByRole('button', { name: 'Apagar' })).toBeInTheDocument()
    expect(VMain.getByRole('button', { name: 'Compartilhar' })).toBeInTheDocument()
    expect(VMain.getByRole('link', { name: 'Meus documentos' })).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getAllByRole('button')).toEqual([
      screen.getByRole('button', { name: 'Mudar idioma para inglês' }),
      screen.getByRole('button', { name: 'Sair' }),
    ])
  })

  it('switches language in one click while keeping the current editor and its content', async () => {
    await FOpenPage()
    const VEditor = screen.getByLabelText('Conteúdo do documento')

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Mudar idioma para inglês' }))
      expect(await screen.findByLabelText('Document content')).toBe(VEditor)
      expect(VEditor).toHaveTextContent('Primeira linha')
      expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()
      expect(localStorage.getItem('cowrite-language')).toBe('en')
      expect(document.documentElement.lang).toBe('en')

      fireEvent.click(
        screen.getByRole('button', { name: 'Switch language to Portuguese (Brazil)' }),
      )
      expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeInTheDocument()
    } finally {
      await act(() => VI18n.changeLanguage('pt-BR'))
    }
  })

  it('shows "not found" for a document the person cannot access', async () => {
    vi.mocked(FGetDocument).mockRejectedValue(
      new CApiError('DocumentNotFound', 'Document not found.', 404),
    )

    await FRenderWithProviders(
      <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
    )

    expect(await screen.findByText('Documento não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para meus documentos' })).toBeInTheDocument()
  })

  it.each([
    ['owner', 'Dono', true, true],
    ['editor', 'Editor', true, false],
    ['commenter', 'Comentarista', false, false],
    ['viewer', 'Leitor', false, false],
  ] as const)(
    'shows the %s only the actions of the role',
    async (VRole, VRoleLabel, VRenames, VOwns) => {
      vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: VRole })

      await FRenderWithProviders(
        <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
      )
      await screen.findByText(VRoleLabel)

      expect(screen.queryByLabelText('Título do documento') !== null).toBe(VRenames)
      expect(screen.queryByRole('button', { name: 'Compartilhar' }) !== null).toBe(VOwns)
      expect(screen.queryByRole('button', { name: 'Apagar' }) !== null).toBe(VOwns)
      expect(screen.queryByText(/Você está como/)).not.toBeInTheDocument()
    },
  )

  describe('editor', () => {
    it('marks local edits pending until their receipts arrive, including after reconnecting', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      await FOpenPage()
      const VBadge = screen.getByRole('status', { name: 'Salvamento' })
      expect(VBadge).toHaveTextContent(/^Salvo$/)

      const VFirstSocket = VSockets.last()
      act(() => VFirstSocket.receive({ type: 'save-support' }))
      fireEvent.click(screen.getByRole('button', { name: 'Título 1' }))
      expect(VBadge).toHaveTextContent('Salvando…')
      expect(
        VFirstSocket.send.mock.calls.some(([VFrame]) => VFrame[0] === VCollabTrackedUpdateFrame),
      ).toBe(true)

      fireEvent.click(screen.getByRole('button', { name: 'Título 2' }))
      act(() => VFirstSocket.receive({ type: 'saved', updateId: 1 }))
      expect(VBadge).toHaveTextContent('Salvando…')

      act(() => VFirstSocket.lose())
      expect(VBadge).toHaveTextContent('Não salvo')
      act(() => window.dispatchEvent(new Event('online')))
      const VNewSocket = VSockets.last()
      expect(VNewSocket).not.toBe(VFirstSocket)
      act(() => FHandshake('owner', true))
      await waitFor(() =>
        expect(
          VNewSocket.send.mock.calls.some(
            ([VFrame]) => VFrame[0] === VCollabTrackedUpdateFrame && VFrame[1] === 2,
          ),
        ).toBe(true),
      )
      expect(VBadge).toHaveTextContent('Salvando…')
      act(() => VNewSocket.receive({ type: 'saved', updateId: 2 }))
      expect(VBadge).toHaveTextContent(/^Salvo$/)
    })

    it.each([
      ['owner', true],
      ['editor', true],
      ['commenter', false],
      ['viewer', false],
    ] as const)(
      'shows the %s the saved content, editable only from editor up',
      async (VRole, VEdits) => {
        vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: VRole })

        await FOpenPage(VRole)
        expect(VSockets.last().send.mock.calls.some(([VFrame]) => VFrame[1] === 2)).toBe(false)
        const VContent = await screen.findByLabelText('Conteúdo do documento')

        expect(VContent).toHaveTextContent('Primeira linha')
        expect(VContent).toHaveAttribute('contenteditable', String(VEdits))
        expect(screen.queryByRole('toolbar', { name: 'Formatação' }) !== null).toBe(VEdits)
      },
    )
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

  describe('who is in the document', () => {
    const VMe = { userId: VDocument.ownerId, name: 'Ana', isAnonymous: false }
    const VVisitor = { userId: VGuest.id, name: VGuest.name, isAnonymous: true }

    it('opens no socket until the document loads, nor without access', async () => {
      vi.mocked(FGetDocument).mockRejectedValue(
        new CApiError('DocumentNotFound', 'Document not found.', 404),
      )

      await FRenderWithProviders(
        <DocumentPage documentId={VDocument.id} userId={VDocument.ownerId} />,
      )
      await screen.findByText('Documento não encontrado')
      await new Promise((VResolve) => setTimeout(VResolve, 20))

      expect(VSockets.all).toHaveLength(0)
    })

    it('shows people arriving and leaving, and closes the socket with the page', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      const { unmount: FUnmount } = await FOpenPage()
      const VSocket = VSockets.last()

      act(() => {
        VSocket.receive({ type: 'presence', users: [VMe, VVisitor] })
      })
      expect(
        within(screen.getByRole('banner')).getByRole('img', {
          name: 'No documento: Você e Coelho Anônimo',
        }),
      ).toBeInTheDocument()

      act(() => VSocket.receive({ type: 'presence', users: [VMe] }))
      expect(screen.getByRole('img', { name: 'No documento: Você' })).toBeInTheDocument()

      FUnmount()
      expect(VSocket.close).toHaveBeenCalled()
    })

    it('warns when the connection is limited and keeps the editor', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      await FOpenPage()

      act(() => VSockets.last().lose(4429))

      expect(toast.warning).toHaveBeenCalledWith(
        'Sua conexão foi limitada por excesso de mensagens.',
        expect.objectContaining({ description: expect.stringMatching(/não se perdem/) }),
      )
      expect(screen.getByLabelText('Conteúdo do documento')).toBeInTheDocument()
    })

    it('shows who only reads a notice only when the connection drops', async () => {
      vi.mocked(FGetDocument).mockResolvedValue({ ...VDocument, role: 'viewer' })
      await FOpenPage('viewer')

      expect(screen.queryByRole('toolbar')).toBeNull()
      expect(screen.getByRole('status', { name: 'Conexão' })).toBeEmptyDOMElement()
      act(() => VSockets.last().lose())
      expect(await screen.findByText('Reconectando…', {}, { timeout: 3000 })).toBeInTheDocument()
    })

    it('keeps the editor and its local changes when the API goes away', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      const { queryClient: VQueryClient } = await FOpenPage()
      act(() => {
        VSockets.last().receive({ type: 'presence', users: [VMe] })
      })

      vi.mocked(FGetDocument).mockRejectedValue(new TypeError('Failed to fetch'))
      act(() => VSockets.last().lose())
      // What a return to the tab does.
      await act(() => VQueryClient.refetchQueries())

      expect(screen.queryByRole('img', { name: /No documento/ })).not.toBeInTheDocument()
      expect(screen.getByLabelText('Conteúdo do documento')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Título 1' }))
      // A short drop does not blink: the indicator changes only if the drop lasts.
      expect(screen.getByRole('status', { name: 'Conexão' })).toBeEmptyDOMElement()
      expect(await screen.findByText('Reconectando…', {}, { timeout: 3000 })).toBeInTheDocument()
      expect(screen.getByLabelText('Conteúdo do documento').querySelector('h1')).toBeTruthy()
    })

    it('shows "not found" and stops when the access was removed', async () => {
      vi.mocked(FGetDocument).mockResolvedValue(VDocument)
      await FOpenPage()

      vi.mocked(FGetDocument).mockRejectedValue(
        new CApiError('DocumentNotFound', 'Document not found.', 404),
      )
      act(() => {
        VSockets.last().lose()
        window.dispatchEvent(new Event('online'))
      })
      act(() => VSockets.last().lose())

      expect(await screen.findByText('Documento não encontrado')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Compartilhar' })).not.toBeInTheDocument()
      expect(VSockets.all).toHaveLength(2)
    })
  })
})
