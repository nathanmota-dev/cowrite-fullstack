import type { TDocumentResponse } from '@cowrite/contracts'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { FDocumentTitle } from '@/features/documents/document-format'
import { ShareLinksSection } from './share-links-section'
import { ShareMembersSection } from './share-members-section'

interface IShareDialogProps {
  document: TDocumentResponse
  open: boolean
  onClose: () => void
}

/**
 * Where the owner shares a document: invites by email and links. The content unmounts when the
 * dialog closes, so the URL of a new link is not kept.
 */
export function ShareDialog({ document, open, onClose }: IShareDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={(VOpen) => !VOpen && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] grid-cols-[minmax(0,1fr)] gap-5 overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-8 break-words">
            {t('share_named', { name: FDocumentTitle(document.title) })}
          </DialogTitle>
          <DialogDescription>{t('invite_someone_with_an_account_or')}</DialogDescription>
        </DialogHeader>
        <ShareMembersSection documentId={document.id} />
        <Separator />
        <ShareLinksSection documentId={document.id} />
      </DialogContent>
    </Dialog>
  )
}
