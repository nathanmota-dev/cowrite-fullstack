import { redirect } from '@tanstack/react-router'
import { VAuthClient } from '@/lib/auth-client'
import { VAfterSignInPath } from './after-sign-in'

/**
 * `beforeLoad` of the auth pages: someone already signed in goes to the app. A guest
 * stays, to sign in or create an account. If the API is unreachable, the page still shows.
 */
export async function FRedirectIfSignedIn(): Promise<void> {
  const VSession = await VAuthClient.getSession().catch(() => null)
  if (VSession?.data && !VSession.data.user.isAnonymous) throw redirect({ to: VAfterSignInPath })
}
