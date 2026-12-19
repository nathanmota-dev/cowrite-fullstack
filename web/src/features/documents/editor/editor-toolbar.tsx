import type { Editor } from '@tiptap/react'
import { useEditorState } from '@tiptap/react'
import {
  BoldIcon,
  CodeIcon,
  CodeXmlIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  type LucideIcon,
  Redo2Icon,
  Undo2Icon,
} from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { TDocumentSaveState } from '@/features/collab/use-collab'

const VIsMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const VMod = VIsMac ? '⌘' : 'Ctrl'

interface IFormat {
  label: string
  shortcut: string
  icon: LucideIcon
  isActive: (VEditor: Editor) => boolean
  run: (VEditor: Editor) => void
}

const VFormatGroups: IFormat[][] = [
  [
    {
      label: 'Negrito',
      shortcut: `${VMod}+B`,
      icon: BoldIcon,
      isActive: (VEditor) => VEditor.isActive('bold'),
      run: (VEditor) => VEditor.chain().focus().toggleBold().run(),
    },
    {
      label: 'Itálico',
      shortcut: `${VMod}+I`,
      icon: ItalicIcon,
      isActive: (VEditor) => VEditor.isActive('italic'),
      run: (VEditor) => VEditor.chain().focus().toggleItalic().run(),
    },
    {
      label: 'Código',
      shortcut: `${VMod}+E`,
      icon: CodeIcon,
      isActive: (VEditor) => VEditor.isActive('code'),
      run: (VEditor) => VEditor.chain().focus().toggleCode().run(),
    },
  ],
  ([1, 2, 3] as const).map((VLevel) => ({
    label: `Título ${VLevel}`,
    shortcut: `${'#'.repeat(VLevel)} + espaço`,
    icon: [Heading1Icon, Heading2Icon, Heading3Icon][VLevel - 1] as LucideIcon,
    isActive: (VEditor: Editor) => VEditor.isActive('heading', { level: VLevel }),
    run: (VEditor: Editor) => VEditor.chain().focus().toggleHeading({ level: VLevel }).run(),
  })),
  [
    {
      label: 'Lista com marcadores',
      shortcut: '- + espaço',
      icon: ListIcon,
      isActive: (VEditor) => VEditor.isActive('bulletList'),
      run: (VEditor) => VEditor.chain().focus().toggleBulletList().run(),
    },
    {
      label: 'Lista numerada',
      shortcut: '1. + espaço',
      icon: ListOrderedIcon,
      isActive: (VEditor) => VEditor.isActive('orderedList'),
      run: (VEditor) => VEditor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: 'Bloco de código',
      shortcut: '``` + espaço',
      icon: CodeXmlIcon,
      isActive: (VEditor) => VEditor.isActive('codeBlock'),
      run: (VEditor) => VEditor.chain().focus().toggleCodeBlock().run(),
    },
  ],
]

const VAllFormats = VFormatGroups.flat()
const VSaveLabels: Record<TDocumentSaveState, string> = {
  saved: 'Salvo',
  saving: 'Salvando…',
  unsaved: 'Não salvo',
  unconfirmed: 'Sem confirmação',
}

/** Keeps the editor's focus and cursor when a toolbar button is pressed with the mouse. */
function keepEditorFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault()
}

function Hint({
  label,
  shortcut,
  children,
}: {
  label: string
  shortcut: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>
        {label} <span className="text-muted-foreground">{shortcut}</span>
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Fixed formatting bar above the editor, for people who can edit. Each button shows its
 * keyboard or Markdown shortcut in a tooltip.
 */
export function EditorToolbar({
  editor,
  saveState = 'saved',
}: {
  editor: Editor
  saveState?: TDocumentSaveState
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: VEditor }) => ({
      active: VAllFormats.map((VFormat) => VFormat.isActive(VEditor)),
      canUndo: VEditor.can().undo(),
      canRedo: VEditor.can().redo(),
    }),
  })

  return (
    <TooltipProvider>
      <div
        role="toolbar"
        aria-label="Formatação"
        className="sticky top-0 z-10 flex flex-wrap items-center gap-1 bg-background px-2 py-1.5"
      >
        <Hint label="Desfazer" shortcut={`${VMod}+Z`}>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Desfazer"
            onMouseDown={keepEditorFocus}
            disabled={!state.canUndo}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2Icon />
          </Button>
        </Hint>
        <Hint label="Refazer" shortcut={`${VMod}+Shift+Z`}>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refazer"
            onMouseDown={keepEditorFocus}
            disabled={!state.canRedo}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2Icon />
          </Button>
        </Hint>
        {VFormatGroups.map((VGroup) => (
          <div key={VGroup[0]?.label} className="flex items-center gap-1">
            <Separator orientation="vertical" className="mx-1 h-5!" />
            {VGroup.map((VFormat) => {
              const VIcon = VFormat.icon
              return (
                <Hint key={VFormat.label} label={VFormat.label} shortcut={VFormat.shortcut}>
                  <Toggle
                    aria-label={VFormat.label}
                    onMouseDown={keepEditorFocus}
                    pressed={state.active[VAllFormats.indexOf(VFormat)] ?? false}
                    onPressedChange={() => VFormat.run(editor)}
                  >
                    <VIcon />
                  </Toggle>
                </Hint>
              )
            })}
          </div>
        ))}
        <Badge
          role="status"
          aria-label="Salvamento"
          variant={saveState === 'unsaved' ? 'destructive' : 'outline'}
          className="ml-auto"
        >
          {VSaveLabels[saveState]}
        </Badge>
      </div>
    </TooltipProvider>
  )
}
