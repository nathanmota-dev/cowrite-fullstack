import { VAuthClient } from '@/lib/auth-client'

/** Where the confirmation link lands: the API confirms, signs in, and sends the person home. */
export function FVerificationCallbackUrl(): string {
  return `${window.location.origin}/`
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
