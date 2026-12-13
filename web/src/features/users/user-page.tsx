import type { TUserDetailResponse, TUserRole } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, Trash2Icon, UserXIcon } from 'lucide-react'
import { useState } from 'react'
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
            Usuários
          </Link>
        </Button>
        {user.isPending ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Carregando usuário"
            className="grid gap-4"
          >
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
                {VIsMissing ? 'Usuário não encontrado' : 'Não foi possível abrir o usuário'}
              </EmptyTitle>
              <EmptyDescription>
                {VIsMissing ? 'Ele pode ter sido apagado.' : FUserErrorMessage(user.error)}
              </EmptyDescription>
            </EmptyHeader>
            {!VIsMissing && (
              <EmptyContent>
                <Button variant="outline" onClick={() => user.refetch()}>
                  Tentar de novo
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
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 break-words font-heading text-3xl font-semibold tracking-tight">
            {FUserName(user.name)}
          </h1>
          {isSelf && <Badge variant="outline">Você</Badge>}
          {user.isAnonymous && <Badge variant="outline">Convidado</Badge>}
          {!user.isAnonymous && !user.emailVerified && (
            <Badge variant="outline">Email não confirmado</Badge>
          )}
        </div>
        <p className="break-words text-sm text-muted-foreground">
          {!user.isAnonymous && `${user.email} · `}Desde {FFormatDate(user.createdAt)}
        </p>
      </div>

      {!user.isAnonymous && (
        <section aria-label="Dados" className="grid gap-6 rounded-xl border p-4 sm:p-6">
          <UserNameForm user={user} />
          <UserRoleField user={user} isSelf={isSelf} />
        </section>
      )}

      <UserSessionsSection userId={user.id} isSelf={isSelf} />

      <section className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 p-4 sm:p-6">
        <h2 className="font-heading text-lg font-semibold">Apagar usuário</h2>
        <p className="text-sm text-muted-foreground">
          {isSelf
            ? 'Você não pode apagar o seu próprio usuário.'
            : 'Apaga a conta, as sessões e os documentos da pessoa. Não dá para desfazer.'}
        </p>
        <Button variant="destructive" disabled={isSelf} onClick={() => setDeleting(true)}>
          <Trash2Icon data-icon="inline-start" />
          Apagar usuário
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
  const updateUser = FUseUpdateUser(user.id)
  const [pendingRole, setPendingRole] = useState<TUserRole | null>(null)
  const VName = user.name.trim() || user.email

  async function confirm() {
    if (!pendingRole) return
    try {
      await updateUser.mutateAsync({ role: pendingRole })
      toast.success('Papel alterado.')
      setPendingRole(null)
    } catch (VError) {
      toast.error(FUserErrorMessage(VError))
    }
  }

  return (
    <Field data-disabled={isSelf}>
      <FieldLabel htmlFor="user-role">Papel</FieldLabel>
      <Select
        value={user.role}
        disabled={isSelf}
        onValueChange={(VRole) => setPendingRole(VRole as TUserRole)}
      >
        <SelectTrigger id="user-role" className="sm:max-w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="user">{VUserRoleLabels.user}</SelectItem>
          <SelectItem value="admin">{VUserRoleLabels.admin}</SelectItem>
        </SelectContent>
      </Select>
      <FieldDescription>
        {isSelf
          ? 'Você não pode mudar o seu próprio papel. Peça a outro administrador.'
          : 'Administradores veem, editam e apagam todos os usuários.'}
      </FieldDescription>
      <ConfirmDialog
        open={pendingRole !== null}
        title={
          pendingRole === 'admin'
            ? `Tornar ${VName} administrador?`
            : `Tirar ${VName} da administração?`
        }
        description={
          pendingRole === 'admin'
            ? 'A pessoa vai poder ver, editar e apagar todos os usuários, e encerrar sessões.'
            : 'A pessoa perde o acesso à área de usuários na hora. Os documentos dela não mudam.'
        }
        confirmLabel={pendingRole === 'admin' ? 'Tornar administrador' : 'Tirar da administração'}
        pending={updateUser.isPending}
        onConfirm={confirm}
        onClose={() => setPendingRole(null)}
      />
    </Field>
  )
}
