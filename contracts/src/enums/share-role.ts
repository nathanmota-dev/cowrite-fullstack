import { z } from 'zod'

/**
 * Role granted by an invite or a share link. `owner` is never granted.
 */
export const VShareRoleSchema = z.enum(['editor', 'commenter', 'viewer'])

export type TShareRole = z.infer<typeof VShareRoleSchema>
