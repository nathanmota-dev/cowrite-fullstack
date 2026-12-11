import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface IHighlightProps {
  children: ReactNode
  /** Draws the underline when the slide becomes visible. */
  active: boolean
}

/**
 * Highlighted words of a headline: brand color with a hand-drawn underline.
 */
export function Highlight({ children, active }: IHighlightProps) {
  return (
    <span className="relative inline-block whitespace-nowrap text-brand">
      {children}
      <svg
        viewBox="0 0 200 14"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2.5 left-0 h-3.5 w-full overflow-visible"
      >
        <path
          d="M3 9.5C42 4.5 96 3 197 6.5"
          pathLength="1"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="1"
          className={cn(active ? 'animate-underline-draw' : 'opacity-0')}
        />
      </svg>
    </span>
  )
}
