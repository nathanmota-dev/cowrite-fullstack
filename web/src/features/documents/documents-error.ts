import { CApiError } from '@/lib/api-client'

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
