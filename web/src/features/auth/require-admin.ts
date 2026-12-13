import { redirect } from '@tanstack/react-router'
import { FRequireSession } from './require-session'

/**
 * `beforeLoad` of the admin area: without an account it sends the person to the login, and
 * without the admin role to the documents. Only for navigation: the API enforces the role.
 */
export async function FRequireAdmin() {
  const VContext = await FRequireSession()
  if (VContext.session.user.role !== 'admin') throw redirect({ to: '/home' })
  return VContext
}
