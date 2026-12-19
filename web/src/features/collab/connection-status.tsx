import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import type { TConnectionState } from './use-collab'

/**
 * How long a drop must last before showing a connection notice.
 */
export const VStatusDelayMs = 2_000

const VLabels = {
  reconnecting: 'Reconectando…',
  offline: 'Offline',
}

const VWaiting = 'bg-muted-foreground animate-pulse motion-reduce:animate-none'
const VDots = {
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
}

/** Connection notices, announced by screen readers when they appear. */
export function ConnectionStatus({ state, editable }: IConnectionStatusProps) {
  const shown = useSteadyState(state)
  return (
    <span
      role="status"
      aria-label="Conexão"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground empty:sr-only"
    >
      {(shown === 'reconnecting' || shown === 'offline') && (
        <>
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', VDots[shown])} />
          {shown === 'offline' && editable
            ? 'Offline · suas edições serão enviadas quando a conexão voltar'
            : VLabels[shown]}
        </>
      )}
    </span>
  )
}
