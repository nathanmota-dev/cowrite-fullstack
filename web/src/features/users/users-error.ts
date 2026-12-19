import { FTranslate as t } from '@/i18n'
import { CApiError } from '@/lib/api-client'

/**
 * Turns a failed request of the admin area into a message for the person.
 */
export function FUserErrorMessage(VError: unknown): string {
  if (!(VError instanceof CApiError)) {
    return t('could_not_reach_the_server_check')
  }
  switch (VError.VCode) {
    case 'UserNotFound':
      return t('this_user_no_longer_exists')
    case 'SessionNotFound':
      return t('this_session_has_already_ended')
    case 'Conflict':
      return t('this_action_is_not_allowed_for')
    case 'Forbidden':
      return t('only_administrators_can_do_this')
    case 'Unauthorized':
      return t('your_session_expired_sign_in_again')
    case 'InvalidParameters':
      return t('check_your_details_and_try_again')
    default:
      return t('something_went_wrong_try_again_in')
  }
}
