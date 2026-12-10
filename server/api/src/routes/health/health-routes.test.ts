import { VHealthResponseSchema } from '@cowrite/contracts'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FBuildApp } from '../../app'

describe('GET /health', () => {
  const VApp = FBuildApp()

  beforeAll(() => VApp.ready())
  afterAll(() => VApp.close())

  it('answers 200 with the health contract', async () => {
    const VResponse = await VApp.inject({ method: 'GET', url: '/health' })

    expect(VResponse.statusCode).toBe(200)
    expect(VHealthResponseSchema.safeParse(VResponse.json()).success).toBe(true)
  })
})
