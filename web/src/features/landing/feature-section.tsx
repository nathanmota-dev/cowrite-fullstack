import type { ComponentType, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface IFeature {
  icon: ComponentType<{ className?: string }>
  text: string
}

interface IFeatureSectionProps {
  id: string
  index: number
  eyebrow: string
  title: ReactNode
  description: string
  features: IFeature[]
  demo: ReactNode
  /** Puts the demo on the left. */
  reverse?: boolean
}

/**
 * A landing section: text and feature list on one side, an interactive demo on the other.
 */
export function FeatureSection({
  id,
  index,
  eyebrow,
  title,
  description,
  features,
  demo,
  reverse = false,
}: IFeatureSectionProps) {
  return (
    <section id={id} className="scroll-mt-20 border-t">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 py-24 lg:grid-cols-2 lg:gap-20">
        <div className={cn(reverse && 'lg:order-2')}>
          <p className="mb-5 font-mono text-[11px] tracking-[0.2em] text-muted-foreground uppercase">
            <span className="text-brand">0{index}</span> · {eyebrow}
          </p>
          <h2 className="font-heading text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
            {title}
          </h2>
          <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
            {description}
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {features.map((VFeature) => (
              <li key={VFeature.text} className="flex gap-3 text-sm">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-brand shadow-sm">
                  <VFeature.icon className="size-4" />
                </span>
                <span className="pt-1.5 leading-snug">{VFeature.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div
          className={cn(
            'relative isolate flex min-h-[540px] items-center justify-center overflow-hidden rounded-3xl border bg-muted/40 p-6 sm:p-10 dark:bg-card/40',
            reverse && 'lg:order-1',
          )}
        >
          <div
            aria-hidden="true"
            className="absolute -top-24 -right-24 -z-10 size-80 rounded-full bg-brand/20 blur-[100px]"
          />
          {demo}
        </div>
      </div>
    </section>
  )
}
