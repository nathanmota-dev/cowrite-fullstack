import { createFileRoute } from '@tanstack/react-router'
import { UserPage } from '@/features/users/user-page'

export const Route = createFileRoute('/admin/users/$userId')({
  component: UserRoute,
})

function UserRoute() {
  const { userId } = Route.useParams()
  const { session } = Route.useRouteContext()
  // Remount when the id changes, so the form never shows another person's name.
  return <UserPage key={userId} userId={userId} currentUserId={session.user.id} />
}
