import {
  type TDocumentMemberResponse,
  type TInviteMemberRequest,
  type TShareRole,
  VInviteMemberRequestSchema,
} from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { XIcon } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { FDocumentErrorMessage, FMemberErrorMessage } from '@/features/documents/documents-error'
import { RoleSelect } from './role-select'
import { SectionError } from './section-error'
import { VRoleLabels } from './share-roles'
import {
  FUseInviteMember,
  FUseMembers,
  FUseRemoveMember,
  FUseUpdateMember,
} from './sharing-queries'

export function ShareMembersSection({ documentId }: { documentId: string }) {
  const { t } = useTranslation()
  const members = FUseMembers(documentId)

  return (
    <section aria-labelledby="share-members-title" className="grid grid-cols-1 gap-3">
      <h3 id="share-members-title" className="text-sm font-medium">
        {t('people')}
      </h3>
      <InviteForm documentId={documentId} />
      {members.isPending ? (
        <Skeleton className="h-10 w-full" role="status" aria-label={t('loading_people')} />
      ) : members.isError ? (
        <SectionError error={members.error} onRetry={() => members.refetch()} />
      ) : members.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('no_one_has_been_invited_yet')}</p>
      ) : (
        <ul aria-label={t('people_with_access')} className="divide-y rounded-lg border">
          {members.data.map((VMember) => (
            <MemberRow key={VMember.userId} documentId={documentId} member={VMember} />
          ))}
        </ul>
      )}
    </section>
  )
}

function InviteForm({ documentId }: { documentId: string }) {
  const { t } = useTranslation()
  const inviteMember = FUseInviteMember(documentId)
  const form = useForm<TInviteMemberRequest>({
    resolver: zodResolver(VInviteMemberRequestSchema),
    defaultValues: { email: '', role: 'viewer' },
  })

  async function onSubmit(VValues: TInviteMemberRequest) {
    try {
      const VMember = await inviteMember.mutateAsync(VValues)
      toast.success(
        t('now_has_access_as', {
          v1: VMember.name || VMember.email,
          v2: t(VRoleLabels[VMember.role]).toLowerCase(),
        }),
      )
      form.reset({ email: '', role: VValues.role })
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <div className="flex flex-wrap items-start gap-2">
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid} className="min-w-48 flex-1">
              <FieldLabel htmlFor="invite-email" className="sr-only">
                {t('persons_email')}
              </FieldLabel>
              <Input
                {...field}
                id="invite-email"
                type="email"
                autoComplete="off"
                placeholder={t('personcompanycom')}
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          name="role"
          control={form.control}
          render={({ field }) => (
            <RoleSelect
              value={field.value}
              onChange={field.onChange}
              label={t('invitation_role')}
              className="w-36"
            />
          )}
        />
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          {t('invite')}
        </Button>
      </div>
    </form>
  )
}

interface IMemberRowProps {
  documentId: string
  member: TDocumentMemberResponse
}

function MemberRow({ documentId, member }: IMemberRowProps) {
  const { t } = useTranslation()
  const updateMember = FUseUpdateMember(documentId)
  const removeMember = FUseRemoveMember(documentId)
  const VName = member.name || member.email
  const VPending = updateMember.isPending || removeMember.isPending

  async function changeRole(VRole: TShareRole) {
    try {
      await updateMember.mutateAsync({ userId: member.userId, role: VRole })
      toast.success(t('is_now', { v1: VName, v2: t(VRoleLabels[VRole]).toLowerCase() }))
    } catch (VError) {
      toast.error(FMemberErrorMessage(VError))
    }
  }

  async function remove() {
    try {
      await removeMember.mutateAsync(member.userId)
      toast.success(t('is_no_longer_a_member_of', { v1: VName }))
    } catch (VError) {
      toast.error(FMemberErrorMessage(VError))
    }
  }

  return (
    <li className="flex items-center gap-2 py-2 pr-2 pl-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{VName}</p>
        {member.name && <p className="truncate text-xs text-muted-foreground">{member.email}</p>}
      </div>
      <RoleSelect
        value={updateMember.isPending ? updateMember.variables.role : member.role}
        onChange={changeRole}
        label={t('role_for', { v1: VName })}
        disabled={VPending}
        className="w-32 sm:w-36"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('remove', { v1: VName })}
        disabled={VPending}
        onClick={remove}
      >
        {removeMember.isPending ? <Spinner /> : <XIcon />}
      </Button>
    </li>
  )
}
