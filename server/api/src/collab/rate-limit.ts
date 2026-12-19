import type { TFrameKind } from './protocol'

/**
 * Messages per second a connection may send, by kind (decision #5). The web client sends at most
 * 20 of each per second, since it batches what happens within 50 ms, so normal use stays well
 * below: typing, pasting and undoing in a row included. A guest from a public link gets less.
 */
export const VRateLimits: Record<TFrameKind, { account: number; anonymous: number }> = {
  sync: { account: 60, anonymous: 30 },
  awareness: { account: 40, anonymous: 30 },
}

/** Length of the sliding window. */
export const VRateWindowMs = 1_000

/** Over the limit for this long without a break, the connection is closed with `4429`. */
export const VRateCloseAfterMs = 5_000

export type TRateVerdict = 'accept' | 'drop' | 'close'

export interface IRateLimitOptions {
  limits?: typeof VRateLimits
  windowMs?: number
  closeAfterMs?: number
}

/**
 * A count over a sliding window, estimated from the current fixed window and the share of the
 * previous one that still overlaps it. Constant memory, however fast the messages come.
 */
class CSlidingCount {
  private VStart = 0
  private VCurrent = 0
  private VPrevious = 0

  constructor(private readonly VWindowMs: number) {}

  private MRoll(VNow: number) {
    const VElapsed = VNow - this.VStart
    if (VElapsed < this.VWindowMs) return
    this.VPrevious = VElapsed < 2 * this.VWindowMs ? this.VCurrent : 0
    this.VCurrent = 0
    this.VStart = VNow - (VElapsed % this.VWindowMs)
  }

  MValue(VNow: number) {
    this.MRoll(VNow)
    const VOverlap = 1 - (VNow - this.VStart) / this.VWindowMs
    return this.VCurrent + this.VPrevious * VOverlap
  }

  MAdd(VNow: number) {
    this.MRoll(VNow)
    this.VCurrent += 1
  }
}

class CKindLimit {
  /** Messages accepted: what the limit applies to. */
  private readonly VAccepted: CSlidingCount
  /** Every message that arrived: how fast the client is really sending. */
  private readonly VArrived: CSlidingCount
  private VOverSince: number | undefined

  constructor(
    private readonly VLimit: number,
    VWindowMs: number,
    private readonly VCloseAfterMs: number,
  ) {
    this.VAccepted = new CSlidingCount(VWindowMs)
    this.VArrived = new CSlidingCount(VWindowMs)
  }

  MCheck(VNow: number): TRateVerdict {
    this.VArrived.MAdd(VNow)
    if (this.VArrived.MValue(VNow) <= this.VLimit) this.VOverSince = undefined
    else this.VOverSince ??= VNow
    if (this.VOverSince !== undefined && VNow - this.VOverSince >= this.VCloseAfterMs)
      return 'close'
    if (this.VAccepted.MValue(VNow) + 1 > this.VLimit) return 'drop'
    this.VAccepted.MAdd(VNow)
    return 'accept'
  }

  /** Whether the client is still sending faster than the limit. */
  MIsOver(VNow: number) {
    return this.VArrived.MValue(VNow) > this.VLimit
  }
}

/** The limits of one connection, one window per kind of message. */
export class CConnectionRateLimit {
  private readonly VKinds: Record<TFrameKind, CKindLimit>

  constructor(VIsAnonymous: boolean, VOptions: IRateLimitOptions = {}) {
    const VLimits = VOptions.limits ?? VRateLimits
    const VWindowMs = VOptions.windowMs ?? VRateWindowMs
    const VCloseAfterMs = VOptions.closeAfterMs ?? VRateCloseAfterMs
    const FCreate = (VKind: TFrameKind) =>
      new CKindLimit(
        VLimits[VKind][VIsAnonymous ? 'anonymous' : 'account'],
        VWindowMs,
        VCloseAfterMs,
      )
    this.VKinds = { sync: FCreate('sync'), awareness: FCreate('awareness') }
  }

  MCheck(VKind: TFrameKind, VNow = Date.now()): TRateVerdict {
    return this.VKinds[VKind].MCheck(VNow)
  }

  MIsOver(VKind: TFrameKind, VNow = Date.now()) {
    return this.VKinds[VKind].MIsOver(VNow)
  }
}
