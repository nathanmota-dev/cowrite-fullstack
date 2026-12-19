import type { TDocumentRole, TShareRole } from '@cowrite/contracts'

export const VRoleLabels: Record<TDocumentRole, string> = {
  owner: 'owner',
  editor: 'editor',
  commenter: 'commenter',
  viewer: 'viewer',
}

/** Roles an invite or a link can grant, from the lowest. */
export const VShareRoles: TShareRole[] = ['viewer', 'commenter', 'editor']
