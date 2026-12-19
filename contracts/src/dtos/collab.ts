import { z } from 'zod'
import { VDocumentRoleSchema } from '../enums/document-role'
/** 4403 ends the connection for good; 4429 makes the client wait longer before reconnecting. */
export const VCollabCloseCodes = { AccessRevoked: 4403, RateLimited: 4429 } as const
/** A binary frame carrying a local update and its save receipt id. */
export const VCollabTrackedUpdateFrame = 2
export const VCollabUpdateIdSchema = z.int().positive()

/**
 * A person with the document open. Built from the session on the server; never has the email.
 */
export const VPresenceUserSchema = z
  .object({
    userId: z.uuid(),
    name: z.string().describe('Display name. Empty means no name.'),
    isAnonymous: z.boolean().describe('Guest who entered by a share link.'),
  })
  .meta({ id: 'PresenceUser' })

export type TPresenceUser = z.infer<typeof VPresenceUserSchema>

/**
 * Control messages the server sends on `/collab/:documentId`, as JSON in text frames. Binary
 * frames are reserved for Yjs.
 */
export const VCollabServerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('permission-denied'), reason: z.literal('read-only') }),
  z.object({ type: z.literal('role'), role: VDocumentRoleSchema }),
  z.object({ type: z.literal('save-support') }),
  z.object({ type: z.literal('saved'), updateId: VCollabUpdateIdSchema }),
  z.object({
    type: z.literal('presence'),
    users: z
      .array(VPresenceUserSchema)
      .describe('Everyone in the document, each person once. Always the whole list.'),
  }),
  z.object({
    type: z.literal('heartbeat').describe('Sign of life: the page cannot see protocol pings.'),
  }),
])

export type TCollabServerMessage = z.infer<typeof VCollabServerMessageSchema>
