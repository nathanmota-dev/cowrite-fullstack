import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FFakeWebSockets } from '@/test/fake-web-socket'
import {
  CCollabSocket,
  FCollabUrl,
  FRetryDelay,
  VMaxRetryDelayMs,
  VRateLimitedRetryMs,
  VSilenceTimeoutMs,
} from './collab-socket'

const VDocumentId = '6f1c2b8e-2d47-4a59-9a77-0d6f6f7a9b10'
const VAna = { userId: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b', name: 'Ana', isAnonymous: false }

let VSockets: ReturnType<typeof FFakeWebSockets>
const FOnStatus = vi.fn()
const FOnPresence = vi.fn()
const FCanRetry = vi.fn(async () => true)
const FOnRateLimited = vi.fn()
let VCollab: CCollabSocket

async function FOpen() {
  VCollab.MOpen()
  await vi.advanceTimersByTimeAsync(0)
}

/** Waits just less than `VDelayMs`, checks that nothing happened, then completes it. */
async function FExpectRetryAfter(VDelayMs: number) {
  const VBefore = VSockets.all.length
  await vi.advanceTimersByTimeAsync(VDelayMs - 1)
  expect(VSockets.all).toHaveLength(VBefore)
  await vi.advanceTimersByTimeAsync(1)
  expect(VSockets.all).toHaveLength(VBefore + 1)
}

describe('CCollabSocket', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // The top of the random range, so the waits are exactly 1 s, 2 s, 4 s…
    vi.spyOn(Math, 'random').mockReturnValue(1)
    vi.clearAllMocks()
    FCanRetry.mockImplementation(async () => true)
    VSockets = FFakeWebSockets()
    VCollab = new CCollabSocket({
      documentId: VDocumentId,
      onStatus: FOnStatus,
      onPresence: FOnPresence,
      onRateLimited: FOnRateLimited,
      canRetry: FCanRetry,
    })
  })
  afterEach(() => {
    VCollab.MClose()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('builds the address from the API url, with the link token', () => {
    expect(FCollabUrl(VDocumentId)).toBe(`ws://localhost:3333/collab/${VDocumentId}`)
    expect(FCollabUrl(VDocumentId, 'a+b')).toBe(
      `ws://localhost:3333/collab/${VDocumentId}?link=a%2Bb`,
    )
  })

  it('reports the status and who is in the document', async () => {
    await FOpen()
    VSockets.last().accept()
    VSockets.last().receive({ type: 'presence', users: [VAna] })

    expect(FOnStatus.mock.calls.flat()).toEqual(['connecting', 'connected'])
    expect(FOnPresence).toHaveBeenCalledExactlyOnceWith([VAna])
  })

  it('ignores a message outside the contract', async () => {
    await FOpen()
    VSockets.last().accept()

    VSockets.last().receive('{not json')
    VSockets.last().receive({ type: 'unknown' })
    VSockets.last().receive({ type: 'presence', users: [{ name: 'Ana' }] })
    VSockets.last().receive({ type: 'heartbeat' })

    expect(FOnPresence).not.toHaveBeenCalled()
    expect(FOnStatus).toHaveBeenLastCalledWith('connected')
  })

  it('waits longer after each failure and starts over once it connects', async () => {
    await FOpen()
    for (const VDelay of [1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]) {
      VSockets.last().lose()
      await FExpectRetryAfter(VDelay)
    }

    VSockets.last().accept()
    VSockets.last().lose()
    expect(FOnStatus).toHaveBeenLastCalledWith('reconnecting')
    await FExpectRetryAfter(1000)
  })

  it('spreads the waits, never over the limit', () => {
    vi.mocked(Math.random).mockReturnValue(0)
    expect(FRetryDelay(0)).toBe(500)
    expect(FRetryDelay(2)).toBe(2000)
    expect(FRetryDelay(5000)).toBe(VMaxRetryDelayMs / 2)
    vi.mocked(Math.random).mockReturnValue(1)
    expect(FRetryDelay(5000)).toBe(VMaxRetryDelayMs)
  })

  it('reconnects after 60 s without a message, and a heartbeat counts as one', async () => {
    await FOpen()
    const VFirst = VSockets.last()
    VFirst.accept()
    await vi.advanceTimersByTimeAsync(VSilenceTimeoutMs - 1)
    VFirst.receive({ type: 'heartbeat' })
    await vi.advanceTimersByTimeAsync(VSilenceTimeoutMs - 1)
    expect(VFirst.close).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(VFirst.close).toHaveBeenCalled()
    await FExpectRetryAfter(1000)

    // The late `close` of the dropped socket must not start a second retry.
    VSockets.last().accept()
    VFirst.lose()
    expect(FOnStatus).toHaveBeenLastCalledWith('connected')
  })

  it('drops a stale socket immediately while offline and reconnects once', async () => {
    await FOpen()
    const VFirst = VSockets.last()
    VFirst.accept()
    window.dispatchEvent(new Event('offline'))
    expect(FOnStatus).toHaveBeenLastCalledWith('offline')
    expect(VFirst.close).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(VSilenceTimeoutMs)
    expect(VSockets.all).toHaveLength(1)
    window.dispatchEvent(new Event('online'))
    VSockets.last().accept()
    VFirst.lose()
    expect(VSockets.all).toHaveLength(2)
    expect(FOnStatus).toHaveBeenLastCalledWith('connected')
  })

  it('waits longer before reconnecting after a 4429', async () => {
    await FOpen()
    VSockets.last().accept()

    VSockets.last().lose(4429)

    expect(FOnRateLimited).toHaveBeenCalledOnce()
    expect(FOnStatus).toHaveBeenLastCalledWith('reconnecting')
    expect(FCanRetry).not.toHaveBeenCalled()
    await FExpectRetryAfter(VRateLimitedRetryMs)
    VSockets.last().accept()
    expect(FOnStatus).toHaveBeenLastCalledWith('connected')
  })

  it('tries again right away when the browser is back online', async () => {
    await FOpen()
    VSockets.last().accept()
    window.dispatchEvent(new Event('online'))
    expect(VSockets.all).toHaveLength(1)

    VSockets.last().lose()
    window.dispatchEvent(new Event('online'))
    expect(VSockets.all).toHaveLength(2)

    // The wait it skipped does not open another one later.
    VSockets.last().accept()
    await vi.advanceTimersByTimeAsync(VMaxRetryDelayMs)
    expect(VSockets.all).toHaveLength(2)
  })

  it('asks about the access only when the attempt never opened, and stops without it', async () => {
    await FOpen()
    VSockets.last().accept()
    VSockets.last().lose()
    expect(FCanRetry).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)

    FCanRetry.mockResolvedValue(false)
    VSockets.last().lose()
    await vi.advanceTimersByTimeAsync(10 * VMaxRetryDelayMs)
    window.dispatchEvent(new Event('online'))

    expect(FCanRetry).toHaveBeenCalledTimes(1)
    expect(FOnStatus).toHaveBeenLastCalledWith('closed')
    expect(VSockets.all).toHaveLength(2)
  })

  it.each([
    ['connected', () => VSockets.last().accept()],
    ['waiting to retry', () => VSockets.last().lose()],
  ])('never reconnects after it is closed while %s', async (_VState, VPrepare) => {
    await FOpen()
    VPrepare()
    await vi.advanceTimersByTimeAsync(0)

    VCollab.MClose()
    VSockets.last().lose()
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(10 * VMaxRetryDelayMs)

    expect(VSockets.last().close.mock.calls.length).toBeGreaterThan(0)
    expect(VSockets.all).toHaveLength(1)
    expect(FOnStatus).toHaveBeenLastCalledWith('closed')
  })

  it('does not reconnect when it is closed during the access check', async () => {
    const VCheck = { answer: (_VCanRetry: boolean) => {} }
    FCanRetry.mockReturnValue(
      new Promise((VResolve) => {
        VCheck.answer = VResolve
      }),
    )
    await FOpen()
    VSockets.last().lose()

    VCollab.MClose()
    VCheck.answer(true)
    await vi.advanceTimersByTimeAsync(VMaxRetryDelayMs)

    expect(VSockets.all).toHaveLength(1)
  })

  it('opens nothing when it is closed right after it opens, as StrictMode does', async () => {
    VCollab.MOpen()
    VCollab.MClose()
    await vi.advanceTimersByTimeAsync(VMaxRetryDelayMs)

    expect(VSockets.all).toHaveLength(0)
  })
})
