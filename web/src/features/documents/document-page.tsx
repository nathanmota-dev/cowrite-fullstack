import { FHasMinRole } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, FileQuestionIcon, Trash2Icon, UserPlusIcon } from 'lucide-react'
import { useState } from 'react'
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
import { FUseCollab } from '@/features/collab/use-collab'
import { GuestBanner, type IGuest } from '@/features/sharing/guest-banner'
import { RoleBadge } from '@/features/sharing/role-badge'
import { ShareDialog } from '@/features/sharing/share-dialog'
import { CApiError } from '@/lib/api-client'
import { DeleteDocumentDialog } from './delete-document-dialog'
import { FDocumentTitle } from './document-format'
import { FUseDocument } from './document-queries'
import { DocumentTitleInput } from './document-title-input'
import { FDocumentErrorMessage, FIsAccessError } from './documents-error'
import { DocumentEditor } from './editor/document-editor'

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
  const navigate = useNavigate()
  const query = FUseDocument({ documentId, linkToken })
  const [deleting, setDeleting] = useState(false)

  const [sharing, setSharing] = useState(false)

  // A refetch that fails for another reason, such as the API restarting, keeps the document on
  // screen: an error in its place would take the editor away with what was not saved yet.
  const { users, revoked, connection, sync } = FUseCollab({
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
        <PresenceAvatars users={users} currentUserId={userId} />
        {VIsOwner && (
          <>
            <Button variant="ghost" onClick={() => setDeleting(true)}>
              <Trash2Icon data-icon="inline-start" />
              <span className="max-sm:sr-only">Apagar</span>
            </Button>
            <Button onClick={() => setSharing(true)}>
              <UserPlusIcon data-icon="inline-start" />
              <span className="max-sm:sr-only">Compartilhar</span>
            </Button>
          </>
        )}
      </AppHeader>
      {guest && <GuestBanner guest={guest} />}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
        {!guest && (
          <Button variant="ghost" size="sm" asChild className="self-start">
            <Link to="/home">
              <ArrowLeftIcon data-icon="inline-start" />
              Meus documentos
            </Link>
          </Button>
        )}

        {query.isPending ? (
          <div
            className="grid gap-4"
            role="status"
            aria-busy="true"
            aria-label="Carregando documento"
          >
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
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
            <div className="grid justify-items-start gap-3 *:first:w-full">
              {VCanEdit ? (
                <DocumentTitleInput document={document} linkToken={linkToken} />
              ) : (
                <h1 className="font-heading text-4xl font-semibold tracking-tight break-words">
                  {FDocumentTitle(document.title)}
                </h1>
              )}
              {/* Who only reads has no toolbar: the connection shows by the role. */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <RoleBadge role={document.role} />
                {!VCanEdit && <ConnectionStatus state={connection} editable={false} />}
              </div>
            </div>
            <DocumentEditor
              {...sync}
              editable={VCanEdit}
              status={<ConnectionStatus state={connection} editable />}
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
  const VIsMissing = error instanceof CApiError && error.VCode === 'DocumentNotFound'

  return (
    <Empty className="flex-none border py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileQuestionIcon />
        </EmptyMedia>
        <EmptyTitle>
          {revoked
            ? 'Seu acesso a este documento foi removido'
            : VIsMissing
              ? 'Documento não encontrado'
              : 'Não foi possível abrir o documento'}
        </EmptyTitle>
        {!revoked && (
          <EmptyDescription>
            {linkToken && VIsMissing
              ? 'O link pode ter expirado ou sido revogado. Peça um novo para quem compartilhou.'
              : FDocumentErrorMessage(error)}
          </EmptyDescription>
        )}
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" asChild>
          {guest ? (
            <Link to="/auth/login">Entrar com uma conta</Link>
          ) : (
            <Link to="/home">Voltar para meus documentos</Link>
          )}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
