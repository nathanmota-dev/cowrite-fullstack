import { describe, expect, it } from 'vitest'
import { FMagicLinkErrorMessage, FSignInErrorMessage, FSignUpErrorMessage } from './auth-error'

describe('auth error messages', () => {
  it('explains each sign-in status the API answers', () => {
    expect(FSignInErrorMessage(401)).toMatch(/incorretos/)
    expect(FSignInErrorMessage(403)).toMatch(/confirmado/)
    expect(FSignInErrorMessage(429)).toMatch(/tentativas/)
    expect(FSignInErrorMessage(500)).toMatch(/Tente de novo/)
    expect(FSignInErrorMessage(undefined)).toMatch(/Tente de novo/)
  })

  it('explains the magic link errors', () => {
    expect(FMagicLinkErrorMessage('EXPIRED_TOKEN')).toMatch(/expirou/)
    expect(FMagicLinkErrorMessage('INVALID_TOKEN')).toMatch(/já foi usado/)
    expect(FMagicLinkErrorMessage('ANYTHING')).toMatch(/Não foi possível/)
  })

  it('explains the sign-up errors', () => {
    expect(FSignUpErrorMessage(400)).toMatch(/8 a 128/)
    expect(FSignUpErrorMessage(429)).toMatch(/tentativas/)
    expect(FSignUpErrorMessage(500)).toMatch(/criar a conta/)
  })
})
