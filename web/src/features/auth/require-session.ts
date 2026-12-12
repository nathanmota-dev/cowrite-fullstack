import { redirect } from '@tanstack/react-router'
import { VAuthClient } from '@/lib/auth-client'

/**
 * `beforeLoad` of the pages that need an account: without a session (or with the API
 * unreachable), or as a guest, it sends the person to the login. Returns the session, which the
 * route puts in its context.
 */
export async function FRequireSession() {
  const VSession = await VAuthClient.getSession().catch(() => null)
  if (!VSession?.data || VSession.data.user.isAnonymous) throw redirect({ to: '/auth/login' })
  return { session: VSession.data }
}
