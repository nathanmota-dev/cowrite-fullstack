import { cn } from '@/lib/utils'

interface ICursorProps {
  name: string
  color: string
  className?: string
}

/**
 * A collaborator's pointer with their name tag, as drawn over the editor.
 */
export function Cursor({ name, color, className }: ICursorProps) {
  return (
    <span className={cn('pointer-events-none inline-flex items-start', className)}>
      <svg viewBox="0 0 16 16" className="size-4 drop-shadow-sm" aria-hidden="true">
        <path
          d="M2 1.5 14 7l-5.2 1.6L6.5 14 2 1.5Z"
          fill={color}
          stroke="white"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="mt-3 -ml-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white shadow-sm"
        style={{ backgroundColor: color }}
      >
        {name}
      </span>
    </span>
  )
}
