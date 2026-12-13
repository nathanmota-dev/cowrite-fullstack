import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { UsersPage } from '@/features/users/users-page'

const VUsersSearchSchema = z.object({
  // In the URL so that refresh and back keep the list as it was. Never invalid: a bad value is
  // dropped. The router parses a search such as `123` as a number.
  search: z.coerce.string().max(254).optional().catch(undefined),
  type: z.enum(['account', 'guest']).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
})

export const Route = createFileRoute('/admin/users/')({
  validateSearch: VUsersSearchSchema,
  component: UsersRoute,
})

function UsersRoute() {
  const { search = '', type = 'account', page = 1 } = Route.useSearch()
  const { session } = Route.useRouteContext()
  const navigate = Route.useNavigate()
  return (
    <UsersPage
      currentUserId={session.user.id}
      filters={{ search, type, page }}
      onFiltersChange={(VFilters) =>
        navigate({
          search: {
            search: VFilters.search || undefined,
            type: VFilters.type === 'account' ? undefined : VFilters.type,
            page: VFilters.page === 1 ? undefined : VFilters.page,
          },
          replace: true,
        })
      }
    />
  )
}
