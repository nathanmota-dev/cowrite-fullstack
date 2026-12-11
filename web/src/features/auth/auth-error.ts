/**
 * Turns a Better Auth sign-in error into a message for the person. `status` comes from the
 * API: 401 wrong credentials, 403 email not verified (the API sends the link again), 429 rate
 * limit.
 */
export function FSignInErrorMessage(VStatus: number | undefined): string {
  switch (VStatus) {
    case 401:
      return 'Email ou senha incorretos.'
    case 403:
      return 'Seu email ainda não foi confirmado. Enviamos um novo link de confirmação.'
    case 429:
      return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'
    default:
      return 'Não foi possível entrar agora. Tente de novo em instantes.'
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
      return 'Confira os dados: a senha precisa ter de 8 a 128 caracteres.'
    case 429:
      return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'
    default:
      return 'Não foi possível criar a conta agora. Tente de novo em instantes.'
  }
}

/**
 * Message for the `?error=` the API adds when a magic link fails and sends the person back here.
 */
export function FMagicLinkErrorMessage(VCode: string): string {
  switch (VCode) {
    case 'EXPIRED_TOKEN':
      return 'Esse link expirou. Peça um novo abaixo.'
    case 'INVALID_TOKEN':
      return 'Esse link é inválido ou já foi usado. Peça um novo abaixo.'
    default:
      return 'Não foi possível entrar com o link. Peça um novo abaixo.'
  }
}
