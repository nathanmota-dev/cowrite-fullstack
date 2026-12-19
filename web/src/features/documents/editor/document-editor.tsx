import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { CircleAlertIcon, RotateCwIcon } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import type { Awareness } from 'y-protocols/awareness'
import type { Doc } from 'yjs'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FCaretRenderer } from '@/features/collab/collab-carets'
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
  /** Connection state, at the end of the toolbar. */
  status?: ReactNode
}

export function DocumentEditor({
  doc,
  awareness,
  failed,
  retry,
  editable,
  status,
}: IDocumentEditorProps) {
  if (doc && awareness)
    return (
      <LoadedEditor
        key={doc.guid + String(editable)}
        doc={doc}
        awareness={awareness}
        editable={editable}
        status={status}
      />
    )
  if (!failed) {
    return (
      <div className="grid gap-3" role="status" aria-busy="true" aria-label="Carregando conteúdo">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    )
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

function LoadedEditor({
  doc,
  awareness,
  editable,
  status,
}: {
  doc: Doc
  awareness: Awareness
  editable: boolean
  status?: ReactNode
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
        class: 'tiptap-content min-h-80 px-1 py-6 outline-none',
        'aria-label': 'Conteúdo do documento',
        // Without focus, a read-only editor would not share where the person is reading.
        ...(editable ? {} : { tabindex: '0', 'aria-readonly': 'true' }),
      },
    },
  })
  return (
    <div className="flex flex-1 flex-col">
      {editable && <EditorToolbar editor={editor} status={status} />}
      <EditorContent editor={editor} className="flex flex-1 flex-col" />
    </div>
  )
}
