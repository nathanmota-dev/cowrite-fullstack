import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { restrictToParentElement } from '@dnd-kit/modifiers'
import { CSS } from '@dnd-kit/utilities'
import { MousePointer2Icon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Cursor } from './cursor'

const VYouColor = 'var(--presence-5)'

/**
 * A document with three people editing it. The person's own cursor ("Você") can be dragged
 * around the page.
 */
export function LiveCursorsDemo() {
  const { t } = useTranslation()
  const VPeers = [
    { name: 'Ana', color: 'var(--presence-1)', className: 'top-[20%] left-[62%]', delay: '0s' },
    {
      name: t('anonymous_rabbit'),
      color: 'var(--presence-3)',
      className: 'top-[54%] left-[16%]',
      delay: '-2s',
    },
    { name: 'Rafa', color: 'var(--presence-4)', className: 'top-[72%] left-[34%]', delay: '-4s' },
  ]

  const [position, setPosition] = useState({ x: 250, y: 150 })
  const [moved, setMoved] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor))

  function onDragEnd({ delta }: DragEndEvent) {
    setPosition((VCurrent) => ({ x: VCurrent.x + delta.x, y: VCurrent.y + delta.y }))
    setMoved(true)
  }

  return (
    <DndContext sensors={sensors} modifiers={[restrictToParentElement]} onDragEnd={onDragEnd}>
      <div className="relative h-[300px] w-full max-w-[440px] rounded-2xl border bg-card/90 p-6 shadow-2xl shadow-black/5 backdrop-blur dark:shadow-black/40">
        <div className="mb-5 flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            {t('quarterly_planning')}
          </span>
          <div className="flex -space-x-1.5">
            {[...VPeers, { name: t('you'), color: VYouColor }].map((VPeer) => (
              <span
                key={VPeer.name}
                className="flex size-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-card"
                style={{ backgroundColor: VPeer.color }}
              >
                {VPeer.name.charAt(0)}
              </span>
            ))}
          </div>
        </div>
        <p className="font-heading text-xl font-semibold tracking-tight">
          {t('q1_goals')}
          <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-0.5 animate-caret-blink bg-presence-1" />
        </p>
        <div className="mt-4 space-y-2.5">
          <div className="h-2 w-full rounded-full bg-muted" />
          <div className="h-2 w-11/12 rounded-full bg-muted" />
          <div className="relative h-2 w-4/5 rounded-full bg-muted">
            <span className="absolute inset-y-0 left-1/3 w-1/3 rounded-full bg-presence-3/40" />
          </div>
        </div>
        <div className="mt-6 space-y-2.5">
          <div className="h-2 w-2/5 rounded-full bg-foreground/15" />
          <div className="h-2 w-full rounded-full bg-muted" />
          <div className="h-2 w-3/4 rounded-full bg-muted" />
        </div>

        {VPeers.map((VPeer) => (
          <div
            key={VPeer.name}
            className={cn(
              'absolute animate-cursor-drift motion-reduce:animate-none',
              VPeer.className,
            )}
            style={{ animationDelay: VPeer.delay }}
          >
            <Cursor name={VPeer.name} color={VPeer.color} />
          </div>
        ))}

        <YourCursor x={position.x} y={position.y} />

        <span
          className={cn(
            'absolute right-4 bottom-4 inline-flex items-center gap-1 rounded-full border bg-background/80 px-2.5 py-1 text-[11px] text-muted-foreground transition-opacity',
            moved && 'opacity-0',
          )}
        >
          <MousePointer2Icon className="size-3" />
          {t('drag_your_cursor')}
        </span>
      </div>
    </DndContext>
  )
}

function YourCursor({ x, y }: { x: number; y: number }) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: 'you',
  })

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-label={t('your_cursor_drag_to_move')}
      className={cn(
        'absolute top-0 left-0 cursor-grab touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isDragging && 'z-10 cursor-grabbing',
      )}
      style={{
        transform: `translate3d(${x}px, ${y}px, 0) ${CSS.Translate.toString(transform) ?? ''}`,
      }}
      {...listeners}
      {...attributes}
    >
      <Cursor
        name={t('you')}
        color={VYouColor}
        className={cn('transition-transform', isDragging && 'scale-110')}
      />
    </button>
  )
}
