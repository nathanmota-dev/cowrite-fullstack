import { FTranslate as t } from '@/i18n'
/**
 * Turns a Better Auth sign-in error into a message for the person. `status` comes from the
 * API: 401 wrong credentials, 403 email not verified (the API sends the link again), 429 rate
 * limit.
 */
export function FSignInErrorMessage(VStatus: number | undefined): string {
  switch (VStatus) {
    case 401:
      return t('incorrect_email_or_password')
    case 403:
      return t('your_email_is_unverified_we_sent')
    case 429:
      return t('too_many_attempts_wait_a_moment')
    default:
      return t('could_not_sign_in_try_again')
  }
}

/**
 * Turns a Better Auth sign-up error into a message. The API answers the same for an email that
 * already has an account, so that case never shows up here.
 */
export function FSignUpErrorMessage(VStatus: number | undefined): string {
  switch (VStatus) {
    case 400:
    case 422:
      return t('check_your_details_your_password_must')
    case 429:
      return t('too_many_attempts_wait_a_moment')
    default:
      return t('could_not_create_your_account_try')
  }
}

/**
 * Message for the `?error=` the API adds when a magic link fails and sends the person back here.
 */
export function FMagicLinkErrorMessage(VCode: string): string {
  switch (VCode) {
    case 'EXPIRED_TOKEN':
      return t('this_link_has_expired_request_a')
    case 'INVALID_TOKEN':
      return t('this_link_is_invalid_or_has')
    default:
      return t('could_not_sign_in_with_that')
  }
}
