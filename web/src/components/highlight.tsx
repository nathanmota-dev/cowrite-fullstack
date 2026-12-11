import { type ReactNode, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface IHighlightProps {
  children: ReactNode
  /**
   * Draws the underline when true (a carousel passes whether its slide is showing). Left out,
   * the underline draws the first time the words scroll into view.
   */
  active?: boolean
}

/**
 * Highlighted words of a headline: brand color with a hand-drawn underline.
 */
export function Highlight({ children, active }: IHighlightProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  const controlled = active !== undefined

  useEffect(() => {
    if (controlled || seen || !ref.current) return
    const VObserver = new IntersectionObserver(
      ([VEntry]) => {
        if (VEntry?.isIntersecting) setSeen(true)
      },
      { threshold: 0.6 },
    )
    VObserver.observe(ref.current)
    return () => VObserver.disconnect()
  }, [controlled, seen])

  const draw = controlled ? active : seen

  return (
    <span ref={ref} className="relative inline-block whitespace-nowrap text-brand">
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
          className={cn(draw ? 'animate-underline-draw' : 'opacity-0')}
        />
      </svg>
    </span>
  )
}
