import { describe, expect, test } from 'vitest'
import * as VPresenceColor from './presence-color'
import * as VPresenceName from './presence-name'

// Bind the exports once so the measured loops do not pay the module runner's getters.
const { FPresenceColor } = VPresenceColor
const { FInitials, FPresenceName } = VPresenceName

// Fixed inputs and run options keep every run comparable across commits and runners.
const VRunOptions = { time: 1_000, warmupTime: 300, warmupIterations: 10 }

// A crowded document: 200 people, a quarter of them anonymous guests from a public link.
const VPeople = Array.from({ length: 200 }, (_, VIndex) => ({
  userId: `user-${VIndex.toString().padStart(4, '0')}-${(VIndex * 7919).toString(36)}`,
  name: VIndex % 4 === 0 ? 'Coelho Anônimo' : `Pessoa Número ${VIndex} da Silva`,
}))
const VCurrentUserId = VPeople[0]?.userId ?? ''

function FDescribePeople(): string[] {
  return VPeople.map((VPerson) => {
    const VName = FPresenceName(VPerson, VCurrentUserId)
    return `${FPresenceColor(VPerson.userId)}:${FInitials(VName)}`
  })
}

describe('presence', () => {
  test('presence labels', async ({ bench }) => {
    const VReference = FDescribePeople()
    expect(VReference).toHaveLength(200)
    expect(VReference[1]).toMatch(/^presence-\d:PS$/)
    await bench('label 200 people in a document', () => {
      FDescribePeople()
    }).run(VRunOptions)
    expect(FDescribePeople()).toEqual(VReference)
  })
})
