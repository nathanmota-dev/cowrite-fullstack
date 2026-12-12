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
      toast.success('Você saiu do documento.')
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
    onClose()
  }

  return (
    <ConfirmDialog
      open={document !== null}
      title={`Sair de “${FDocumentTitle(document?.title ?? '')}”?`}
      description="Você perde o acesso. Para voltar, o dono precisa convidar você de novo."
      confirmLabel="Sair do documento"
      pending={leaveDocument.isPending}
      onConfirm={confirm}
      onClose={onClose}
    />
  )
}
