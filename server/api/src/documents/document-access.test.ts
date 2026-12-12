import { FHasMinRole, type TDocumentRole } from '@cowrite/contracts'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../app'
import { FCreateSignedInUser } from '../test/auth-helpers'
import { FResetDatabase } from '../test/database'
import { FResolveDocumentRole } from './document-access'
import { FCreateDocument } from './documents-service'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

describe('FHasMinRole', () => {
  const VRoles: TDocumentRole[] = ['viewer', 'commenter', 'editor', 'owner']

  it('accepts a role equal to or above the minimum, and refuses one below', () => {
    VRoles.forEach((VRole, VRoleIndex) => {
      VRoles.forEach((VMinRole, VMinIndex) => {
        expect(FHasMinRole(VRole, VMinRole)).toBe(VRoleIndex >= VMinIndex)
      })
    })
  })
})

describe('FResolveDocumentRole', () => {
  const VApp = FBuildApp({ logger: false })

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(() => FResetDatabase())

  it('resolves the owner, nothing for another user, and nothing for a missing document', async () => {
    const VOwner = await FCreateSignedInUser(VApp, 'ana@example.com')
    const VOther = await FCreateSignedInUser(VApp, 'bia@example.com')
    const VDocument = await FCreateDocument({ ownerId: VOwner.userId })

    const VOwnerAccess = await FResolveDocumentRole({
      documentId: VDocument.id,
      userId: VOwner.userId,
    })
    expect(VOwnerAccess?.role).toBe('owner')
    expect(VOwnerAccess?.document.id).toBe(VDocument.id)

    expect(
      await FResolveDocumentRole({ documentId: VDocument.id, userId: VOther.userId }),
    ).toBeNull()
    expect(
      await FResolveDocumentRole({
        documentId: '00000000-0000-4000-8000-000000000000',
        userId: VOwner.userId,
      }),
    ).toBeNull()
  })
})
