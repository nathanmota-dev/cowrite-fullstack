import { expect, it, vi } from 'vitest'
import { FSync, VSendBatchMs } from './sync'

it('exchanges offline changes in both directions on reconnect', () => {
  let VOnline = true
  const VA: ReturnType<typeof FSync> = FSync((VFrame) => {
    if (VOnline) VB.receive(VFrame, true)
  })
  const VB = FSync((VFrame) => {
    if (VOnline) VA.receive(VFrame, true)
  })
  VA.doc.getText().insert(0, 'hello')
  expect(VB.doc.getText().toString()).toBe('hello')
  VOnline = false
  VA.doc.getText().insert(5, ' a')
  VB.doc.getText().insert(5, ' b')
  VOnline = true
  VA.start()
  VB.start()
  expect(VA.doc.getText().toString()).toMatch(/^hello (a b|b a)$/)
  expect(VB.doc.getText().toString()).toBe(VA.doc.getText().toString())
  VA.destroy()
  VB.destroy()
})

it('sends the first edit at once and the next ones together, at most once per batch', () => {
  vi.useFakeTimers()
  const VFrames: Uint8Array[] = []
  const VA = FSync((VFrame) => VFrames.push(VFrame))
  const VB = FSync(() => {})

  VA.doc.getText().insert(0, 'a')
  expect(VFrames).toHaveLength(1)
  for (const VChar of 'bcdef') VA.doc.getText().insert(VA.doc.getText().length, VChar)
  expect(VFrames).toHaveLength(1)
  expect(VA.hasQueued()).toBe(true)

  vi.advanceTimersByTime(VSendBatchMs)
  expect(VFrames).toHaveLength(2)
  expect(VA.hasQueued()).toBe(false)
  for (const VFrame of VFrames) VB.receive(VFrame, true)
  expect(VB.doc.getText().toString()).toBe('abcdef')

  // A pause empties the batch: the next edit goes right away again.
  vi.advanceTimersByTime(VSendBatchMs)
  VA.doc.getText().insert(0, '!')
  expect(VFrames).toHaveLength(3)
  VA.destroy()
  VB.destroy()
  vi.useRealTimers()
})

it('sends the queued edits at once when asked', () => {
  const VFrames: Uint8Array[] = []
  const VA = FSync((VFrame) => VFrames.push(VFrame))
  VA.doc.getText().insert(0, 'a')
  VA.doc.getText().insert(1, 'b')
  VA.flush()
  expect(VFrames).toHaveLength(2)
  VA.destroy()
})
