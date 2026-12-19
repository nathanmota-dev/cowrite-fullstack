import type { TDocumentResponse } from '@cowrite/contracts'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
  const leaveDocument = FUseLeaveDocument()

  async function confirm() {
    if (!document) return
    try {
      await leaveDocument.mutateAsync({ documentId: document.id, userId })
      toast.success(t('your_access_through_the_invitation_was'))
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
    onClose()
  }

  return (
    <ConfirmDialog
      open={document !== null}
      title={t('remove_your_access_to', { v1: FDocumentTitle(document?.title ?? '') })}
      description={t('the_document_will_disappear_from_shared')}
      confirmLabel={t('remove_access')}
      pending={leaveDocument.isPending}
      onConfirm={confirm}
      onClose={onClose}
    />
  )
}
