import { VAuthClient } from '@/lib/auth-client'
import { FAfterSignInUrl } from './after-sign-in'

/** Where the confirmation link lands: the API confirms, signs in, and sends the person there. */
export function FVerificationCallbackUrl(): string {
  return FAfterSignInUrl()
}

/**
 * Asks the API to send the confirmation email again.
 */
export function FSendVerificationEmail(VEmail: string) {
  return VAuthClient.sendVerificationEmail({
    email: VEmail,
    callbackURL: FVerificationCallbackUrl(),
  })
}
