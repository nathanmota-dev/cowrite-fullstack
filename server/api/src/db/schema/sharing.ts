import { relations } from 'drizzle-orm'
import { index, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { VUser } from './auth'
import { VDocuments } from './documents'

/** Roles an invite or a link can grant. `owner` comes only from `documents.owner_id`. */
export const VShareRoleEnum = pgEnum('share_role', ['editor', 'commenter', 'viewer'])

/**
 * Explicit permission of a user in a document, given by invite.
 */
export const VDocumentMembers = pgTable(
  'document_members',
  {
    documentId: uuid('document_id')
      .notNull()
      .references(() => VDocuments.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => VUser.id, { onDelete: 'cascade' }),
    role: VShareRoleEnum('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (VTable) => [
    primaryKey({ columns: [VTable.documentId, VTable.userId] }),
    index('document_members_user_id_idx').on(VTable.userId),
  ],
)

/**
 * Links that give a role to whoever opens them. Only the SHA-256 of the token is stored: the
 * full URL is shown once, when the link is created.
 */
export const VShareLinks = pgTable(
  'share_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => VDocuments.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    role: VShareRoleEnum('role').notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => VUser.id, { onDelete: 'cascade' }),
    // Null means the link does not expire.
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (VTable) => [index('share_links_document_id_idx').on(VTable.documentId)],
)

export const VDocumentMembersRelations = relations(VDocumentMembers, ({ one }) => ({
  document: one(VDocuments, {
    fields: [VDocumentMembers.documentId],
    references: [VDocuments.id],
  }),
  user: one(VUser, { fields: [VDocumentMembers.userId], references: [VUser.id] }),
}))

export const VShareLinksRelations = relations(VShareLinks, ({ one }) => ({
  document: one(VDocuments, { fields: [VShareLinks.documentId], references: [VDocuments.id] }),
}))

export type TDocumentMemberRow = typeof VDocumentMembers.$inferSelect
export type TShareLinkRow = typeof VShareLinks.$inferSelect
