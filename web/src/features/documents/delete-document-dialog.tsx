import type { TDocumentResponse } from '@cowrite/contracts'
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
  const deleteDocument = FUseDeleteDocument()

  async function confirm(VEvent: React.MouseEvent) {
    // Keep the dialog open while the request runs; it closes on success.
    VEvent.preventDefault()
    if (!document) return
    try {
      await deleteDocument.mutateAsync(document.id)
      toast.success('Documento apagado.')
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
          <AlertDialogTitle>Apagar “{FDocumentTitle(document?.title ?? '')}”?</AlertDialogTitle>
          <AlertDialogDescription>
            O documento some para todo mundo e não dá para desfazer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={confirm}
            disabled={deleteDocument.isPending}
          >
            {deleteDocument.isPending && <Spinner />}
            Apagar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
