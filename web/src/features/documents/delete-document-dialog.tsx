import type { TDocumentResponse } from '@cowrite/contracts'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Spinner } from '@/components/ui/spinner'
import { FDocumentTitle } from './document-format'
import { FUseDeleteDocument } from './document-queries'
import { FDocumentErrorMessage } from './documents-error'

interface IDeleteDocumentDialogProps {
  /** The document to delete; `null` keeps the dialog closed. */
  document: TDocumentResponse | null
  onClose: () => void
  /** Called after the API deleted the document. */
  onDeleted?: () => void
}

export function DeleteDocumentDialog({ document, onClose, onDeleted }: IDeleteDocumentDialogProps) {
  const { t } = useTranslation()
  const deleteDocument = FUseDeleteDocument()

  async function confirm(VEvent: React.MouseEvent) {
    // Keep the dialog open while the request runs; it closes on success.
    VEvent.preventDefault()
    if (!document) return
    try {
      await deleteDocument.mutateAsync(document.id)
      toast.success(t('document_deleted'))
      onClose()
      onDeleted?.()
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
  }

  return (
    <AlertDialog open={document !== null} onOpenChange={(VOpen) => !VOpen && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('delete_named', { name: FDocumentTitle(document?.title ?? '') })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('this_deletes_the_document_for_everyone')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={confirm}
            disabled={deleteDocument.isPending}
          >
            {deleteDocument.isPending && <Spinner />}
            {t('delete_2')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
