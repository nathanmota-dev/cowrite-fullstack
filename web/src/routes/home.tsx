import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { FRequireSession } from '@/features/auth/require-session'
import { DocumentsPage } from '@/features/documents/documents-page'

const VHomeSearchSchema = z.object({
  // Open tab. In the URL so that refresh and back keep it.
  scope: z.enum(['owned', 'shared']).optional().catch(undefined),
})

export const Route = createFileRoute('/home')({
  validateSearch: VHomeSearchSchema,
  loader: { handler: FRequireSession, staleReloadMode: 'blocking' },
  // A change to the selected tab stays on the same authenticated page.
  shouldReload: ({ cause }) => cause === 'enter',
  component: HomeRoute,
})

function HomeRoute() {
  const { scope = 'owned' } = Route.useSearch()
  const { session } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  return (
    <DocumentsPage
      userId={session.user.id}
      isAdmin={session.user.role === 'admin'}
      scope={scope}
      onScopeChange={(VScope) =>
        navigate({ search: VScope === 'owned' ? {} : { scope: VScope }, replace: true })
      }
    />
  )
}
