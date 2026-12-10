import type { TErrorResponse } from '@cowrite/contracts'
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { FBuildApp } from '../../app'
import { CAppError } from './app-error'

const FTestRoutes: FastifyPluginAsyncZod = async (VApp) => {
  VApp.post(
    '/test/validation',
    { schema: { body: z.object({ email: z.email(), age: z.number().int() }) } },
    async () => ({}),
  )
  VApp.get('/test/app-error', async () => {
    throw new CAppError('Conflict', 'Email already in use.')
  })
  VApp.get('/test/crash', async () => {
    throw new Error('database password leaked here')
  })
}

describe('FErrorHandler', () => {
  const VApp = FBuildApp({ logger: false })
  VApp.register(FTestRoutes)

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())

  it('answers 400 InvalidParameters with the errors of each field', async () => {
    const VResponse = await VApp.inject({
      method: 'POST',
      url: '/test/validation',
      payload: { email: 'not-an-email', age: 1.5 },
    })
    const VBody = VResponse.json<TErrorResponse>()

    expect(VResponse.statusCode).toBe(400)
    expect(VBody.code).toBe('InvalidParameters')
    expect(Object.keys(VBody.errors ?? {}).sort()).toEqual(['age', 'email'])
  })

  it('answers a CAppError with its catalog status and message', async () => {
    const VResponse = await VApp.inject({ method: 'GET', url: '/test/app-error' })

    expect(VResponse.statusCode).toBe(409)
    expect(VResponse.json()).toEqual({ code: 'Conflict', message: 'Email already in use.' })
  })

  it('answers 500 InternalError without leaking the message', async () => {
    const VResponse = await VApp.inject({ method: 'GET', url: '/test/crash' })

    expect(VResponse.statusCode).toBe(500)
    expect(VResponse.json()).toEqual({
      code: 'InternalError',
      message: 'An unexpected error occurred.',
    })
  })

  it('answers 404 RouteNotFound for an unknown route', async () => {
    const VResponse = await VApp.inject({ method: 'GET', url: '/nope' })

    expect(VResponse.statusCode).toBe(404)
    expect(VResponse.json<TErrorResponse>().code).toBe('RouteNotFound')
  })
})
