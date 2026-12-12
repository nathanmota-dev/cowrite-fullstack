import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FUseAutosave, VAutosaveDelayMs } from './use-autosave'

/** Fires `beforeunload` and tells whether the page asked to stay open. */
function FCloseAttempt(): boolean {
  const VEvent = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(VEvent)
  return VEvent.defaultPrevented
}

describe('FUseAutosave', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('saves only the last value, once the delay passes after the last change', async () => {
    const VSave = vi.fn(async (_VValue: string) => {})
    const { result: VResult } = renderHook(() => FUseAutosave({ save: VSave }))

    act(() => VResult.current.schedule('a'))
    expect(VResult.current.status).toBe('unsaved')
    await act(() => vi.advanceTimersByTimeAsync(VAutosaveDelayMs - 100))
    act(() => VResult.current.schedule('ab'))
    await act(() => vi.advanceTimersByTimeAsync(VAutosaveDelayMs - 100))
    expect(VSave).not.toHaveBeenCalled()

    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(VSave).toHaveBeenCalledExactlyOnceWith('ab')
    expect(VResult.current.status).toBe('saved')
  })

  it('saves right away on flush', async () => {
    const VSave = vi.fn(async (_VValue: string) => {})
    const { result: VResult } = renderHook(() => FUseAutosave({ save: VSave }))

    act(() => VResult.current.schedule('a'))
    await act(() => VResult.current.flush())

    expect(VSave).toHaveBeenCalledExactlyOnceWith('a')
    await act(() => vi.advanceTimersByTimeAsync(VAutosaveDelayMs))
    expect(VSave).toHaveBeenCalledTimes(1)
  })

  it('runs one save at a time and sends the change made meanwhile when it ends', async () => {
    const VFirst: { resolve: () => void } = { resolve: () => {} }
    const VFirstSave = new Promise<void>((VResolve) => {
      VFirst.resolve = VResolve
    })
    const VSave = vi.fn((_VValue: string) =>
      VSave.mock.calls.length === 1 ? VFirstSave : Promise.resolve(),
    )
    const { result: VResult } = renderHook(() => FUseAutosave({ save: VSave }))

    act(() => VResult.current.schedule('a'))
    act(() => void VResult.current.flush())
    expect(VResult.current.status).toBe('saving')

    act(() => VResult.current.schedule('ab'))
    act(() => void VResult.current.flush())
    expect(VSave).toHaveBeenCalledTimes(1)

    await act(async () => VFirst.resolve())
    expect(VSave).toHaveBeenCalledTimes(2)
    expect(VSave).toHaveBeenLastCalledWith('ab')
    expect(VResult.current.status).toBe('saved')
  })

  it('keeps a failed value and saves it again on retry', async () => {
    const VSave = vi.fn(async (_VValue: string) => {})
    VSave.mockRejectedValueOnce(new Error('offline'))
    const { result: VResult } = renderHook(() => FUseAutosave({ save: VSave }))

    act(() => VResult.current.schedule('a'))
    await act(() => VResult.current.flush())
    expect(VResult.current.status).toBe('error')

    await act(() => VResult.current.flush())
    expect(VSave).toHaveBeenCalledTimes(2)
    expect(VSave).toHaveBeenLastCalledWith('a')
    expect(VResult.current.status).toBe('saved')
  })

  it('warns before closing the page only while a change is not saved', async () => {
    const VSave = vi.fn(async (_VValue: string) => {})
    const { result: VResult } = renderHook(() => FUseAutosave({ save: VSave }))

    expect(FCloseAttempt()).toBe(false)
    act(() => VResult.current.schedule('a'))
    expect(FCloseAttempt()).toBe(true)
    await act(() => VResult.current.flush())
    expect(FCloseAttempt()).toBe(false)
  })

  it('saves what is pending when it unmounts', () => {
    const VSave = vi.fn(async (_VValue: string) => {})
    const { result: VResult, unmount: FUnmount } = renderHook(() => FUseAutosave({ save: VSave }))

    act(() => VResult.current.schedule('a'))
    FUnmount()

    expect(VSave).toHaveBeenCalledExactlyOnceWith('a')
  })
})
