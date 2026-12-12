import { createFileRoute } from '@tanstack/react-router'
import { FRequireSession } from '@/features/auth/require-session'
import { DocumentPage } from '@/features/documents/document-page'

export const Route = createFileRoute('/docs/$documentId')({
  beforeLoad: FRequireSession,
  component: DocumentRoute,
})

function DocumentRoute() {
  const { documentId } = Route.useParams()
  // Remount when the id changes, so the title form never shows another document's title.
  return <DocumentPage key={documentId} documentId={documentId} />
}
