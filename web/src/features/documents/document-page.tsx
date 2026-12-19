import { FHasMinRole } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, FileQuestionIcon, Trash2Icon, UserPlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { AppHeader } from '@/features/app/app-header'
import { ConnectionStatus } from '@/features/collab/connection-status'
import { PresenceAvatars } from '@/features/collab/presence-avatars'
import { FUseCollab, type TDocumentSaveState } from '@/features/collab/use-collab'
import { GuestBanner, type IGuest } from '@/features/sharing/guest-banner'
import { RoleBadge } from '@/features/sharing/role-badge'
import { ShareDialog } from '@/features/sharing/share-dialog'
import { CApiError } from '@/lib/api-client'
import { DeleteDocumentDialog } from './delete-document-dialog'
import { FDocumentTitle } from './document-format'
import { FUseDocument } from './document-queries'
import { DocumentTitleInput } from './document-title-input'
import { FDocumentErrorMessage, FIsAccessError } from './documents-error'
import { DocumentEditor, DocumentEditorSkeleton } from './editor/document-editor'

interface IDocumentPageProps {
  documentId: string
  /** Who is looking, account or guest. */
  userId: string
  /** Token of the share link in the URL. */
  linkToken?: string
  /** Set when the person has no account and entered by the link. */
  guest?: IGuest
}

/**
 * `/docs/$documentId`: the document's title and its editor, read-only below the editor role.
 * The actions follow the person's role; the API enforces it.
 */
export function DocumentPage({ documentId, userId, linkToken, guest }: IDocumentPageProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const query = FUseDocument({ documentId, linkToken })
  const [deleting, setDeleting] = useState(false)

  const [sharing, setSharing] = useState(false)
  const [titleSaveState, setTitleSaveState] = useState<TDocumentSaveState>('saved')

  // A refetch that fails for another reason, such as the API restarting, keeps the document on
  // screen: an error in its place would take the editor away with what was not saved yet.
  const { users, revoked, connection, saveState, sync } = FUseCollab({
    documentId,
    linkToken,
    enabled: !!query.data && !FIsAccessError(query.error),
  })
  const document = revoked || FIsAccessError(query.error) ? undefined : query.data

  const VIsOwner = document ? FHasMinRole(document.role, 'owner') : false
  const VCanEdit = document ? FHasMinRole(document.role, 'editor') : false

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader isGuest={guest !== undefined}>
        {document && <PresenceAvatars users={users} currentUserId={userId} />}
      </AppHeader>
      {guest && <GuestBanner guest={guest} />}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-8 pb-16 sm:px-6 sm:pt-10 lg:max-w-4xl lg:pb-20">
        {!guest && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/home">
                <ArrowLeftIcon data-icon="inline-start" />
                {t('my_documents')}
              </Link>
            </Button>
            {VIsOwner && (
              <div className="ml-auto flex items-center gap-2">
                <Button variant="ghost" onClick={() => setDeleting(true)}>
                  <Trash2Icon data-icon="inline-start" />
                  <span className="max-sm:sr-only">{t('delete_2')}</span>
                </Button>
                <Button onClick={() => setSharing(true)}>
                  <UserPlusIcon data-icon="inline-start" />
                  <span className="max-sm:sr-only">{t('share')}</span>
                </Button>
              </div>
            )}
          </div>
        )}

        {query.isPending ? (
          <div className="grid gap-6">
            <div className="grid gap-3" aria-hidden="true">
              <Skeleton className="h-13 w-1/2 max-w-80 sm:h-14 motion-reduce:animate-none" />
              <Skeleton className="h-5 w-14 rounded-full motion-reduce:animate-none" />
            </div>
            <DocumentEditorSkeleton label={t('loading_document')} />
          </div>
        ) : !document ? (
          <DocumentUnavailable
            error={query.error}
            revoked={revoked}
            guest={guest}
            linkToken={linkToken}
          />
        ) : (
          <>
            <div className="grid min-w-0 grid-cols-1 gap-3">
              {VCanEdit ? (
                <DocumentTitleInput
                  document={document}
                  linkToken={linkToken}
                  onSaveStateChange={setTitleSaveState}
                />
              ) : (
                <h1 className="font-heading text-4xl font-semibold tracking-tight break-words">
                  {FDocumentTitle(document.title)}
                </h1>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <RoleBadge role={document.role} />
                {sync.doc && <ConnectionStatus state={connection} editable={VCanEdit} />}
              </div>
            </div>
            <DocumentEditor
              {...sync}
              editable={VCanEdit}
              saveState={
                titleSaveState === 'unsaved' || saveState === 'saved' ? titleSaveState : saveState
              }
            />
          </>
        )}
      </main>
      {VIsOwner && document && (
        <ShareDialog document={document} open={sharing} onClose={() => setSharing(false)} />
      )}
      <DeleteDocumentDialog
        document={deleting && document ? document : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate({ to: '/home' })}
      />
    </div>
  )
}

function DocumentUnavailable({
  error,
  revoked,
  guest,
  linkToken,
}: Pick<IDocumentPageProps, 'guest' | 'linkToken'> & { error: unknown; revoked: boolean }) {
  const { t } = useTranslation()
  const VIsMissing = error instanceof CApiError && error.VCode === 'DocumentNotFound'

  return (
    <Empty className="flex-none border py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestionIcon />
        </EmptyMedia>
        <EmptyTitle>
          {revoked
            ? t('your_access_to_this_document_was')
            : VIsMissing
              ? t('document_not_found')
              : t('could_not_open_the_document')}
        </EmptyTitle>
        {!revoked && (
          <EmptyDescription>
            {linkToken && VIsMissing
              ? t('the_link_may_have_expired_or')
              : FDocumentErrorMessage(error)}
          </EmptyDescription>
        )}
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" asChild>
          {guest ? (
            <Link to="/auth/login">{t('sign_in_with_an_account')}</Link>
          ) : (
            <Link to="/home">{t('back_to_my_documents')}</Link>
          )}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
