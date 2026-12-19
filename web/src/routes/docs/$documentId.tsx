import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Link2OffIcon } from 'lucide-react'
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
  const router = useRouter()
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl items-center px-6">
      <Empty className="flex-none border py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Link2OffIcon />
          </EmptyMedia>
          <EmptyTitle>Não foi possível abrir o link</EmptyTitle>
          <EmptyDescription>
            Confira sua conexão e se o navegador aceita cookies, e tente de novo.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => router.invalidate()}>
            Tentar de novo
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
