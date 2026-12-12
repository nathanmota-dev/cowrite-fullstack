import type { TDocumentRole, TShareRole } from '@cowrite/contracts'

export const VRoleLabels: Record<TDocumentRole, string> = {
  owner: 'Dono',
  editor: 'Editor',
  commenter: 'Comentarista',
  viewer: 'Leitor',
}

/** Roles an invite or a link can grant, from the lowest. */
export const VShareRoles: TShareRole[] = ['viewer', 'commenter', 'editor']
