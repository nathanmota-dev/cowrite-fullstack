import { VAuthClient } from '@/lib/auth-client'

/**
 * Asks the API to email a magic link. The link signs in and comes back to the home page; when
 * it fails (expired or used), the API sends the person back to the login with `?error=`.
 */
export function FSendMagicLink(VEmail: string) {
  const VOrigin = window.location.origin
  return VAuthClient.signIn.magicLink({
    email: VEmail,
    callbackURL: `${VOrigin}/`,
    errorCallbackURL: `${VOrigin}/auth/login`,
  })
}
