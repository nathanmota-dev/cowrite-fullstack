import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { FileTextIcon, QuoteIcon, RotateCcwIcon, SparklesIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

interface IDoc {
  id: string
  title: string
  question: string
  answer: string
  source: string
}

const VDocs: IDoc[] = [
  {
    id: 'q1',
    title: 'Planejamento Q1',
    question: 'Qual a meta principal do trimestre?',
    answer: 'Dobrar os workspaces ativos, com foco em times de até 20 pessoas.',
    source: 'Metas para o Q1',
  },
  {
    id: 'meeting',
    title: 'Notas da reunião',
    question: 'O que ficou decidido sobre o lançamento?',
    answer: 'O lançamento ficou para 12 de março, depois da revisão de segurança.',
    source: 'Decisões',
  },
  {
    id: 'roadmap',
    title: 'Roadmap',
    question: 'O que vem depois do histórico de versões?',
    answer: 'Comentários em linha e menções, previstos para o segundo trimestre.',
    source: 'Próximas entregas',
  },
]

const VDropZoneId = 'ask-ai'

/**
 * "Ask your docs": dragging a document into the AI box asks a question about it, and the answer
 * cites the block it came from.
 */
export function AskDocsDemo() {
  const [dragging, setDragging] = useState<IDoc | null>(null)
  const [asked, setAsked] = useState<IDoc | null>(null)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor))

  function onDragStart({ active }: DragStartEvent) {
    setDragging(VDocs.find((VDoc) => VDoc.id === active.id) ?? null)
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setDragging(null)
    if (over?.id !== VDropZoneId) return
    setAsked(VDocs.find((VDoc) => VDoc.id === active.id) ?? null)
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="flex w-full max-w-[460px] flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {VDocs.map((VDoc) => (
            <DocChip key={VDoc.id} doc={VDoc} used={asked?.id === VDoc.id} />
          ))}
        </div>
        <AiBox asked={asked} onReset={() => setAsked(null)} />
      </div>
      {/* Portal: the carousel slide has a transform, which would misplace the fixed overlay. */}
      {createPortal(
        <DragOverlay dropAnimation={null}>
          {dragging && <DocChipView title={dragging.title} className="rotate-2 shadow-xl" />}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  )
}

function DocChip({ doc, used }: { doc: IDoc; used: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: doc.id })

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-label={`Arraste "${doc.title}" para perguntar à IA`}
      className={cn(
        'cursor-grab touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing',
        isDragging && 'opacity-40',
      )}
      {...listeners}
      {...attributes}
    >
      <DocChipView title={doc.title} className={cn(used && 'border-brand/50 text-brand')} />
    </button>
  )
}

function DocChipView({ title, className }: { title: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs font-medium shadow-sm',
        className,
      )}
    >
      <FileTextIcon className="size-3.5 text-muted-foreground" />
      {title}
    </span>
  )
}

function AiBox({ asked, onReset }: { asked: IDoc | null; onReset: () => void }) {
  const { setNodeRef, isOver, active } = useDroppable({ id: VDropZoneId })
  const typed = useTypewriter(asked?.answer ?? '')
  const done = asked !== null && typed.length === asked.answer.length

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'relative min-h-[220px] rounded-2xl border bg-card/90 p-5 shadow-2xl shadow-black/5 backdrop-blur transition-all dark:shadow-black/40',
        active && 'border-dashed border-brand/50',
        isOver && 'scale-[1.02] border-brand bg-brand/5 ring-4 ring-brand/10',
      )}
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
          <span className="flex size-5 items-center justify-center rounded-md bg-brand text-brand-foreground">
            <SparklesIcon className="size-3" />
          </span>
          Pergunte aos seus docs
        </span>
        {asked && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
          >
            <RotateCcwIcon className="size-3" />
            Outra pergunta
          </button>
        )}
      </div>

      {asked ? (
        <div className="space-y-3">
          <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
            {asked.question}
          </p>
          <p className="max-w-[90%] text-sm leading-relaxed">
            {typed}
            {!done && (
              <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-caret-blink bg-brand" />
            )}
          </p>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-[11px] text-muted-foreground transition-opacity duration-300',
              done ? 'opacity-100' : 'opacity-0',
            )}
          >
            <QuoteIcon className="size-3 text-brand" />
            {asked.title} · <span className="font-medium text-foreground">{asked.source}</span>
          </span>
        </div>
      ) : (
        <div className="flex h-[140px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-center">
          <p className="text-sm font-medium">Solte um documento aqui</p>
          <p className="text-xs text-muted-foreground">A IA responde e mostra de onde tirou</p>
        </div>
      )}
    </div>
  )
}

/** Reveals `text` a few characters at a time. */
function useTypewriter(text: string): string {
  const [length, setLength] = useState(0)

  useEffect(() => {
    setLength(0)
    if (!text) return
    const VTimer = window.setInterval(() => {
      setLength((VCurrent) => {
        if (VCurrent >= text.length) {
          window.clearInterval(VTimer)
          return VCurrent
        }
        return VCurrent + 2
      })
    }, 30)
    return () => window.clearInterval(VTimer)
  }, [text])

  return text.slice(0, length)
}
