import { describe, expect, it } from 'vitest'
import { CConnectionRateLimit, VRateCloseAfterMs, VRateLimits } from './rate-limit'

/** Sends `VCount` messages spread evenly over `VMs`, from `VStart`, and counts each verdict. */
function FSend(
  VLimit: CConnectionRateLimit,
  VKind: 'sync' | 'awareness',
  VCount: number,
  VMs: number,
  VStart = 0,
) {
  const VVerdicts = { accept: 0, drop: 0, close: 0 }
  for (let VIndex = 0; VIndex < VCount; VIndex += 1)
    VVerdicts[VLimit.MCheck(VKind, VStart + (VIndex * VMs) / VCount)] += 1
  return VVerdicts
}

describe('CConnectionRateLimit', () => {
  it('accepts up to the limit in a second and drops the rest', () => {
    expect(FSend(new CConnectionRateLimit(false), 'sync', 100, 10)).toEqual({
      accept: VRateLimits.sync.account,
      drop: 100 - VRateLimits.sync.account,
      close: 0,
    })
    expect(FSend(new CConnectionRateLimit(true), 'sync', 100, 10).accept).toBe(
      VRateLimits.sync.anonymous,
    )
  })

  it('gives a guest a lower limit than an account', () => {
    expect(VRateLimits.sync.anonymous).toBeLessThan(VRateLimits.sync.account)
    expect(VRateLimits.awareness.anonymous).toBeLessThan(VRateLimits.awareness.account)
  })

  it('never limits the pace of the web client, 20 messages a second of each kind', () => {
    const VLimit = new CConnectionRateLimit(true)
    expect(FSend(VLimit, 'sync', 600, 30_000)).toEqual({ accept: 600, drop: 0, close: 0 })
    expect(FSend(VLimit, 'awareness', 600, 30_000)).toEqual({ accept: 600, drop: 0, close: 0 })
  })

  it('keeps the kinds apart', () => {
    const VLimit = new CConnectionRateLimit(false)
    FSend(VLimit, 'awareness', 500, 100)
    expect(FSend(VLimit, 'sync', 10, 100).accept).toBe(10)
  })

  it('accepts again once the window slides past a burst', () => {
    const VLimit = new CConnectionRateLimit(false)
    FSend(VLimit, 'sync', 200, 10)
    expect(VLimit.MIsOver('sync', 500)).toBe(true)
    expect(VLimit.MIsOver('sync', 2_000)).toBe(false)
    expect(VLimit.MCheck('sync', 2_000)).toBe('accept')
  })

  it('closes only after staying over the limit for 5 s in a row', () => {
    const VLimit = new CConnectionRateLimit(false)
    let VFirstClose: number | undefined
    // 200 messages a second, five times the limit, for 7 s.
    for (let VNow = 0; VNow < 7_000 && VFirstClose === undefined; VNow += 5)
      if (VLimit.MCheck('awareness', VNow) === 'close') VFirstClose = VNow
    expect(VFirstClose).toBeGreaterThanOrEqual(VRateCloseAfterMs)
    expect(VFirstClose).toBeLessThan(VRateCloseAfterMs + 1_000)
  })

  it('starts counting again after a pause', () => {
    const VLimit = new CConnectionRateLimit(false)
    FSend(VLimit, 'sync', 500, 3_000)
    // A quiet second and a half, then another burst: the 5 s start over.
    expect(FSend(VLimit, 'sync', 500, 3_000, 4_500).close).toBe(0)
  })
})
