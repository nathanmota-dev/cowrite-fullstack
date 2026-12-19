import type { TUserDetailResponse, TUserRole } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, Trash2Icon, UserXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { AppHeader } from '@/features/app/app-header'
import { ConfirmDialog } from '@/features/sharing/confirm-dialog'
import { CApiError } from '@/lib/api-client'
import { DeleteUserDialog } from './delete-user-dialog'
import { FFormatDate, FUserName, VUserRoleLabels } from './user-format'
import { UserNameForm } from './user-name-form'
import { FUseUpdateUser, FUseUser } from './user-queries'
import { UserSessionsSection } from './user-sessions-section'
import { FUserErrorMessage } from './users-error'

interface IUserPageProps {
  userId: string
  currentUserId: string
}

/**
 * `/admin/users/$userId`: name, role, sessions and deletion of one user. What admins cannot do
 * to themselves shows up disabled, with the reason; the API enforces it.
 */
export function UserPage({ userId, currentUserId }: IUserPageProps) {
  const { t } = useTranslation()
  const user = FUseUser(userId)
  // A malformed id in the URL is, for the person, the same as a user that does not exist.
  const VIsMissing =
    user.error instanceof CApiError &&
    (user.error.VCode === 'UserNotFound' || user.error.VCode === 'InvalidParameters')

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader isAdmin />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
        <Button variant="ghost" size="sm" asChild className="self-start">
          <Link to="/admin/users">
            <ArrowLeftIcon data-icon="inline-start" />
            {t('users')}
          </Link>
        </Button>
        {user.isPending ? (
          <div role="status" aria-busy="true" aria-label={t('loading_user')} className="grid gap-4">
            <Skeleton className="h-9 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : user.isError ? (
          <Empty className="flex-none border py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UserXIcon />
              </EmptyMedia>
              <EmptyTitle>
                {VIsMissing ? t('user_not_found') : t('could_not_open_the_user')}
              </EmptyTitle>
              <EmptyDescription>
                {VIsMissing ? t('the_user_may_have_been_deleted') : FUserErrorMessage(user.error)}
              </EmptyDescription>
            </EmptyHeader>
            {!VIsMissing && (
              <EmptyContent>
                <Button variant="outline" onClick={() => user.refetch()}>
                  {t('try_again')}
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <UserDetails user={user.data} isSelf={userId === currentUserId} />
        )}
      </main>
    </div>
  )
}

function UserDetails({ user, isSelf }: { user: TUserDetailResponse; isSelf: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 break-words font-heading text-3xl font-semibold tracking-tight">
            {FUserName(user.name)}
          </h1>
          {isSelf && <Badge variant="outline">{t('you')}</Badge>}
          {user.isAnonymous && <Badge variant="outline">{t('guest')}</Badge>}
          {!user.isAnonymous && !user.emailVerified && (
            <Badge variant="outline">{t('unverified_email')}</Badge>
          )}
        </div>
        <p className="break-words text-sm text-muted-foreground">
          {!user.isAnonymous && `${user.email} · `}
          {t('since')} {FFormatDate(user.createdAt)}
        </p>
      </div>

      {!user.isAnonymous && (
        <section aria-label={t('details')} className="grid gap-6 rounded-xl border p-4 sm:p-6">
          <UserNameForm user={user} />
          <UserRoleField user={user} isSelf={isSelf} />
        </section>
      )}

      <UserSessionsSection userId={user.id} isSelf={isSelf} />

      <section className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 p-4 sm:p-6">
        <h2 className="font-heading text-lg font-semibold">{t('delete_user')}</h2>
        <p className="text-sm text-muted-foreground">
          {isSelf
            ? t('you_cannot_delete_your_own_account')
            : t('deletes_this_persons_account_sessions_and')}
        </p>
        <Button variant="destructive" disabled={isSelf} onClick={() => setDeleting(true)}>
          <Trash2Icon data-icon="inline-start" />
          {t('delete_user')}
        </Button>
      </section>

      <DeleteUserDialog
        user={user}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate({ to: '/admin/users', replace: true })}
      />
    </>
  )
}

/** The global role. A change asks for confirmation, because an admin sees and deletes everyone. */
function UserRoleField({ user, isSelf }: { user: TUserDetailResponse; isSelf: boolean }) {
  const { t } = useTranslation()
  const updateUser = FUseUpdateUser(user.id)
  const [pendingRole, setPendingRole] = useState<TUserRole | null>(null)
  const VName = user.name.trim() || user.email

  async function confirm() {
    if (!pendingRole) return
    try {
      await updateUser.mutateAsync({ role: pendingRole })
      toast.success(t('role_changed'))
      setPendingRole(null)
    } catch (VError) {
      toast.error(FUserErrorMessage(VError))
    }
  }

  return (
    <Field data-disabled={isSelf}>
      <FieldLabel htmlFor="user-role">{t('role')}</FieldLabel>
      <Select
        value={user.role}
        disabled={isSelf}
        onValueChange={(VRole) => setPendingRole(VRole as TUserRole)}
      >
        <SelectTrigger id="user-role" className="sm:max-w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="user">{t(VUserRoleLabels.user)}</SelectItem>
          <SelectItem value="admin">{t(VUserRoleLabels.admin)}</SelectItem>
        </SelectContent>
      </Select>
      <FieldDescription>
        {isSelf
          ? t('you_cannot_change_your_own_role')
          : t('administrators_can_view_edit_and_delete')}
      </FieldDescription>
      <ConfirmDialog
        open={pendingRole !== null}
        title={
          pendingRole === 'admin'
            ? t('make_an_administrator', { v1: VName })
            : t('remove_administrator_access_for', { v1: VName })
        }
        description={
          pendingRole === 'admin'
            ? t('this_person_will_be_able_to')
            : t('this_person_loses_access_to_user')
        }
        confirmLabel={
          pendingRole === 'admin' ? t('make_administrator') : t('remove_administrator_access')
        }
        pending={updateUser.isPending}
        onConfirm={confirm}
        onClose={() => setPendingRole(null)}
      />
    </Field>
  )
}
