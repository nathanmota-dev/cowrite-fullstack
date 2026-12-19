import { describe, expect, it } from 'vitest'
import { VEnvSchema } from './env'

const VInput = {
  DATABASE_URL: 'postgres://localhost/cowrite_test',
  BETTER_AUTH_SECRET: 'test-secret-with-at-least-32-characters!',
}

describe('collaboration environment', () => {
  it.each([undefined, 'true'])('enables Redis with flag %s and a Redis URL', (VFlag) => {
    const VConfig = VEnvSchema.parse({
      ...VInput,
      COLLAB_REDIS_ENABLED: VFlag,
      REDIS_URL: 'rediss://localhost:6379',
    })
    expect(VConfig.COLLAB_REDIS_ENABLED).toBe(true)
    expect(VConfig.REDIS_URL).toBe('rediss://localhost:6379')
  })

  it.each([undefined, 'https://localhost:6379'])('rejects Redis URL %s when enabled', (VUrl) => {
    const VResult = VEnvSchema.safeParse({
      ...VInput,
      COLLAB_REDIS_ENABLED: 'true',
      REDIS_URL: VUrl,
    })
    expect(VResult.error?.issues).toEqual([expect.objectContaining({ path: ['REDIS_URL'] })])
  })

  it.each([undefined, 'stale-value', 'redis://localhost:6379'])(
    'ignores Redis URL %s when disabled',
    (VUrl) => {
      const VConfig = VEnvSchema.parse({
        ...VInput,
        COLLAB_REDIS_ENABLED: 'false',
        REDIS_URL: VUrl,
      })
      expect(VConfig.COLLAB_REDIS_ENABLED).toBe(false)
      expect(VConfig.REDIS_URL).toBeUndefined()
    },
  )

  it('rejects a flag value other than true or false', () => {
    const VResult = VEnvSchema.safeParse({ ...VInput, COLLAB_REDIS_ENABLED: '0' })
    expect(VResult.error?.issues).toEqual([
      expect.objectContaining({ path: ['COLLAB_REDIS_ENABLED'] }),
    ])
  })
})
