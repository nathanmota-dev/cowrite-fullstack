import { z } from 'zod'

/**
 * Role of a person in one document. Not to confuse with the global user role (`user`, `admin`).
 * `owner` comes from `documents.owner_id`; the others are granted by invite or share link.
 */
export const VDocumentRoleSchema = z.enum(['owner', 'editor', 'commenter', 'viewer'])

export type TDocumentRole = z.infer<typeof VDocumentRoleSchema>

/**
 * Order of the roles: a higher rank can do everything a lower one can.
 */
export const VDocumentRoleRank: Record<TDocumentRole, number> = {
  viewer: 0,
  commenter: 1,
  editor: 2,
  owner: 3,
}

/**
 * Whether `VRole` reaches `VMinRole`. The API enforces it; the web app uses it to hide actions.
 */
export function FHasMinRole(VRole: TDocumentRole, VMinRole: TDocumentRole): boolean {
  return VDocumentRoleRank[VRole] >= VDocumentRoleRank[VMinRole]
}
