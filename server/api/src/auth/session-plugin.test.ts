import type { TErrorResponse } from '@cowrite/contracts'
import type { FastifyPluginAsync } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FBuildApp } from '../app'
import { FCookieHeader, FPostJson, FWaitForEmail } from '../test/auth-helpers'
import { FResetDatabase } from '../test/database'
import { FRequireSession } from './session-plugin'

vi.mock('../lib/email/send-email', () => ({ FSendEmail: vi.fn(async () => {}) }))

const FTestRoutes: FastifyPluginAsync = async (VApp) => {
  VApp.get('/test/me', { preHandler: FRequireSession }, async (VRequest) => ({
    email: VRequest.user?.email,
    role: VRequest.user?.role,
  }))
}

describe('FRequireSession', () => {
  const VApp = FBuildApp({ logger: false })
  VApp.register(FTestRoutes)

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())
  beforeEach(() => FResetDatabase())

  it('answers 401 Unauthorized without a session', async () => {
    const VResponse = await VApp.inject({ method: 'GET', url: '/test/me' })

    expect(VResponse.statusCode).toBe(401)
    expect(VResponse.json<TErrorResponse>().code).toBe('Unauthorized')
  })

  it('loads the user of the session cookie', async () => {
    await FPostJson(VApp, '/api/auth/sign-up/email', {
      email: 'bia@example.com',
      password: 'correct-horse-battery',
    })
    const { path: VPath } = await FWaitForEmail('bia@example.com', /Confirme/)
    const VCookie = FCookieHeader(await VApp.inject({ method: 'GET', url: VPath }))

    const VResponse = await VApp.inject({
      method: 'GET',
      url: '/test/me',
      headers: { cookie: VCookie },
    })

    expect(VResponse.statusCode).toBe(200)
    expect(VResponse.json()).toEqual({ email: 'bia@example.com', role: 'user' })
  })
})
