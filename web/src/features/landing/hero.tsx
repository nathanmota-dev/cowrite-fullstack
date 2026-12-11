import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, HistoryIcon, WifiOffIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Highlight } from '@/components/highlight'
import { LiveCursorsDemo } from '@/components/product-demos/live-cursors-demo'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Backdrop } from './backdrop'

/**
 * First view of the landing page: what Cowrite is, the calls to action, and the live editing
 * demo.
 */
export function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <Backdrop />
      <div className="mx-auto flex max-w-6xl flex-col items-center px-6 pt-36 pb-24 text-center sm:pt-44">
        <h1 className="max-w-4xl font-heading text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl">
          Documentos que o time escreve <Highlight>junto</Highlight>
        </h1>
        <p className="mt-7 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Edite o mesmo documento ao mesmo tempo, veja quem está digitando e pergunte qualquer coisa
          à IA, que responde citando o trecho de onde tirou.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button size="lg" asChild className="h-11 px-5 text-[15px]">
            <Link to="/auth/register">
              Começar agora
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild className="h-11 px-5 text-[15px]">
            <Link to="/auth/login">Já tenho conta</Link>
          </Button>
        </div>

        <div className="relative mt-20 flex w-full justify-center">
          <div className="w-full max-w-[480px] rounded-3xl border bg-background/50 p-2.5 text-left shadow-2xl shadow-brand/10 backdrop-blur">
            <LiveCursorsDemo />
          </div>
          <FloatingBadge className="top-6 left-[4%] xl:left-[12%]" delay="0s">
            <span className="flex size-6 items-center justify-center rounded-full bg-presence-1 text-[10px] font-semibold text-white">
              A
            </span>
            Ana entrou no documento
          </FloatingBadge>
          <FloatingBadge className="top-1/3 right-[2%] xl:right-[10%]" delay="-2s">
            <HistoryIcon className="size-4 text-brand" />
            Versão salva há 2 min
          </FloatingBadge>
          <FloatingBadge className="bottom-4 left-[8%] xl:left-[16%]" delay="-4s">
            <WifiOffIcon className="size-4 text-presence-2" />3 edições sincronizadas
          </FloatingBadge>
        </div>
      </div>
    </section>
  )
}

function FloatingBadge({
  children,
  className,
  delay,
}: {
  children: ReactNode
  className: string
  delay: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'absolute hidden animate-cursor-drift items-center gap-2 rounded-xl border bg-card/90 px-3 py-2 text-xs font-medium shadow-lg backdrop-blur [animation-duration:9s] motion-reduce:animate-none lg:flex',
        className,
      )}
      style={{ animationDelay: delay }}
    >
      {children}
    </div>
  )
}
