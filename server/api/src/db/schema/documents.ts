import { relations } from 'drizzle-orm'
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { VUser } from './auth'

/**
 * Documents. The content lives in the collaboration log and snapshots; the title stays here,
 * outside the CRDT, so a list does not load any document. An empty title means untitled.
 */
export const VDocuments = pgTable(
  'documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => VUser.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (VTable) => [
    index('documents_owner_updated_idx').on(VTable.ownerId, VTable.updatedAt.desc(), VTable.id),
  ],
)

export const VDocumentsRelations = relations(VDocuments, ({ one }) => ({
  owner: one(VUser, { fields: [VDocuments.ownerId], references: [VUser.id] }),
}))

export type TDocumentRow = typeof VDocuments.$inferSelect
