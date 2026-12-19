import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Highlight } from '@/components/highlight'
import { AskDocsDemo } from '@/components/product-demos/ask-docs-demo'
import { LiveCursorsDemo } from '@/components/product-demos/live-cursors-demo'
import { SortableBlocksDemo } from '@/components/product-demos/sortable-blocks-demo'
import { Carousel, type CarouselApi, CarouselContent, CarouselItem } from '@/components/ui/carousel'
import { cn } from '@/lib/utils'

/** Time each slide stays on screen before the next one. */
const VSlideMs = 7000

interface ISlide {
  id: string
  eyebrow: string
  demo: ReactNode
  title: (VActive: boolean) => ReactNode
  description: string
}

/**
 * Login side panel: a carousel of the product's three ideas, each with a demo the person can
 * play with. Advances by itself every `VSlideMs`, and pauses while the pointer or focus is on it.
 */
export function LoginShowcase() {
  const { t } = useTranslation()
  const VSlides: ISlide[] = [
    {
      id: 'live',
      eyebrow: t('real_time'),
      demo: <LiveCursorsDemo />,
      title: (VActive) => (
        <>
          {t('write_together')}
          <br />
          <Highlight active={VActive}>{t('in_real_time')}</Highlight>
        </>
      ),
      description: t('see_live_cursors_selections_and_names'),
    },
    {
      id: 'blocks',
      eyebrow: t('blocks'),
      demo: <SortableBlocksDemo />,
      title: (VActive) => (
        <>
          {t('move_ideas')}
          <br />
          {t('around')} <Highlight active={VActive}>{t('with_a_drag')}</Highlight>
        </>
      ),
      description: t('reorder_entire_sections_and_your_team'),
    },
    {
      id: 'ai',
      eyebrow: t('ai'),
      demo: <AskDocsDemo />,
      title: (VActive) => (
        <>
          {t('ask_your_docs_2')}
          <br />
          {t('get_the')} <Highlight active={VActive}>{t('original_source')}</Highlight>
        </>
      ),
      description: t('ai_answers_from_your_workspace_documents'),
    },
  ]

  const [api, setApi] = useState<CarouselApi>()
  const [selected, setSelected] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // Bumped on every resume so the timer and the progress bar start the slide over together.
  const [cycle, setCycle] = useState(0)
  const paused = hovered || focused

  useEffect(() => {
    if (!api) return
    const onSelect = () => setSelected(api.selectedScrollSnap())
    onSelect()
    api.on('select', onSelect)
    return () => {
      api.off('select', onSelect)
    }
  }, [api])

  // biome-ignore lint/correctness/useExhaustiveDependencies: `selected` and `cycle` restart the timer on purpose.
  useEffect(() => {
    if (!api || paused) return
    const VTimer = window.setTimeout(() => api.scrollNext(), VSlideMs)
    return () => window.clearTimeout(VTimer)
  }, [api, paused, selected, cycle])

  const resume = useCallback(() => setCycle((VCycle) => VCycle + 1), [])

  return (
    <aside
      aria-label={t('get_to_know_cowrite')}
      aria-roledescription={t('carousel')}
      className="relative hidden overflow-hidden bg-muted/50 lg:flex lg:flex-col dark:bg-card/40"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => {
        setHovered(false)
        resume()
      }}
      // Only keyboard focus pauses: a clicked or dragged button keeps focus after the pointer leaves.
      onFocus={(VEvent) => {
        if (VEvent.target.matches(':focus-visible')) setFocused(true)
      }}
      onBlur={(VEvent) => {
        if (VEvent.currentTarget.contains(VEvent.relatedTarget)) return
        setFocused(false)
        resume()
      }}
    >
      <div className="pointer-events-none absolute -top-40 -right-24 size-[520px] rounded-full bg-brand/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-48 -left-32 size-[420px] rounded-full bg-presence-5/15 blur-[120px]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)] bg-[size:56px_56px] opacity-50" />

      <Carousel
        setApi={setApi}
        // The demos use drag and drop, so the carousel itself is not draggable.
        opts={{ loop: true, watchDrag: false, duration: 30 }}
        className="relative flex-1 [&>[data-slot=carousel-content]]:h-full"
      >
        <CarouselContent className="h-full">
          {VSlides.map((VSlide, VIndex) => {
            const VActive = VIndex === selected
            return (
              <CarouselItem
                key={VSlide.id}
                aria-label={t('of', { v1: VIndex + 1, v2: VSlides.length })}
                aria-hidden={!VActive}
                inert={!VActive}
                className="flex h-full flex-col px-12 pt-12 xl:px-16"
              >
                <div className="flex min-h-0 flex-1 items-center justify-center">{VSlide.demo}</div>
                <div
                  key={VActive ? 'on' : 'off'}
                  className={cn(
                    'max-w-lg pb-6',
                    VActive && 'animate-in duration-700 fade-in slide-in-from-bottom-3',
                  )}
                >
                  <p className="mb-4 font-mono text-[11px] tracking-[0.2em] text-muted-foreground uppercase">
                    <span className="text-brand">0{VIndex + 1}</span> / 0{VSlides.length} ·{' '}
                    {VSlide.eyebrow}
                  </p>
                  <h2 className="font-heading text-4xl leading-[1.1] font-semibold tracking-tight text-balance xl:text-[2.75rem]">
                    {VSlide.title(VActive)}
                  </h2>
                  <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">
                    {VSlide.description}
                  </p>
                </div>
              </CarouselItem>
            )
          })}
        </CarouselContent>
      </Carousel>

      <div className="relative flex items-center gap-3 px-12 pb-10 xl:px-16">
        <button
          type="button"
          aria-label={t('previous_slide_2')}
          onClick={() => api?.scrollPrev()}
          className="flex size-8 items-center justify-center rounded-full border bg-background/70 text-muted-foreground backdrop-blur transition-colors hover:text-foreground"
        >
          <ChevronLeftIcon className="size-4" />
        </button>
        <div className="flex items-center gap-1.5">
          {VSlides.map((VSlide, VIndex) => {
            const VActive = VIndex === selected
            return (
              <button
                key={VSlide.id}
                type="button"
                aria-label={t('go_to_slide', { v1: VIndex + 1, v2: VSlide.eyebrow })}
                aria-current={VActive}
                onClick={() => api?.scrollTo(VIndex)}
                className={cn(
                  'relative h-1.5 overflow-hidden rounded-full bg-foreground/15 transition-all duration-500',
                  VActive ? 'w-10' : 'w-1.5 hover:bg-foreground/30',
                )}
              >
                {VActive && (
                  <span
                    key={cycle}
                    className="absolute inset-0 origin-left animate-slide-progress rounded-full bg-brand"
                    style={{
                      animationDuration: `${VSlideMs}ms`,
                      animationPlayState: paused ? 'paused' : 'running',
                    }}
                  />
                )}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          aria-label={t('next_slide_2')}
          onClick={() => api?.scrollNext()}
          className="flex size-8 items-center justify-center rounded-full border bg-background/70 text-muted-foreground backdrop-blur transition-colors hover:text-foreground"
        >
          <ChevronRightIcon className="size-4" />
        </button>
      </div>
    </aside>
  )
}
