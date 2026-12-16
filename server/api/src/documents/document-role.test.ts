import { describe, expect, it } from 'vitest'
import { FHighestRole } from './document-role'

describe('FHighestRole', () => {
  it('returns null when no role was granted', () => {
    expect(FHighestRole([])).toBeNull()
  })

  it('returns the only role granted', () => {
    expect(FHighestRole(['viewer'])).toBe('viewer')
  })

  it('picks the highest role, whatever the order', () => {
    expect(FHighestRole(['viewer', 'editor', 'commenter'])).toBe('editor')
    expect(FHighestRole(['commenter', 'owner', 'editor'])).toBe('owner')
  })
})
