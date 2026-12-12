import { createFileRoute } from '@tanstack/react-router'
import { FRequireSession } from '@/features/auth/require-session'
import { DocumentsPage } from '@/features/documents/documents-page'

export const Route = createFileRoute('/home')({
  beforeLoad: FRequireSession,
  component: DocumentsPage,
})
