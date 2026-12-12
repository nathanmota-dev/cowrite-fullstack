import { FHasMinRole } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, FileQuestionIcon, Trash2Icon } from 'lucide-react'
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
import { CApiError } from '@/lib/api-client'
import { DeleteDocumentDialog } from './delete-document-dialog'
import { FDocumentTitle } from './document-format'
import { FUseDocument } from './document-queries'
import { DocumentTitleInput } from './document-title-input'
import { FDocumentErrorMessage } from './documents-error'

/**
 * `/docs/$documentId`: the document's title and, once collaboration exists, its editor.
 */
export function DocumentPage({ documentId }: { documentId: string }) {
  const navigate = useNavigate()
  const document = FUseDocument(documentId)
  const [deleting, setDeleting] = useState(false)

  const VCanDelete = document.data ? FHasMinRole(document.data.role, 'owner') : false

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader>
        {VCanDelete && (
          <Button variant="ghost" onClick={() => setDeleting(true)}>
            <Trash2Icon data-icon="inline-start" />
            Apagar
          </Button>
        )}
      </AppHeader>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
        <Button variant="ghost" size="sm" asChild className="self-start">
          <Link to="/home">
            <ArrowLeftIcon data-icon="inline-start" />
            Meus documentos
          </Link>
        </Button>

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
                {document.error instanceof CApiError && document.error.VCode === 'DocumentNotFound'
                  ? 'Documento não encontrado'
                  : 'Não foi possível abrir o documento'}
              </EmptyTitle>
              <EmptyDescription>{FDocumentErrorMessage(document.error)}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" asChild>
                <Link to="/home">Voltar para meus documentos</Link>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            {FHasMinRole(document.data.role, 'editor') ? (
              <DocumentTitleInput document={document.data} />
            ) : (
              <h1 className="font-heading text-4xl font-semibold tracking-tight">
                {FDocumentTitle(document.data.title)}
              </h1>
            )}
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              O editor chega com a colaboração em tempo real.
            </div>
          </>
        )}
      </main>
      <DeleteDocumentDialog
        document={deleting && document.data ? document.data : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate({ to: '/home' })}
      />
    </div>
  )
}
