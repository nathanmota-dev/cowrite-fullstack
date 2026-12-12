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
import { GuestBanner, type IGuest } from '@/features/sharing/guest-banner'
import { RoleBadge } from '@/features/sharing/role-badge'
import { ShareDialog } from '@/features/sharing/share-dialog'
import { CApiError } from '@/lib/api-client'
import { DeleteDocumentDialog } from './delete-document-dialog'
import { FDocumentTitle } from './document-format'
import { FUseDocument } from './document-queries'
import { DocumentTitleInput } from './document-title-input'
import { FDocumentErrorMessage } from './documents-error'
import { DocumentEditor } from './editor/document-editor'

interface IDocumentPageProps {
  documentId: string
  /** Token of the share link in the URL. */
  linkToken?: string
  /** Set when the person has no account and entered by the link. */
  guest?: IGuest
}

/**
 * `/docs/$documentId`: the document's title and its editor, read-only below the editor role.
 * The actions follow the person's role; the API enforces it.
 */
export function DocumentPage({ documentId, linkToken, guest }: IDocumentPageProps) {
  const navigate = useNavigate()
  const document = FUseDocument({ documentId, linkToken })
  const [deleting, setDeleting] = useState(false)

  const [sharing, setSharing] = useState(false)

  const VIsOwner = document.data ? FHasMinRole(document.data.role, 'owner') : false

  const VIsMissing =
    document.error instanceof CApiError && document.error.VCode === 'DocumentNotFound'

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader isGuest={guest !== undefined}>
        {VIsOwner && (
          <>
            <Button variant="ghost" onClick={() => setDeleting(true)}>
              <Trash2Icon data-icon="inline-start" />
              <span className="max-sm:sr-only">Apagar</span>
            </Button>
            <Button onClick={() => setSharing(true)}>
              <UserPlusIcon data-icon="inline-start" />
              Compartilhar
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

        {document.isPending ? (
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
        ) : document.isError ? (
          <Empty className="flex-none border py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileQuestionIcon />
              </EmptyMedia>
              <EmptyTitle>
                {VIsMissing ? 'Documento não encontrado' : 'Não foi possível abrir o documento'}
              </EmptyTitle>
              <EmptyDescription>
                {linkToken && VIsMissing
                  ? 'O link pode ter expirado ou sido revogado. Peça um novo para quem compartilhou.'
                  : FDocumentErrorMessage(document.error)}
              </EmptyDescription>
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
        ) : (
          <>
            <div className="grid justify-items-start gap-3 *:first:w-full">
              {FHasMinRole(document.data.role, 'editor') ? (
                <DocumentTitleInput document={document.data} linkToken={linkToken} />
              ) : (
                <h1 className="font-heading text-4xl font-semibold tracking-tight break-words">
                  {FDocumentTitle(document.data.title)}
                </h1>
              )}
              <RoleBadge role={document.data.role} />
            </div>
            <DocumentEditor
              documentId={documentId}
              linkToken={linkToken}
              editable={FHasMinRole(document.data.role, 'editor')}
            />
          </>
        )}
      </main>
      {VIsOwner && document.data && (
        <ShareDialog document={document.data} open={sharing} onClose={() => setSharing(false)} />
      )}
      <DeleteDocumentDialog
        document={deleting && document.data ? document.data : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate({ to: '/home' })}
      />
    </div>
  )
}
