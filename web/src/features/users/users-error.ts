import { CApiError } from '@/lib/api-client'

/**
 * Turns a failed request of the admin area into a message for the person.
 */
export function FUserErrorMessage(VError: unknown): string {
  if (!(VError instanceof CApiError)) {
    return 'Não foi possível falar com o servidor. Confira sua conexão e tente de novo.'
  }
  switch (VError.VCode) {
    case 'UserNotFound':
      return 'Esse usuário não existe mais.'
    case 'SessionNotFound':
      return 'Essa sessão já foi encerrada.'
    case 'Conflict':
      return 'Essa ação não é permitida para este usuário.'
    case 'Forbidden':
      return 'Só administradores podem fazer isso.'
    case 'Unauthorized':
      return 'Sua sessão expirou. Entre de novo para continuar.'
    case 'InvalidParameters':
      return 'Confira os dados e tente de novo.'
    default:
      return 'Algo deu errado. Tente de novo em instantes.'
  }
}
