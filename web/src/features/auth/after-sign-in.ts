/** Where a person lands after signing in, by password, magic link or email confirmation. */
export const VAfterSignInPath = '/home'

/**
 * Absolute URL of `VAfterSignInPath`, for the links the API emails: the API redirects there
 * after it signs the person in.
 */
export function FAfterSignInUrl(): string {
  return `${window.location.origin}${VAfterSignInPath}`
}
