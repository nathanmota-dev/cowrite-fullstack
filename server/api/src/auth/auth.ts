import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import { createAuthMiddleware } from 'better-auth/api'
import { anonymous, magicLink, openAPI } from 'better-auth/plugins'
import { VEnv } from '../config/env'
import { VDb } from '../db'
import { VAccount, VSession, VUser, VVerification } from '../db/schema'
import { FSendEmail } from '../lib/email/send-email'
import {
  FMagicLinkTemplate,
  FResetPasswordTemplate,
  FVerifyEmailTemplate,
} from '../lib/email/templates'
import { FGuestName } from './guest-name'

/**
 * Better Auth instance: email + password (verified email required), magic link and
 * anonymous guests (share links). Served under `/api/auth/*` by `FAuthRoutes`. The emails are not awaited on purpose (see `FSendEmail`).
 */
export const VAuth = betterAuth({
  appName: 'Cowrite',
  secret: VEnv.BETTER_AUTH_SECRET,
  baseURL: VEnv.BETTER_AUTH_URL,
  basePath: '/api/auth',
  trustedOrigins: [VEnv.WEB_URL],
  database: drizzleAdapter(VDb, {
    provider: 'pg',
    schema: { user: VUser, session: VSession, account: VAccount, verification: VVerification },
    transaction: true,
  }),
  advanced: {
    database: { generateId: 'uuid' },
  },
  user: {
    additionalFields: {
      // Only an admin changes it (users phase); the first admin is promoted in the database.
      role: { type: 'string', required: false, defaultValue: 'user', input: false },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user: VUserData, url: VUrl }) => {
      void FSendEmail(FResetPasswordTemplate(VUserData.email, VUrl))
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user: VUserData, url: VUrl }) => {
      void FSendEmail(FVerifyEmailTemplate(VUserData.email, VUrl))
    },
  },
  hooks: {
    // The name is optional: sign-up without it stores an empty name.
    before: createAuthMiddleware(async (VCtx) => {
      if (VCtx.path !== '/sign-up/email' || !VCtx.body || typeof VCtx.body !== 'object') return
      if (typeof VCtx.body.name === 'string') return
      return { context: { body: { ...VCtx.body, name: '' } } }
    }),
  },
  plugins: [
    magicLink({
      expiresIn: 60 * 5,
      sendMagicLink: async ({ email: VEmail, url: VUrl }) => {
        void FSendEmail(FMagicLinkTemplate(VEmail, VUrl))
      },
    }),
    // The guest's email is unique and can never receive mail:
    // `<random id>@anonymous.placeholder.invalid`.
    anonymous({
      generateName: FGuestName,
      // Nothing to move yet: a guest owns no document. The plugin deletes the guest after the
      // link; the collaboration phase carries the authorship in the CRDT over to the account.
      onLinkAccount: async () => {},
    }),
    openAPI({ disableDefaultReference: true }),
  ],
})

export type TAuthSession = typeof VAuth.$Infer.Session
