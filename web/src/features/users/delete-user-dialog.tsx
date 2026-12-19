import type { TUserDetailResponse } from '@cowrite/contracts'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { FUserName } from './user-format'
import { FUseDeleteUser } from './user-queries'
import { FUserErrorMessage } from './users-error'

interface IDeleteUserDialogProps {
  user: TUserDetailResponse
  open: boolean
  onClose: () => void
  /** Called after the API deleted the user. */
  onDeleted: () => void
}

function FDocumentsWarning(VCount: number): string {
  const { t } = useTranslation()
  if (VCount === 0) return t('this_person_does_not_own_any')
  if (VCount === 1) return t('one_of_their_documents_will_also')
  return t('of_their_documents_will_also_be', { v1: VCount })
}

/**
 * Deletes a user for good. Typing the email confirms it; a guest, who has no real email, only
 * needs the button.
 */
export function DeleteUserDialog({ user, open, onClose, onDeleted }: IDeleteUserDialogProps) {
  const { t } = useTranslation()
  const deleteUser = FUseDeleteUser(user.id)
  const [typedEmail, setTypedEmail] = useState('')
  // `isPending` arrives only on the next render, too late for a quick second click.
  const submitting = useRef(false)

  useEffect(() => {
    if (open) setTypedEmail('')
  }, [open])

  const VIsConfirmed =
    user.isAnonymous || typedEmail.trim().toLowerCase() === user.email.toLowerCase()

  async function onSubmit(VEvent: React.FormEvent) {
    VEvent.preventDefault()
    if (!VIsConfirmed || submitting.current) return
    submitting.current = true
    try {
      await deleteUser.mutateAsync()
      toast.success(t('user_deleted'))
      onDeleted()
    } catch (VError) {
      toast.error(FUserErrorMessage(VError))
    } finally {
      submitting.current = false
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(VOpen) => !VOpen && onClose()}>
      <AlertDialogContent>
        <form onSubmit={onSubmit} className="grid gap-4">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('delete_named', { name: FUserName(user.name) })}</AlertDialogTitle>
            <AlertDialogDescription>
              {FDocumentsWarning(user.ownedDocumentsCount)} {t('this_cannot_be_undone')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!user.isAnonymous && (
            <Field>
              <FieldLabel htmlFor="delete-user-email" className="block break-words">
                {t('type_email_to_confirm', { email: user.email })}
              </FieldLabel>
              <Input
                id="delete-user-email"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={typedEmail}
                onChange={(VEvent) => setTypedEmail(VEvent.target.value)}
                className="h-9"
              />
            </Field>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{t('cancel')}</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={!VIsConfirmed || deleteUser.isPending}
            >
              {deleteUser.isPending && <Spinner />}
              {t('delete_user')}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
