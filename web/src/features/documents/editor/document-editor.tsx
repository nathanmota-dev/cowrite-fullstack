import type { TDocumentContent } from '@cowrite/contracts'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, type JSONContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { CheckIcon, CircleAlertIcon, RotateCwIcon } from 'lucide-react'
import { useEffect } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { FUseDocumentContent, FUseSaveDocumentContent } from '../document-queries'
import { FDocumentErrorMessage, FIsAccessError } from '../documents-error'
import { EditorToolbar } from './editor-toolbar'
import { FUseAutosave, type TAutosaveStatus } from './use-autosave'

/** The blocks of decision #6: paragraphs, H1 to H3, lists, code, bold and italic. */
const VExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    blockquote: false,
    horizontalRule: false,
    link: false,
    strike: false,
    underline: false,
  }),
]

interface IDocumentEditorProps {
  documentId: string
  linkToken?: string
  /** Editor role or higher: shows the toolbar and saves. Otherwise the content is read-only. */
  maySave: { current: boolean }
  editable: boolean
}

/**
 * Loads the document content and shows the editor. Changes are saved on their own a moment
 * after the person stops typing, or right away with Ctrl/⌘+S.
 */
export function DocumentEditor({ documentId, linkToken, maySave, editable }: IDocumentEditorProps) {
  const content = FUseDocumentContent({ documentId, linkToken })

  if (content.isPending) {
    return (
      <div className="grid gap-3" role="status" aria-busy="true" aria-label="Carregando conteúdo">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    )
  }

  if (content.isError) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>Não foi possível carregar o conteúdo</AlertTitle>
        <AlertDescription className="grid justify-items-start gap-3">
          <p>{FDocumentErrorMessage(content.error)}</p>
          <Button variant="outline" size="sm" onClick={() => content.refetch()}>
            <RotateCwIcon data-icon="inline-start" />
            Tentar de novo
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <LoadedEditor
      maySave={maySave}
      documentId={documentId}
      linkToken={linkToken}
      editable={editable}
      initialContent={content.data.content as JSONContent | null}
    />
  )
}

interface ILoadedEditorProps extends IDocumentEditorProps {
  initialContent: JSONContent | null
}

function LoadedEditor({
  documentId,
  linkToken,
  maySave,
  editable,
  initialContent,
}: ILoadedEditorProps) {
  const saveContent = FUseSaveDocumentContent({ documentId, linkToken })
  const autosave = FUseAutosave<TDocumentContent>({
    save: (VValue) => (maySave.current ? saveContent.mutateAsync(VValue) : Promise.resolve()),
  })
  const { schedule, flush } = autosave

  const editor = useEditor({
    extensions: editable
      ? [...VExtensions, Placeholder.configure({ placeholder: 'Comece a escrever…' })]
      : VExtensions,
    content: initialContent,
    editable,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: 'tiptap-content min-h-80 px-1 py-6 outline-none',
        'aria-label': 'Conteúdo do documento',
      },
    },
    onUpdate: ({ editor: VEditor }) => schedule(VEditor.getJSON() as TDocumentContent),
  })

  useEffect(() => {
    editor.setEditable(editable, false)
    if (!editable) return
    const controller = new AbortController()
    window.addEventListener(
      'keydown',
      (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault()
          void flush()
        }
      },
      { signal: controller.signal },
    )
    return () => controller.abort()
  }, [editor, editable, flush])

  return (
    <div className="flex flex-1 flex-col">
      {!editable && autosave.status !== 'saved' && (
        <p role="alert">Seu acesso mudou. Alterações pendentes podem não ter sido salvas.</p>
      )}
      {editable && (
        <EditorToolbar
          editor={editor}
          status={
            FIsAccessError(saveContent.error) ? (
              <span role="alert">{FDocumentErrorMessage(saveContent.error)}</span>
            ) : (
              <SaveStatus status={autosave.status} onRetry={() => void flush()} />
            )
          }
        />
      )}
      <EditorContent editor={editor} className="flex flex-1 flex-col" />
    </div>
  )
}

function SaveStatus({ status, onRetry }: { status: TAutosaveStatus; onRetry: () => void }) {
  if (status === 'error') {
    return (
      <span role="alert" className="flex items-center gap-2 text-sm text-destructive">
        <CircleAlertIcon className="size-4" />
        <span className="max-sm:sr-only">Não foi possível salvar</span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </span>
    )
  }
  return (
    <span role="status" className="flex items-center gap-1.5 text-sm text-muted-foreground">
      {status === 'saved' ? (
        <>
          <CheckIcon className="size-4" />
          Salvo
        </>
      ) : status === 'saving' ? (
        <>
          <Spinner className="size-4" role="presentation" aria-hidden />
          Salvando…
        </>
      ) : (
        'Alterações não salvas'
      )}
    </span>
  )
}
