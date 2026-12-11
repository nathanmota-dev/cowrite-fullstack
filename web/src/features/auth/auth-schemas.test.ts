import { VSignInRequestSchema, VSignUpRequestSchema } from '@cowrite/contracts'
import { describe, expect, it } from 'vitest'

describe('sign-up schema', () => {
  const VValid = { name: 'Ana', email: 'ana@example.com', password: 'correct-horse' }

  it('accepts a name, an email and a password of 8 to 128 characters', () => {
    expect(VSignUpRequestSchema.safeParse(VValid).success).toBe(true)
    expect(VSignUpRequestSchema.safeParse({ ...VValid, password: 'a'.repeat(128) }).success).toBe(
      true,
    )
  })

  it('accepts an empty name and trims it', () => {
    expect(VSignUpRequestSchema.parse({ ...VValid, name: '' }).name).toBe('')
    expect(VSignUpRequestSchema.parse({ ...VValid, name: '  Ana  ' }).name).toBe('Ana')
    expect(VSignUpRequestSchema.parse({ ...VValid, name: '   ' }).name).toBe('')
  })

  it('refuses an invalid email and a password outside the API limits', () => {
    expect(VSignUpRequestSchema.safeParse({ ...VValid, email: 'ana' }).success).toBe(false)
    expect(VSignUpRequestSchema.safeParse({ ...VValid, password: 'short' }).success).toBe(false)
    expect(VSignUpRequestSchema.safeParse({ ...VValid, password: 'a'.repeat(129) }).success).toBe(
      false,
    )
  })
})

describe('sign-in schema', () => {
  it('needs an email and any password', () => {
    expect(
      VSignInRequestSchema.safeParse({ email: 'ana@example.com', password: 'x' }).success,
    ).toBe(true)
    expect(VSignInRequestSchema.safeParse({ email: 'ana@example.com', password: '' }).success).toBe(
      false,
    )
  })
})
