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
    return 'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.'
  }
  switch (VError.VCode) {
    case 'DocumentNotFound':
      return 'Esse documento não existe ou você não tem acesso a ele.'
    case 'UserNotFound':
      return 'Nenhuma conta usa esse email. Crie um link para compartilhar com essa pessoa.'
    case 'Conflict':
      return 'Esse email é do dono do documento, que já tem acesso.'
    case 'ShareLinkNotFound':
      return 'Esse link não existe mais.'
    case 'AccountRequired':
      return 'Você precisa de uma conta para fazer isso.'
    case 'Forbidden':
      return 'Você não tem permissão para fazer isso neste documento.'
    case 'Unauthorized':
      return 'Sua sessão expirou. Entre de novo para continuar.'
    case 'InvalidParameters':
      return 'Confira os dados e tente de novo.'
    default:
      return 'Algo deu errado. Tente de novo em instantes.'
  }
}

/**
 * Same, for changing or removing a member: there `UserNotFound` means the person already left.
 */
export function FMemberErrorMessage(VError: unknown): string {
  if (VError instanceof CApiError && VError.VCode === 'UserNotFound') {
    return 'Essa pessoa já não é membro do documento.'
  }
  return FDocumentErrorMessage(VError)
}
