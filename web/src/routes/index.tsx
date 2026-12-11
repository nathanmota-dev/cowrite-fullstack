import { createFileRoute } from '@tanstack/react-router'
import {
  HistoryIcon,
  LinkIcon,
  QuoteIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
  WifiOffIcon,
  ZapIcon,
} from 'lucide-react'
import { Highlight } from '@/components/highlight'
import { AskDocsDemo } from '@/components/product-demos/ask-docs-demo'
import { SortableBlocksDemo } from '@/components/product-demos/sortable-blocks-demo'
import { FeatureSection, type IFeature } from '@/features/landing/feature-section'
import { Hero } from '@/features/landing/hero'
import { LandingFooter } from '@/features/landing/landing-footer'
import { LandingNavbar } from '@/features/landing/landing-navbar'

export const Route = createFileRoute('/')({
  component: LandingPage,
})

const VCollaborationFeatures: IFeature[] = [
  { icon: UsersIcon, text: 'Cursores, seleções e nomes de quem está editando' },
  { icon: LinkIcon, text: 'Convite ou link, com papel de leitor, comentarista ou editor' },
  { icon: WifiOffIcon, text: 'Caiu a internet? As edições esperam e sincronizam depois' },
  { icon: HistoryIcon, text: 'Histórico de versões para listar e restaurar' },
]

const VAiFeatures: IFeature[] = [
  { icon: SparklesIcon, text: 'Respostas a partir dos documentos do workspace' },
  { icon: QuoteIcon, text: 'Cada resposta cita o bloco de onde veio, com link até o trecho' },
  { icon: ShieldCheckIcon, text: 'Só usa os documentos que você tem acesso para ler' },
  { icon: ZapIcon, text: 'Reindexa o documento logo depois que você para de digitar' },
]

// The navbar and footer belong to this page only: app pages will get their own layouts.
function LandingPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <LandingNavbar />
      <main className="flex-1">
        <Hero />
        <FeatureSection
          id="colaboracao"
          index={1}
          eyebrow="Colaboração"
          title={
            <>
              Todo mundo no mesmo doc, <Highlight>sem conflito</Highlight>
            </>
          }
          description="Cada pessoa vê as edições das outras na hora. Reorganize blocos, compartilhe com o papel certo e volte a qualquer versão, sem mandar arquivo por email."
          features={VCollaborationFeatures}
          demo={<SortableBlocksDemo />}
        />
        <FeatureSection
          id="ia"
          index={2}
          eyebrow="IA"
          title={
            <>
              Uma IA que leu <Highlight>tudo</Highlight> que o time escreveu
            </>
          }
          description="Pergunte sobre os documentos do workspace e receba a resposta com a fonte, para conferir em um clique."
          features={VAiFeatures}
          demo={<AskDocsDemo />}
          reverse
        />
      </main>
      <LandingFooter />
    </div>
  )
}
