import { cn } from '@/lib/utils'

/**
 * Decorative background shared with the auth carousel: brand glows and a faint grid that fades
 * out. Fills the nearest positioned parent.
 */
export function Backdrop({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 -z-10', className)}>
      <div className="absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-brand/15 blur-[140px]" />
      <div className="absolute top-1/3 -left-40 size-[420px] rounded-full bg-presence-5/10 blur-[120px]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_top,black_10%,transparent_65%)] bg-[size:56px_56px] opacity-60" />
    </div>
  )
}
