import VLogoMark from '@/assets/logo-mark.png'
import { cn } from '@/lib/utils'

/**
 * Cowrite mark and wordmark.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <img src={VLogoMark} alt="" width={28} height={28} className="size-7" />
      Cowrite
    </span>
  )
}
