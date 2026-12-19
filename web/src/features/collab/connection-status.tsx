import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import type { TConnectionState } from './use-collab'

/**
 * How long a drop must last before the indicator shows it. A reconnection within this time
 * leaves "Conectado" on screen, without blinking.
 */
export const VStatusDelayMs = 2_000

const VLabels: Record<TConnectionState, string> = {
  connecting: 'Conectando…',
  connected: 'Conectado',
  reconnecting: 'Reconectando…',
  offline: 'Offline',
}

const VWaiting = 'bg-muted-foreground animate-pulse motion-reduce:animate-none'
const VDots: Record<TConnectionState, string> = {
  connecting: VWaiting,
  connected: 'bg-brand',
  reconnecting: VWaiting,
  offline: 'bg-destructive',
}

/** The state shown: a change to `connected` right away, any other after `VStatusDelayMs`. */
function useSteadyState(state: TConnectionState): TConnectionState {
  const [shown, setShown] = useState(state)
  useEffect(() => {
    if (state === 'connected' || shown !== 'connected') {
      setShown(state)
      return
    }
    const timer = setTimeout(() => setShown(state), VStatusDelayMs)
    return () => clearTimeout(timer)
  }, [state, shown])
  return shown
}

interface IConnectionStatusProps {
  state: TConnectionState
  /** Whether the person edits: offline, the text says the edits go up on return. */
  editable: boolean
  className?: string
}

/** Connection state, announced by screen readers when it changes. */
export function ConnectionStatus({ state, editable, className }: IConnectionStatusProps) {
  const shown = useSteadyState(state)
  return (
    <span
      role="status"
      className={cn('inline-flex items-center gap-1.5 text-sm text-muted-foreground', className)}
    >
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', VDots[shown])} />
      {VLabels[shown]}
      {shown === 'offline' && editable && (
        <span className="max-sm:sr-only">
          {' '}
          · suas edições serão enviadas quando a conexão voltar
        </span>
      )}
    </span>
  )
}
