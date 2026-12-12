import { FHasMinRole, type TDocumentRole, type TShareRole } from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../app'
import { VDb } from '../db'
import { VDocumentMembers, VShareLinks } from '../db/schema'
import { FCreateSignedInUser } from '../test/auth-helpers'
import { FResetDatabase } from '../test/database'
import { FResolveDocumentRole } from './document-access'
import { FCreateDocument } from './documents-service'
import { FCreateShareLink, FRevokeShareLink } from './share-links-service'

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
    const VDocument = await FCreateDocument({ ownerId: VOwner.userId, ownerName: '' })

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

  describe('members and share links', () => {
    const VShareRoles: TShareRole[] = ['editor', 'commenter', 'viewer']
    let VOwnerId: string
    let VUserId: string
    let VDocumentId: string

    beforeEach(async () => {
      VOwnerId = (await FCreateSignedInUser(VApp, 'ana@example.com')).userId
      VUserId = (await FCreateSignedInUser(VApp, 'bia@example.com')).userId
      VDocumentId = (await FCreateDocument({ ownerId: VOwnerId, ownerName: '' })).id
    })

    async function FRole(VLinkToken?: string, VForUser = VUserId) {
      const VAccess = await FResolveDocumentRole({
        documentId: VDocumentId,
        userId: VForUser,
        linkToken: VLinkToken,
      })
      return VAccess?.role ?? null
    }

    function FAddMember(VRole: TShareRole) {
      return VDb.insert(VDocumentMembers).values({
        documentId: VDocumentId,
        userId: VUserId,
        role: VRole,
      })
    }

    function FCreateLink(VRole: TShareRole, VForDocument = VDocumentId) {
      return FCreateShareLink({ documentId: VForDocument, createdBy: VOwnerId, role: VRole })
    }

    it.each(VShareRoles)('gives a member the %s role', async (VRole) => {
      await FAddMember(VRole)
      expect(await FRole()).toBe(VRole)
    })

    it.each(VShareRoles)('gives the %s role of a valid link', async (VRole) => {
      expect(await FRole((await FCreateLink(VRole)).token)).toBe(VRole)
    })

    it('ignores an expired link, and accepts one that has not expired yet', async () => {
      const VLink = await FCreateLink('editor')
      const FSetExpiry = (VExpiresAt: Date) =>
        VDb.update(VShareLinks).set({ expiresAt: VExpiresAt }).where(eq(VShareLinks.id, VLink.id))

      await FSetExpiry(new Date(Date.now() + 60_000))
      expect(await FRole(VLink.token)).toBe('editor')
      await FSetExpiry(new Date(Date.now() - 1000))
      expect(await FRole(VLink.token)).toBeNull()
    })

    it('ignores a revoked link', async () => {
      const VLink = await FCreateLink('editor')
      await FRevokeShareLink({ documentId: VDocumentId, linkId: VLink.id })
      expect(await FRole(VLink.token)).toBeNull()
    })

    it('ignores a link of another document, an invalid token and the stored hash', async () => {
      const VOther = await FCreateDocument({ ownerId: VOwnerId, ownerName: '' })
      const VOtherLink = await FCreateLink('editor', VOther.id)
      await FCreateLink('editor')
      const [VStored] = await VDb.select().from(VShareLinks)

      expect(await FRole(VOtherLink.token)).toBeNull()
      expect(await FRole('not-a-token')).toBeNull()
      expect(await FRole(VStored?.tokenHash)).toBeNull()
    })

    it('keeps the highest role when a member also uses a link', async () => {
      const VEditorLink = await FCreateLink('editor')
      const VViewerLink = await FCreateLink('viewer')

      await FAddMember('viewer')
      expect(await FRole(VEditorLink.token)).toBe('editor')
      await VDb.update(VDocumentMembers).set({ role: 'editor' })
      expect(await FRole(VViewerLink.token)).toBe('editor')
      expect(await FRole(VViewerLink.token, VOwnerId)).toBe('owner')
    })

    it('gives nothing to a user without any source', async () => {
      await FCreateLink('editor')
      expect(await FRole()).toBeNull()
    })
  })
})
