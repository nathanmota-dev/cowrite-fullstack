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
import { useTranslation } from 'react-i18next'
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

// The navbar and footer belong to this page only: app pages will get their own layouts.
function LandingPage() {
  const { t } = useTranslation()
  const VCollaborationFeatures: IFeature[] = [
    { icon: UsersIcon, text: t('live_cursors_selections_and_names_for') },
    { icon: LinkIcon, text: t('share_by_invitation_or_link_as') },
    { icon: WifiOffIcon, text: t('edits_sync_when_your_internet_connection') },
    { icon: HistoryIcon, text: t('browse_and_restore_versions') },
  ]

  const VAiFeatures: IFeature[] = [
    { icon: SparklesIcon, text: t('answers_based_on_your_workspace_documents') },
    { icon: QuoteIcon, text: t('each_answer_cites_its_source_block') },
    { icon: ShieldCheckIcon, text: t('uses_only_the_documents_you_can') },
    { icon: ZapIcon, text: t('reindexes_the_document_when_you_stop') },
  ]

  return (
    <div className="flex min-h-svh flex-col">
      <LandingNavbar />
      <main className="flex-1">
        <Hero />
        <FeatureSection
          id="colaboracao"
          index={1}
          eyebrow={t('collaboration')}
          title={
            <>
              {t('everyone_in_the_same_doc')} <Highlight>{t('in_sync')}</Highlight>
            </>
          }
          description={t('see_each_others_edits_as_they')}
          features={VCollaborationFeatures}
          demo={<SortableBlocksDemo />}
        />
        <FeatureSection
          id="ia"
          index={2}
          eyebrow={t('ai')}
          title={
            <>
              {t('ai_that_reads')} <Highlight>{t('everything')}</Highlight> {t('your_team_writes')}
            </>
          }
          description={t('ask_about_workspace_documents_and_get')}
          features={VAiFeatures}
          demo={<AskDocsDemo />}
          reverse
        />
      </main>
      <LandingFooter />
    </div>
  )
}
