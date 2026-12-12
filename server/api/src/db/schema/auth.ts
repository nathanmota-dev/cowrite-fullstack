import { relations } from 'drizzle-orm'
import { boolean, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

/**
 * Tables of Better Auth. The object keys are the field names Better Auth reads (camelCase);
 * the column names are snake_case. Change them together with `src/auth/auth.ts`.
 */

export const VUserRoleEnum = pgEnum('user_role', ['user', 'admin'])

export const VUser = pgTable('user', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Empty string means the user did not tell a name yet.
  name: text('name').notNull().default(''),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: VUserRoleEnum('role').notNull().default('user'),
  // Guest who entered by a share link, without an account (Better Auth `anonymous` plugin).
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
})

export const VSession = pgTable(
  'session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: uuid('user_id')
      .notNull()
      .references(() => VUser.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (VTable) => [index('session_user_id_idx').on(VTable.userId)],
)

export const VAccount = pgTable(
  'account',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    accountId: text('account_id').notNull(),
    // `credential` for email and password; the hash lives in `password`.
    providerId: text('provider_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => VUser.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (VTable) => [index('account_user_id_idx').on(VTable.userId)],
)

/**
 * Single-use tokens: email verification, magic link and password reset.
 */
export const VVerification = pgTable(
  'verification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (VTable) => [index('verification_identifier_idx').on(VTable.identifier)],
)

export const VUserRelations = relations(VUser, ({ many: FMany }) => ({
  sessions: FMany(VSession),
  accounts: FMany(VAccount),
}))

export const VSessionRelations = relations(VSession, ({ one: FOne }) => ({
  user: FOne(VUser, { fields: [VSession.userId], references: [VUser.id] }),
}))

export const VAccountRelations = relations(VAccount, ({ one: FOne }) => ({
  user: FOne(VUser, { fields: [VAccount.userId], references: [VUser.id] }),
}))
