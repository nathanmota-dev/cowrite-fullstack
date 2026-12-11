import { VAuthClient } from '@/lib/auth-client'
import { FAfterSignInUrl } from './after-sign-in'

/**
 * Asks the API to email a magic link. The link signs in and lands on `VAfterSignInPath`; when
 * it fails (expired or used), the API sends the person back to the login with `?error=`.
 */
export function FSendMagicLink(VEmail: string) {
  const VOrigin = window.location.origin
  return VAuthClient.signIn.magicLink({
    email: VEmail,
    callbackURL: FAfterSignInUrl(),
    errorCallbackURL: `${VOrigin}/auth/login`,
  })
}
