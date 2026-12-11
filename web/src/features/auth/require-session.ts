import { redirect } from '@tanstack/react-router'
import { VAuthClient } from '@/lib/auth-client'

/**
 * `beforeLoad` of the pages that need a signed-in person: without a session (or with the API
 * unreachable) it sends them to the login. Returns the session, which the route puts in its
 * context.
 */
export async function FRequireSession() {
  const VSession = await VAuthClient.getSession().catch(() => null)
  if (!VSession?.data) throw redirect({ to: '/auth/login' })
  return { session: VSession.data }
}
