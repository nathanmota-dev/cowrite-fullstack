import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Link2OffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { FRequireDocumentSession } from '@/features/auth/require-document-session'
import { DocumentPage } from '@/features/documents/document-page'

const VDocumentSearchSchema = z.object({
  // Token of a share link.
  link: z.string().min(1).optional().catch(undefined),
})

export const Route = createFileRoute('/docs/$documentId')({
  validateSearch: VDocumentSearchSchema,
  beforeLoad: ({ search }) => FRequireDocumentSession(search.link),
  component: DocumentRoute,
  errorComponent: DocumentRouteError,
})

function DocumentRoute() {
  const { documentId } = Route.useParams()
  const { link } = Route.useSearch()
  const { session } = Route.useRouteContext()
  // Remount when the id changes, so the title form never shows another document's title.
  return (
    <DocumentPage
      key={JSON.stringify([documentId, link, session.user.id])}
      documentId={documentId}
      userId={session.user.id}
      linkToken={link}
      guest={session.user.isAnonymous ? session.user : undefined}
    />
  )
}

function DocumentRouteError() {
  const { t } = useTranslation()
  const router = useRouter()
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl items-center px-6">
      <Empty className="flex-none border py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Link2OffIcon />
          </EmptyMedia>
          <EmptyTitle>{t('could_not_open_the_link')}</EmptyTitle>
          <EmptyDescription>{t('check_your_connection_and_make_sure')}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => router.invalidate()}>
            {t('try_again')}
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
