import { type TDocumentRole, VDocumentRoleRank } from '@cowrite/contracts'

/** The highest of the roles granted to a user in a document, or `null` when none was granted. */
export function FHighestRole(VRoles: readonly TDocumentRole[]): TDocumentRole | null {
  let VHighest: TDocumentRole | null = null
  for (const VRole of VRoles) {
    if (!VHighest || VDocumentRoleRank[VRole] > VDocumentRoleRank[VHighest]) VHighest = VRole
  }
  return VHighest
}
