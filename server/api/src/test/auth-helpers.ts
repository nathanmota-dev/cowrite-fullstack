import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { expect, vi } from 'vitest'
import type { IEmail } from '../lib/email/send-email'
import { FSendEmail } from '../lib/email/send-email'

export const VWebOrigin = 'http://localhost:5173'

/**
 * Waits for the next email sent to `VTo` (the auth callbacks send without awaiting) and
 * returns it with the link it carries, as a path ready for `inject`.
 */
export async function FWaitForEmail(VTo: string, VSubject: RegExp) {
  const FSendEmailMock = vi.mocked(FSendEmail)
  const VEmail = await vi.waitFor(() => {
    const VFound = FSendEmailMock.mock.calls
      .map(([VCall]) => VCall as IEmail)
      .findLast((VCall) => VCall.to === VTo && VSubject.test(VCall.subject))
    expect(VFound).toBeDefined()
    return VFound as IEmail
  })
  const VMatch = VEmail.text.match(/https?:\/\/\S+/)
  if (!VMatch) throw new Error(`No link in the email to ${VTo}`)
  const VUrl = new URL(VMatch[0])
  return { email: VEmail, url: VUrl, path: `${VUrl.pathname}${VUrl.search}` }
}

/**
 * Turns the `set-cookie` headers of a response into a `cookie` request header.
 */
export function FCookieHeader(VResponse: LightMyRequestResponse): string {
  return VResponse.cookies
    .filter((VCookie) => VCookie.value !== '' && VCookie.maxAge !== 0)
    .map((VCookie) => `${VCookie.name}=${VCookie.value}`)
    .join('; ')
}

export function FPostJson(VApp: FastifyInstance, VUrl: string, VPayload: object, VCookie?: string) {
  return VApp.inject({
    method: 'POST',
    url: VUrl,
    payload: VPayload,
    headers: { origin: VWebOrigin, ...(VCookie ? { cookie: VCookie } : {}) },
  })
}

export function FGetSession(VApp: FastifyInstance, VCookie: string) {
  return VApp.inject({ method: 'GET', url: '/api/auth/get-session', headers: { cookie: VCookie } })
}

/**
 * Creates a verified account through the real sign-up flow and returns its session cookie and
 * user id. Needs `FSendEmail` mocked in the test file.
 */
export async function FCreateSignedInUser(VApp: FastifyInstance, VEmail: string) {
  await FPostJson(VApp, '/api/auth/sign-up/email', {
    email: VEmail,
    password: 'correct-horse-battery',
  })
  const { path: VPath } = await FWaitForEmail(VEmail, /Confirme/)
  const VCookie = FCookieHeader(await VApp.inject({ method: 'GET', url: VPath }))
  const VSession = await FGetSession(VApp, VCookie)
  return { cookie: VCookie, userId: VSession.json<{ user: { id: string } }>().user.id }
}

/**
 * Signs in a guest, as the web app does when someone opens a share link without a session.
 */
export async function FCreateGuest(VApp: FastifyInstance) {
  const VResponse = await FPostJson(VApp, '/api/auth/sign-in/anonymous', {})
  expect(VResponse.statusCode).toBe(200)
  const VUserData = VResponse.json<{ user: { id: string; name: string; email: string } }>().user
  return {
    cookie: FCookieHeader(VResponse),
    userId: VUserData.id,
    name: VUserData.name,
    email: VUserData.email,
  }
}
