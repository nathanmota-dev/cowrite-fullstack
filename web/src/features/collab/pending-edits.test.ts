import { afterEach, expect, it } from 'vitest'
import { CPendingEdits, FWarnBeforeUnload } from './pending-edits'

const VEdit = new Uint8Array([0, 2, 1, 0])
const VStepTwo = new Uint8Array([0, 1, 1, 0])
const VStepOne = new Uint8Array([0, 0, 1, 0])
const VStops: (() => void)[] = []

afterEach(() => {
  for (const FStop of VStops.splice(0)) FStop()
})

/** Whether closing the page now asks for confirmation. */
function FAsks(): boolean {
  const VEvent = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(VEvent)
  return VEvent.defaultPrevented
}

it('keeps an edit made offline pending until the client answers a sync', () => {
  const VPending = new CPendingEdits()
  VPending.MRecord(VEdit, true, true)
  expect(VPending.MHasUnsent()).toBe(false)

  VPending.MRecord(VEdit, true, false)
  VPending.MRecord(VStepOne, false, true)
  VPending.MRecord(VStepTwo, false, false)
  expect(VPending.MHasUnsent()).toBe(true)

  VPending.MRecord(VStepTwo, false, true)
  expect(VPending.MHasUnsent()).toBe(false)
})

it('asks before closing the page while there are pending edits', () => {
  let VHasPending = true
  VStops.push(FWarnBeforeUnload(() => VHasPending))
  expect(FAsks()).toBe(true)
  VHasPending = false
  expect(FAsks()).toBe(false)
})

it('stops asking once removed', () => {
  const FStop = FWarnBeforeUnload(() => true)
  FStop()
  expect(FAsks()).toBe(false)
})
