import type { TUserDetailResponse } from '@cowrite/contracts'
import { useEffect, useRef, useState } from 'react'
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
  if (VCount === 0) return 'A pessoa não é dona de nenhum documento.'
  if (VCount === 1) return '1 documento dela também será apagado, para todo mundo que o acessa.'
  return `${VCount} documentos dela também serão apagados, para todo mundo que os acessa.`
}

/**
 * Deletes a user for good. Typing the email confirms it; a guest, who has no real email, only
 * needs the button.
 */
export function DeleteUserDialog({ user, open, onClose, onDeleted }: IDeleteUserDialogProps) {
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
      toast.success('Usuário apagado.')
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
            <AlertDialogTitle>Apagar “{FUserName(user.name)}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {FDocumentsWarning(user.ownedDocumentsCount)} Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!user.isAnonymous && (
            <Field>
              <FieldLabel htmlFor="delete-user-email" className="block break-words">
                Digite {user.email} para confirmar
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
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={!VIsConfirmed || deleteUser.isPending}
            >
              {deleteUser.isPending && <Spinner />}
              Apagar usuário
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
