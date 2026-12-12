import { useCallback, useEffect, useRef, useState } from 'react'

/** `unsaved`: a change waits for the timer. `error`: the last save failed and will not retry alone. */
export type TAutosaveStatus = 'saved' | 'unsaved' | 'saving' | 'error'

export const VAutosaveDelayMs = 1500

interface IAutosaveOptions<TValue> {
  save: (VValue: TValue) => Promise<unknown>
  delayMs?: number
}

/**
 * Saves the latest value `delayMs` after the last change. `flush` saves now. Only one save runs
 * at a time: a change made during a save is sent when it ends. A failed save keeps the value,
 * so `flush` retries it. Warns before the page closes with unsaved changes, and saves what is
 * pending when the component unmounts.
 */
export function FUseAutosave<TValue>({
  save: VSave,
  delayMs: VDelayMs = VAutosaveDelayMs,
}: IAutosaveOptions<TValue>) {
  const [VStatus, FSetStatus] = useState<TAutosaveStatus>('saved')
  const VSaveRef = useRef(VSave)
  const VPendingRef = useRef<{ value: TValue } | null>(null)
  const VInFlightRef = useRef(false)
  const VTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    VSaveRef.current = VSave
  }, [VSave])

  const FClearTimer = useCallback(() => {
    if (VTimerRef.current !== null) clearTimeout(VTimerRef.current)
    VTimerRef.current = null
  }, [])

  const FFlush = useCallback(async (): Promise<void> => {
    FClearTimer()
    if (VInFlightRef.current || VPendingRef.current === null) return
    const VPending = VPendingRef.current
    VPendingRef.current = null
    VInFlightRef.current = true
    FSetStatus('saving')
    try {
      await VSaveRef.current(VPending.value)
    } catch {
      VInFlightRef.current = false
      // A newer change, if any, wins; otherwise keep the failed value for a retry.
      VPendingRef.current ??= VPending
      FSetStatus('error')
      return
    }
    VInFlightRef.current = false
    if (VPendingRef.current !== null) {
      await FFlush()
      return
    }
    FSetStatus('saved')
  }, [FClearTimer])

  const FSchedule = useCallback(
    (VValue: TValue) => {
      VPendingRef.current = { value: VValue }
      if (!VInFlightRef.current) FSetStatus('unsaved')
      FClearTimer()
      VTimerRef.current = setTimeout(() => void FFlush(), VDelayMs)
    },
    [FClearTimer, FFlush, VDelayMs],
  )

  useEffect(() => {
    const VController = new AbortController()
    window.addEventListener(
      'beforeunload',
      (VEvent) => {
        if (VPendingRef.current !== null || VInFlightRef.current) VEvent.preventDefault()
      },
      { signal: VController.signal },
    )
    return () => VController.abort()
  }, [])

  useEffect(() => () => void FFlush(), [FFlush])

  return { status: VStatus, schedule: FSchedule, flush: FFlush }
}
