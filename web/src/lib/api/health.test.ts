import { describe, expect, it, vi } from 'vitest'
import { FFetchHealth } from './health'

function FMockFetch(VStatus: number, VBody: unknown) {
  return vi.fn<typeof fetch>().mockResolvedValue(Response.json(VBody, { status: VStatus }))
}

describe('FFetchHealth', () => {
  it('returns the body when it matches the contract', async () => {
    const VBody = { status: 'ok', timestamp: '2026-01-01T00:00:00.000Z' }

    await expect(FFetchHealth(FMockFetch(200, VBody))).resolves.toEqual(VBody)
  })

  it('throws when the API answers an error status', async () => {
    await expect(FFetchHealth(FMockFetch(500, {}))).rejects.toThrow('status 500')
  })

  it('throws when the body breaks the contract', async () => {
    await expect(FFetchHealth(FMockFetch(200, { status: 'down' }))).rejects.toThrow()
  })
})
