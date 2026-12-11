import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../app'
import { VDb } from '../db'
import { VUser } from '../db/schema'
import { FSendEmail } from '../lib/email/send-email'
import {
  FCookieHeader,
  FGetSession,
  FPostJson,
  FWaitForEmail,
  VWebOrigin,
} from '../test/auth-helpers'
import { FResetDatabase } from '../test/database'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

const VEmail = 'ana@example.com'
const VPassword = 'correct-horse-battery'

describe('auth routes', () => {
  const VApp = FBuildApp({ logger: false })

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(async () => {
    await FResetDatabase()
    vi.mocked(FSendEmail).mockClear()
  })

  async function FSignUp(VBody: Record<string, unknown> = {}) {
    return FPostJson(VApp, '/api/auth/sign-up/email', {
      email: VEmail,
      password: VPassword,
      ...VBody,
    })
  }

  async function FSignUpAndVerify(): Promise<string> {
    await FSignUp()
    const { path: VPath } = await FWaitForEmail(VEmail, /Confirme/)
    const VResponse = await VApp.inject({ method: 'GET', url: VPath })
    return FCookieHeader(VResponse)
  }

  async function FFindUser() {
    const [VRow] = await VDb.select().from(VUser).where(eq(VUser.email, VEmail))
    return VRow
  }

  describe('email and password', () => {
    it('signs up without a name, as a user, and sends the verification email', async () => {
      const VResponse = await FSignUp()

      expect(VResponse.statusCode).toBe(200)
      const VRow = await FFindUser()
      expect(VRow).toMatchObject({ name: '', role: 'user', emailVerified: false })
      await FWaitForEmail(VEmail, /Confirme/)
    })

    it('ignores a role sent by the client', async () => {
      await FSignUp({ name: 'Ana', role: 'admin' })

      expect(await FFindUser()).toMatchObject({ name: 'Ana', role: 'user' })
    })

    it('refuses the sign-in before the email is verified and sends the link again', async () => {
      await FSignUp()
      await FWaitForEmail(VEmail, /Confirme/)
      vi.mocked(FSendEmail).mockClear()

      const VResponse = await FPostJson(VApp, '/api/auth/sign-in/email', {
        email: VEmail,
        password: VPassword,
      })

      expect(VResponse.statusCode).toBe(403)
      await FWaitForEmail(VEmail, /Confirme/)
    })

    it('signs in through the verification link, then with the password', async () => {
      const VCookie = await FSignUpAndVerify()

      const VSession = await FGetSession(VApp, VCookie)
      expect(VSession.json()).toMatchObject({ user: { email: VEmail, emailVerified: true } })

      const VSignIn = await FPostJson(VApp, '/api/auth/sign-in/email', {
        email: VEmail,
        password: VPassword,
      })
      expect(VSignIn.statusCode).toBe(200)
      expect(VSignIn.json()).toMatchObject({ user: { role: 'user' } })
    })

    it('redirects the verification link to the callback URL', async () => {
      await FSignUp({ callbackURL: `${VWebOrigin}/` })
      const { path: VPath } = await FWaitForEmail(VEmail, /Confirme/)

      const VResponse = await VApp.inject({ method: 'GET', url: VPath })

      expect(VResponse.statusCode).toBe(302)
      expect(VResponse.headers.location).toBe(`${VWebOrigin}/`)
      expect(FCookieHeader(VResponse)).not.toBe('')
    })

    it('answers the same for an email already registered', async () => {
      const VFirst = await FSignUp()
      const VSecond = await FSignUp({ password: 'another-password-123' })

      expect(VSecond.statusCode).toBe(VFirst.statusCode)
      expect(Object.keys(VSecond.json()).sort()).toEqual(Object.keys(VFirst.json()).sort())
    })

    it('resets the password and revokes the old sessions', async () => {
      const VOldCookie = await FSignUpAndVerify()

      const VRequest = await FPostJson(VApp, '/api/auth/request-password-reset', {
        email: VEmail,
        redirectTo: `${VWebOrigin}/auth/reset-password`,
      })
      expect(VRequest.statusCode).toBe(200)

      const { path: VPath } = await FWaitForEmail(VEmail, /Redefina/)
      const VRedirect = await VApp.inject({ method: 'GET', url: VPath })
      const VLocation = new URL(String(VRedirect.headers.location))
      expect(VLocation.pathname).toBe('/auth/reset-password')
      const VToken = VLocation.searchParams.get('token')
      expect(VToken).toBeTruthy()

      const VReset = await FPostJson(VApp, '/api/auth/reset-password', {
        newPassword: 'a-brand-new-password',
        token: VToken,
      })
      expect(VReset.statusCode).toBe(200)

      expect((await FGetSession(VApp, VOldCookie)).json()).toBeNull()
      const VOld = await FPostJson(VApp, '/api/auth/sign-in/email', {
        email: VEmail,
        password: VPassword,
      })
      expect(VOld.statusCode).toBe(401)
      const VNew = await FPostJson(VApp, '/api/auth/sign-in/email', {
        email: VEmail,
        password: 'a-brand-new-password',
      })
      expect(VNew.statusCode).toBe(200)
    })

    it('signs out', async () => {
      const VCookie = await FSignUpAndVerify()

      const VResponse = await FPostJson(VApp, '/api/auth/sign-out', {}, VCookie)

      expect(VResponse.statusCode).toBe(200)
      expect((await FGetSession(VApp, VCookie)).json()).toBeNull()
    })
  })

  describe('magic link', () => {
    async function FRequestMagicLink(VBody: Record<string, unknown> = {}) {
      const VResponse = await FPostJson(VApp, '/api/auth/sign-in/magic-link', {
        email: VEmail,
        ...VBody,
      })
      expect(VResponse.statusCode).toBe(200)
      return FWaitForEmail(VEmail, /link de acesso/)
    }

    it('creates a verified user without a name for a new email', async () => {
      const { path: VPath } = await FRequestMagicLink()

      const VResponse = await VApp.inject({ method: 'GET', url: VPath })
      const VSession = await FGetSession(VApp, FCookieHeader(VResponse))

      expect(VSession.json()).toMatchObject({
        user: { email: VEmail, name: '', emailVerified: true, role: 'user' },
      })
    })

    it('signs in an existing user', async () => {
      await FSignUpAndVerify()
      vi.mocked(FSendEmail).mockClear()
      const { path: VPath } = await FRequestMagicLink({ callbackURL: `${VWebOrigin}/` })

      const VResponse = await VApp.inject({ method: 'GET', url: VPath })

      expect(VResponse.statusCode).toBe(302)
      expect(VResponse.headers.location).toBe(`${VWebOrigin}/`)
      const VSession = await FGetSession(VApp, FCookieHeader(VResponse))
      expect(VSession.json()).toMatchObject({ user: { email: VEmail } })
    })

    it('accepts each link only once', async () => {
      const { path: VPath } = await FRequestMagicLink({
        callbackURL: `${VWebOrigin}/`,
        errorCallbackURL: `${VWebOrigin}/auth/error`,
      })

      await VApp.inject({ method: 'GET', url: VPath })
      const VSecond = await VApp.inject({ method: 'GET', url: VPath })

      expect(String(VSecond.headers.location)).toContain('/auth/error')
      expect(FCookieHeader(VSecond)).toBe('')
    })
  })
})
