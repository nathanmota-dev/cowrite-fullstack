import { expect, it } from 'vitest'
import { FSync } from './sync'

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
  VA.doc.destroy()
  VB.doc.destroy()
})
