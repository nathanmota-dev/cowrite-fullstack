import type { TUserSessionResponse } from '@cowrite/contracts'
import { MonitorIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FRelativeTime } from '@/features/documents/document-format'
import { ConfirmDialog } from '@/features/sharing/confirm-dialog'
import { FDeviceName } from './user-format'
import { FUseRevokeUserSessions, FUseUserSessions } from './user-queries'
import { FUserErrorMessage } from './users-error'

/** Where the user is signed in, with the actions to sign them out. */
export function UserSessionsSection({ userId, isSelf }: { userId: string; isSelf: boolean }) {
  const sessions = FUseUserSessions(userId)
  const revokeSessions = FUseRevokeUserSessions(userId)
  const [confirming, setConfirming] = useState<TUserSessionResponse | 'all' | null>(null)

  const VCanRevokeAll = sessions.data?.some((VSession) => !VSession.isCurrent) ?? false

  async function confirm() {
    if (!confirming) return
    try {
      await revokeSessions.mutateAsync(confirming === 'all' ? undefined : confirming.id)
      toast.success(confirming === 'all' ? 'Sessões encerradas.' : 'Sessão encerrada.')
    } catch (VError) {
      toast.error(FUserErrorMessage(VError))
    }
    setConfirming(null)
  }

  return (
    <section aria-labelledby="user-sessions" className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 id="user-sessions" className="font-heading text-lg font-semibold">
          Sessões ativas
        </h2>
        {VCanRevokeAll && (
          <Button variant="outline" size="sm" onClick={() => setConfirming('all')}>
            {isSelf ? 'Revogar as outras' : 'Revogar todas'}
          </Button>
        )}
      </div>

      {sessions.isPending ? (
        <div role="status" aria-busy="true" aria-label="Carregando sessões">
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : sessions.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
          <p>{FUserErrorMessage(sessions.error)}</p>
          <Button variant="outline" size="sm" onClick={() => sessions.refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : sessions.data.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          Nenhuma sessão ativa no momento.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {sessions.data.map((VSession) => {
            const VDevice = FDeviceName(VSession.userAgent)
            return (
              <li key={VSession.id} className="flex items-center gap-3 px-4 py-3">
                <MonitorIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={VSession.userAgent ?? undefined}>
                    {VDevice}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {VSession.ipAddress && `IP ${VSession.ipAddress} · `}Entrou{' '}
                    {FRelativeTime(VSession.createdAt)} · Renovada{' '}
                    {FRelativeTime(VSession.updatedAt)}
                  </p>
                </div>
                {VSession.isCurrent ? (
                  <Badge variant="secondary">Sessão atual</Badge>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Revogar a sessão ${VDevice}`}
                    onClick={() => setConfirming(VSession)}
                  >
                    Revogar
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirming !== null}
        title={
          confirming !== 'all'
            ? 'Revogar esta sessão?'
            : isSelf
              ? 'Revogar as outras sessões?'
              : 'Revogar todas as sessões?'
        }
        description={
          isSelf
            ? 'O acesso cai na hora. A sessão que você está usando agora continua.'
            : 'O acesso cai na hora, mas a pessoa pode entrar de novo com a conta dela.'
        }
        confirmLabel="Revogar"
        pending={revokeSessions.isPending}
        onConfirm={confirm}
        onClose={() => setConfirming(null)}
      />
    </section>
  )
}
