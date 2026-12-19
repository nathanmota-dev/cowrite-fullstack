import { relations } from 'drizzle-orm'
import {
  bigserial,
  customType,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { VUser } from './auth'

/**
 * Documents. The content lives in `doc_updates`; the title stays here so a list does not
 * load any content. An empty title means untitled.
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

/**
 * Content of a document, as the editor's JSON (`{ type: 'doc', content: [...] }`). One row per
 * document, created on the first save. Temporary: real-time collaboration replaces it with the
 * Yjs update log and snapshots.
 */
export const VDocumentContents = pgTable('document_contents', {
  documentId: uuid('document_id')
    .primaryKey()
    .references(() => VDocuments.id, { onDelete: 'cascade' }),
  content: jsonb('content').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})

const VBytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

export const VDocUpdates = pgTable(
  'doc_updates',
  {
    documentId: uuid('document_id')
      .notNull()
      .references(() => VDocuments.id, { onDelete: 'cascade' }),
    seq: bigserial('seq', { mode: 'bigint' }).notNull(),
    update: VBytea('update').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (VTable) => [primaryKey({ columns: [VTable.documentId, VTable.seq] })],
)
