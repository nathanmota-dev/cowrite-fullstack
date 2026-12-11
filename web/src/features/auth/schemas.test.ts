import { describe, expect, it } from 'vitest'
import { VRegisterSchema } from './schemas'

describe('register schema', () => {
  const VValid = { name: 'Ana', email: 'ana@example.com', password: 'correct-horse' }

  it('accepts a name, an email and a password of 8 to 128 characters', () => {
    expect(VRegisterSchema.safeParse(VValid).success).toBe(true)
    expect(VRegisterSchema.safeParse({ ...VValid, password: 'a'.repeat(128) }).success).toBe(true)
  })

  it('trims the name and refuses a blank one', () => {
    expect(VRegisterSchema.parse({ ...VValid, name: '  Ana  ' }).name).toBe('Ana')
    expect(VRegisterSchema.safeParse({ ...VValid, name: '   ' }).success).toBe(false)
  })

  it('refuses an invalid email and a password outside the API limits', () => {
    expect(VRegisterSchema.safeParse({ ...VValid, email: 'ana' }).success).toBe(false)
    expect(VRegisterSchema.safeParse({ ...VValid, password: 'short' }).success).toBe(false)
    expect(VRegisterSchema.safeParse({ ...VValid, password: 'a'.repeat(129) }).success).toBe(false)
  })
})
