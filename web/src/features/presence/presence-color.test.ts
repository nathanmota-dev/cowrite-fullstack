import { describe, expect, it } from 'vitest'
import { FPresenceColor, VPresenceColors } from './presence-color'

describe('FPresenceColor', () => {
  it('is stable for the same user', () => {
    const VUserId = '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b'
    expect(FPresenceColor(VUserId)).toBe(FPresenceColor(VUserId))
  })

  it('spreads users over every color', () => {
    const VSeen = new Set(
      Array.from({ length: 300 }, () => FPresenceColor(globalThis.crypto.randomUUID())),
    )
    expect([...VSeen].sort()).toEqual([...VPresenceColors])
  })
})
