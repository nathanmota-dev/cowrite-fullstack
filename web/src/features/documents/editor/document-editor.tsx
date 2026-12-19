import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { CircleAlertIcon, RotateCwIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Awareness } from 'y-protocols/awareness'
import type { Doc } from 'yjs'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FCaretRenderer } from '@/features/collab/collab-carets'
import type { TDocumentSaveState } from '@/features/collab/use-collab'
import { cn } from '@/lib/utils'
import { EditorToolbar } from './editor-toolbar'

/** The blocks of decision #6: paragraphs, H1 to H3, lists, code, bold and italic. */
const VExtensions = [
  StarterKit.configure({
    undoRedo: false,
    trailingNode: false,
    heading: { levels: [1, 2, 3] },
    blockquote: false,
    horizontalRule: false,
    link: false,
    strike: false,
    underline: false,
  }),
]

interface IDocumentEditorProps {
  doc?: Doc
  /** The cursors of the same document, sent and received with it. */
  awareness?: Awareness
  failed: boolean
  retry: () => void
  editable: boolean
  saveState: TDocumentSaveState
}

export function DocumentEditor({
  doc,
  awareness,
  failed,
  retry,
  editable,
  saveState,
}: IDocumentEditorProps) {
  if (doc && awareness)
    return (
      <LoadedEditor
        key={doc.guid + String(editable)}
        doc={doc}
        awareness={awareness}
        editable={editable}
        saveState={saveState}
      />
    )
  if (!failed) {
    return <DocumentEditorSkeleton editable={editable} />
  }

  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>Não foi possível carregar o conteúdo</AlertTitle>
      <AlertDescription className="grid justify-items-start gap-3">
        <p>Verifique a conexão e tente novamente.</p>
        <Button variant="outline" size="sm" onClick={retry}>
          <RotateCwIcon data-icon="inline-start" />
          Tentar de novo
        </Button>
      </AlertDescription>
    </Alert>
  )
}

export function DocumentEditorSkeleton({
  editable = false,
  label = 'Carregando conteúdo',
}: {
  editable?: boolean
  label?: string
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="grid gap-2 motion-reduce:[&_[data-slot=skeleton]]:animate-none"
    >
      {editable && (
        <div className="flex flex-wrap gap-2 px-2 py-1.5" aria-hidden="true">
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-28" />
        </div>
      )}
      <div className="min-h-80 rounded-lg border px-3 py-4 sm:px-4">
        <p className="text-sm text-muted-foreground">Carregando…</p>
        <div className="mt-5 grid gap-3" aria-hidden="true">
          <Skeleton className="mb-1 h-6 w-2/5" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="mt-3 h-4 w-11/12" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    </div>
  )
}

function LoadedEditor({
  doc,
  awareness,
  editable,
  saveState,
}: {
  doc: Doc
  awareness: Awareness
  editable: boolean
  saveState: TDocumentSaveState
}) {
  const [carets] = useState(() => FCaretRenderer(awareness))
  useEffect(() => carets.watch(), [carets])
  const editor = useEditor({
    extensions: [
      ...VExtensions,
      Collaboration.configure({ document: doc, field: 'default' }),
      // The server fills in the name and the id: the person's own state has only the cursor.
      CollaborationCaret.configure({
        provider: { awareness },
        user: {},
        render: carets.render,
        selectionRender: carets.selectionRender,
      }),
      ...(editable ? [Placeholder.configure({ placeholder: 'Comece a escrever…' })] : []),
    ],
    editable,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: cn(
          'tiptap-content min-h-80 outline-none',
          editable
            ? 'rounded-lg border px-3 py-4 focus:border-ring focus:ring-3 focus:ring-ring/50 sm:px-4'
            : 'px-1 py-4',
        ),
        'aria-label': 'Conteúdo do documento',
        // Without focus, a read-only editor would not share where the person is reading.
        ...(editable ? {} : { tabindex: '0', 'aria-readonly': 'true' }),
      },
    },
  })
  return (
    <div className="flex flex-col gap-2">
      {editable && <EditorToolbar editor={editor} saveState={saveState} />}
      <EditorContent editor={editor} />
    </div>
  )
}
