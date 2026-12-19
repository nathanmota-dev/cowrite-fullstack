import type { TUserSessionResponse } from '@cowrite/contracts'
import { MonitorIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
  const sessions = FUseUserSessions(userId)
  const revokeSessions = FUseRevokeUserSessions(userId)
  const [confirming, setConfirming] = useState<TUserSessionResponse | 'all' | null>(null)

  const VCanRevokeAll = sessions.data?.some((VSession) => !VSession.isCurrent) ?? false

  async function confirm() {
    if (!confirming) return
    try {
      await revokeSessions.mutateAsync(confirming === 'all' ? undefined : confirming.id)
      toast.success(confirming === 'all' ? t('sessions_revoked') : t('session_revoked'))
    } catch (VError) {
      toast.error(FUserErrorMessage(VError))
    }
    setConfirming(null)
  }

  return (
    <section aria-labelledby="user-sessions" className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 id="user-sessions" className="font-heading text-lg font-semibold">
          {t('active_sessions')}
        </h2>
        {VCanRevokeAll && (
          <Button variant="outline" size="sm" onClick={() => setConfirming('all')}>
            {isSelf ? t('revoke_other_sessions') : t('revoke_all_sessions')}
          </Button>
        )}
      </div>

      {sessions.isPending ? (
        <div role="status" aria-busy="true" aria-label={t('loading_sessions')}>
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : sessions.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
          <p>{FUserErrorMessage(sessions.error)}</p>
          <Button variant="outline" size="sm" onClick={() => sessions.refetch()}>
            {t('try_again')}
          </Button>
        </div>
      ) : sessions.data.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          {t('no_active_sessions_right_now')}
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
                    {VSession.ipAddress && `IP ${VSession.ipAddress} · `}
                    {t('signed_in')} {FRelativeTime(VSession.createdAt)} {t('renewed')}{' '}
                    {FRelativeTime(VSession.updatedAt)}
                  </p>
                </div>
                {VSession.isCurrent ? (
                  <Badge variant="secondary">{t('current_session')}</Badge>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('revoke_session_on', { v1: VDevice })}
                    onClick={() => setConfirming(VSession)}
                  >
                    {t('revoke')}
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
            ? t('revoke_this_session')
            : isSelf
              ? t('revoke_other_sessions_2')
              : t('revoke_all_sessions_2')
        }
        description={
          isSelf
            ? t('access_ends_immediately_your_current_session')
            : t('access_ends_immediately_and_this_person')
        }
        confirmLabel={t('revoke')}
        pending={revokeSessions.isPending}
        onConfirm={confirm}
        onClose={() => setConfirming(null)}
      />
    </section>
  )
}
