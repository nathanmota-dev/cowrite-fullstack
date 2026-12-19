import type { TDocumentResponse } from '@cowrite/contracts'
import { toast } from 'sonner'
import { FDocumentTitle } from '@/features/documents/document-format'
import { FDocumentErrorMessage } from '@/features/documents/documents-error'
import { ConfirmDialog } from './confirm-dialog'
import { FUseLeaveDocument } from './sharing-queries'

interface ILeaveDocumentDialogProps {
  /** The document to leave; `null` keeps the dialog closed. */
  document: TDocumentResponse | null
  userId: string
  onClose: () => void
}

export function LeaveDocumentDialog({ document, userId, onClose }: ILeaveDocumentDialogProps) {
  const leaveDocument = FUseLeaveDocument()

  async function confirm() {
    if (!document) return
    try {
      await leaveDocument.mutateAsync({ documentId: document.id, userId })
      toast.success('Seu acesso pelo convite foi removido.')
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
    onClose()
  }

  return (
    <ConfirmDialog
      open={document !== null}
      title={`Remover seu acesso a “${FDocumentTitle(document?.title ?? '')}”?`}
      description="O documento sairá da lista “Compartilhados comigo”. O dono pode convidar você novamente."
      confirmLabel="Remover acesso"
      pending={leaveDocument.isPending}
      onConfirm={confirm}
      onClose={onClose}
    />
  )
}
