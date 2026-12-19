import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ConnectionStatus, VStatusDelayMs } from './connection-status'
import type { TConnectionState } from './use-collab'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function FRender(VState: TConnectionState, VEditable = true) {
  const VView = render(<ConnectionStatus state={VState} editable={VEditable} />)
  return {
    set: (VNext: TConnectionState) =>
      VView.rerender(<ConnectionStatus state={VNext} editable={VEditable} />),
  }
}

it.each([
  ['connecting', 'Conectando…'],
  ['connected', 'Conectado'],
  ['reconnecting', 'Reconectando…'],
  ['offline', 'Offline'],
] as const)('shows %s as "%s", for screen readers too', (VState, VText) => {
  FRender(VState)
  expect(screen.getByRole('status')).toHaveTextContent(VText)
})

it('does not blink on a short drop', () => {
  const VView = FRender('connected')
  VView.set('reconnecting')
  act(() => vi.advanceTimersByTime(VStatusDelayMs - 1))
  VView.set('connected')
  act(() => vi.advanceTimersByTime(VStatusDelayMs))
  expect(screen.getByRole('status')).toHaveTextContent('Conectado')
})

it('shows a drop that lasts, and the return right away', () => {
  const VView = FRender('connected')
  VView.set('offline')
  expect(screen.getByRole('status')).toHaveTextContent('Conectado')
  act(() => vi.advanceTimersByTime(VStatusDelayMs))
  expect(screen.getByRole('status')).toHaveTextContent('Offline')
  VView.set('connected')
  expect(screen.getByRole('status')).toHaveTextContent('Conectado')
})

it('tells who edits, and only them, that the edits go up when the connection returns', () => {
  FRender('offline')
  expect(screen.getByRole('status')).toHaveTextContent(
    'suas edições serão enviadas quando a conexão voltar',
  )
})

it('shows only "Offline" to who reads', () => {
  FRender('offline', false)
  expect(screen.getByRole('status')).toHaveTextContent(/^Offline$/)
})
