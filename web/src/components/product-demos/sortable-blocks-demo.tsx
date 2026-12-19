import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CheckSquareIcon, GripVerticalIcon, HeadingIcon, ImageIcon, TextIcon } from 'lucide-react'
import { type ComponentType, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface IBlock {
  id: string
  label: string
  icon: ComponentType<{ className?: string }>
  editor?: { name: string; color: string }
}

const VInitialBlocks: IBlock[] = [
  { id: 'title', label: 'version_20_launch', icon: HeadingIcon },
  {
    id: 'summary',
    label: 'summary_for_the_sales_team',
    icon: TextIcon,
    editor: { name: 'Ana', color: 'var(--presence-1)' },
  },
  { id: 'tasks', label: 'launch_day_checklist', icon: CheckSquareIcon },
  {
    id: 'cover',
    label: 'announcement_cover',
    icon: ImageIcon,
    editor: { name: 'Rafa', color: 'var(--presence-4)' },
  },
]

/**
 * The blocks of a document, reordered by dragging their handle (or with the keyboard: space,
 * then the arrows).
 */
export function SortableBlocksDemo() {
  const { t } = useTranslation()
  const [blocks, setBlocks] = useState(VInitialBlocks)
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    setBlocks((VCurrent) => {
      const VFrom = VCurrent.findIndex((VBlock) => VBlock.id === active.id)
      const VTo = VCurrent.findIndex((VBlock) => VBlock.id === over.id)
      return arrayMove(VCurrent, VFrom, VTo)
    })
  }

  return (
    <div className="w-full max-w-[440px] rounded-2xl border bg-card/90 p-4 shadow-2xl shadow-black/5 backdrop-blur dark:shadow-black/40">
      <div className="mb-3 flex items-center justify-between px-2">
        <span className="text-xs font-medium text-muted-foreground">{t('launch_plan')}</span>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="size-1.5 animate-pulse rounded-full bg-presence-3" />
          {t('synced')}
        </span>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={blocks} strategy={verticalListSortingStrategy}>
          <ul className="relative space-y-2">
            {blocks.map((VBlock) => (
              <SortableBlock key={VBlock.id} block={VBlock} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <p className="mt-3 px-2 text-[11px] text-muted-foreground">
        {t('grab_the_handle')} <GripVerticalIcon className="inline size-3" />{' '}
        {t('and_drag_to_reorder')}
      </p>
    </div>
  )
}

function SortableBlock({ block }: { block: IBlock }) {
  const { t } = useTranslation()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id })
  const Icon = block.icon

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'relative flex items-center gap-3 rounded-xl border bg-background px-2 py-3 transition-shadow',
        isDragging && 'z-10 border-brand/50 shadow-lg ring-4 ring-brand/10',
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={t('move_block', { v1: t(block.label) })}
        className="flex size-6 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
        <Icon className="size-3.5" />
      </span>
      <span
        className={cn('truncate text-sm', block.id === 'title' && 'font-heading font-semibold')}
      >
        {t(block.label)}
      </span>
      {block.editor && (
        <span
          className="absolute -top-2 right-3 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm"
          style={{ backgroundColor: block.editor.color }}
        >
          {block.editor.name}
        </span>
      )}
    </li>
  )
}
