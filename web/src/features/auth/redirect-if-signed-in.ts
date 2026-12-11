import { redirect } from '@tanstack/react-router'
import { VAuthClient } from '@/lib/auth-client'

/**
 * `beforeLoad` of the auth pages: someone already signed in goes home. If the API is
 * unreachable, the page still shows.
 */
export async function FRedirectIfSignedIn(): Promise<void> {
  const VSession = await VAuthClient.getSession().catch(() => null)
  if (VSession?.data) throw redirect({ to: '/' })
}
