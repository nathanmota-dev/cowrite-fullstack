import { describe, expect, it } from 'vitest'
import { FInitials, FPresenceName } from './presence-name'

describe('FPresenceName', () => {
  it('names the person, the others and who has no name', () => {
    expect(FPresenceName({ userId: 'me', name: 'Ana' }, 'me')).toBe('Você')
    expect(FPresenceName({ userId: 'other', name: 'Bia' }, 'me')).toBe('Bia')
    expect(FPresenceName({ userId: 'other', name: '  ' }, 'me')).toBe('Sem nome')
  })
})

describe('FInitials', () => {
  it.each([
    ['Coelho Anônimo', 'CA'],
    ['Maria da Silva Souza', 'MS'],
    ['érica', 'É'],
    ['🦊 raposa', '🦊R'],
    ['', ''],
    ['   ', ''],
  ])('turns "%s" into "%s"', (VName, VInitials) => {
    expect(FInitials(VName)).toBe(VInitials)
  })
})
