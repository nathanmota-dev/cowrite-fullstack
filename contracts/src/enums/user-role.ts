import { z } from 'zod'

/**
 * Global role of a user. Every user is created as `user`; only an admin promotes another.
 * Not to confuse with the per-document roles (owner, editor, commenter, viewer).
 */
export const VUserRoleSchema = z.enum(['user', 'admin'])

export type TUserRole = z.infer<typeof VUserRoleSchema>
