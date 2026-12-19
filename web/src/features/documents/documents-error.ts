import { FTranslate as t } from '@/i18n'
import { CApiError } from '@/lib/api-client'

/**
 * Whether the API answered that the person cannot open the document, as opposed to a failure
 * that may pass, such as no network.
 */
export function FIsAccessError(VError: unknown): boolean {
  return (
    VError instanceof CApiError &&
    ['DocumentNotFound', 'Unauthorized', 'Forbidden'].includes(VError.VCode)
  )
}

/**
 * Turns a failed documents request into a message for the person.
 */
export function FDocumentErrorMessage(VError: unknown): string {
  if (!(VError instanceof CApiError)) {
    return t('could_not_reach_the_server_check')
  }
  switch (VError.VCode) {
    case 'DocumentNotFound':
      return t('this_document_does_not_exist_or')
    case 'UserNotFound':
      return t('no_account_uses_this_email_create')
    case 'Conflict':
      return t('this_email_belongs_to_the_document')
    case 'ShareLinkNotFound':
      return t('this_link_no_longer_exists')
    case 'AccountRequired':
      return t('you_need_an_account_to_do')
    case 'Forbidden':
      return t('you_do_not_have_permission_to')
    case 'Unauthorized':
      return t('your_session_expired_sign_in_again')
    case 'InvalidParameters':
      return t('check_your_details_and_try_again')
    default:
      return t('something_went_wrong_try_again_in')
  }
}

/**
 * Same, for changing or removing a member: there `UserNotFound` means the person already left.
 */
export function FMemberErrorMessage(VError: unknown): string {
  if (VError instanceof CApiError && VError.VCode === 'UserNotFound') {
    return t('this_person_is_no_longer_a')
  }
  return FDocumentErrorMessage(VError)
}
