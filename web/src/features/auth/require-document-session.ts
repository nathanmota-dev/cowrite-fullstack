import { VAuthClient } from '@/lib/auth-client'
import { FRequireSession } from './require-session'

/**
 * `beforeLoad` of a document page. Without a share link it needs an account. With one, it keeps
 * the current session (account or guest) or signs the visitor in as a guest. Throws when the
 * API fails, so the route shows its error with a retry instead of losing the link in the login.
 */
export async function FRequireDocumentSession(VLinkToken: string | undefined) {
  if (!VLinkToken) return FRequireSession()

  const VCurrent = await FGetSession()
  if (VCurrent) return { session: VCurrent }

  const { error: VError } = await VAuthClient.signIn.anonymous()
  if (VError) throw new Error('Could not sign in as a guest')
  const VGuest = await FGetSession()
  if (!VGuest) throw new Error('The guest session was not kept')
  return { session: VGuest }
}

async function FGetSession() {
  const { data: VData, error: VError } = await VAuthClient.getSession()
  if (VError) throw new Error('Could not read the session')
  return VData
}
