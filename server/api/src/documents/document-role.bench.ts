import * as VContracts from '@cowrite/contracts'
import { describe, expect, test } from 'vitest'
import * as VDocumentRole from './document-role'

type TDocumentRole = VContracts.TDocumentRole

// Bind the exports once so the measured loops do not pay the module runner's getters.
const { FHasMinRole } = VContracts
const { FHighestRole } = VDocumentRole

// Fixed inputs and run options keep every run comparable across commits and runners.
const VRunOptions = { time: 1_000, warmupTime: 300, warmupIterations: 10 }

// Every combination of the three sources a role can come from: owner, member and share link.
const VSourceRoles: (TDocumentRole | null)[] = [null, 'viewer', 'commenter', 'editor']
const VGrants: TDocumentRole[][] = [true, false].flatMap((VIsOwner) =>
  VSourceRoles.flatMap((VMemberRole) =>
    VSourceRoles.map((VLinkRole) =>
      [VIsOwner ? 'owner' : null, VMemberRole, VLinkRole].filter(
        (VRole): VRole is TDocumentRole => VRole !== null,
      ),
    ),
  ),
)
const VMinRoles: TDocumentRole[] = ['viewer', 'commenter', 'editor', 'owner']

// A busy room: 2,048 people entering documents, each with one of the combinations above.
// Enough work per iteration that the measurement is not dominated by timer and JIT noise.
const VRequests: TDocumentRole[][] = Array.from(
  { length: 2_048 },
  (_, VIndex) => VGrants[(VIndex * 7) % VGrants.length] ?? [],
)

function FResolveAll(): (TDocumentRole | null)[] {
  return VRequests.map((VRoles) => FHighestRole(VRoles))
}

function FCountAllowed(): number {
  let VAllowed = 0
  for (const VRoles of VRequests) {
    const VRole = FHighestRole(VRoles)
    if (!VRole) continue
    for (const VMinRole of VMinRoles) if (FHasMinRole(VRole, VMinRole)) VAllowed += 1
  }
  return VAllowed
}

describe('document permissions', () => {
  test('effective role resolution', async ({ bench }) => {
    const VReference = FResolveAll()
    expect(VGrants).toHaveLength(32)
    expect(VReference).toHaveLength(2_048)
    expect(VReference.filter((VRole) => VRole === 'owner')).toHaveLength(1_024)
    expect(VReference.filter((VRole) => VRole === null)).toHaveLength(64)
    await bench('resolve the role of 2048 requests', () => {
      FResolveAll()
    }).run(VRunOptions)
    expect(FResolveAll()).toEqual(VReference)
  })

  test('minimum role checks', async ({ bench }) => {
    const VReference = FCountAllowed()
    expect(VReference).toBeGreaterThan(0)
    await bench('check 2048 requests against every minimum role', () => {
      FCountAllowed()
    }).run(VRunOptions)
    expect(FCountAllowed()).toBe(VReference)
  })
})
