import type { TDocumentResponse } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { AppHeader } from '@/features/app/app-header'
import { DeleteDocumentDialog } from './delete-document-dialog'
import { FDocumentTitle, FRelativeTime } from './document-format'
import { FUseCreateDocument, FUseDocuments, VDocumentsPageSize } from './document-queries'
import { FDocumentErrorMessage } from './documents-error'
import { RenameDocumentDialog } from './rename-document-dialog'

/**
 * `/home`: the documents the person owns, most recently changed first.
 */
export function DocumentsPage() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const documents = FUseDocuments(page)
  const createDocument = FUseCreateDocument()
  const [renaming, setRenaming] = useState<TDocumentResponse | null>(null)
  const [deleting, setDeleting] = useState<TDocumentResponse | null>(null)

  async function create() {
    try {
      const VDocument = await createDocument.mutateAsync()
      await navigate({ to: '/docs/$documentId', params: { documentId: VDocument.id } })
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
  }

  // Deleting the last document of a page leaves it empty: go back one page.
  useEffect(() => {
    if (page > 1 && documents.data?.items.length === 0) setPage(page - 1)
  }, [page, documents.data])

  const VTotalPages = Math.max(1, Math.ceil((documents.data?.total ?? 0) / VDocumentsPageSize))

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader>
        <Button onClick={create} disabled={createDocument.isPending}>
          {createDocument.isPending ? <Spinner /> : <PlusIcon data-icon="inline-start" />}
          Novo documento
        </Button>
      </AppHeader>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Meus documentos</h1>

        {documents.isPending ? (
          <DocumentsSkeleton />
        ) : documents.isError ? (
          <Empty className="flex-none border py-12">
            <EmptyHeader>
              <EmptyTitle>Não foi possível carregar seus documentos</EmptyTitle>
              <EmptyDescription>{FDocumentErrorMessage(documents.error)}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" onClick={() => documents.refetch()}>
                Tentar de novo
              </Button>
            </EmptyContent>
          </Empty>
        ) : documents.data.items.length === 0 ? (
          <Empty className="flex-none border py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileTextIcon />
              </EmptyMedia>
              <EmptyTitle>Nenhum documento ainda</EmptyTitle>
              <EmptyDescription>
                Crie o primeiro e chame o time para escrever junto.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={create} disabled={createDocument.isPending}>
                <PlusIcon data-icon="inline-start" />
                Criar documento
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {documents.data.items.map((VDocument) => (
                <DocumentRow
                  key={VDocument.id}
                  document={VDocument}
                  onRename={() => setRenaming(VDocument)}
                  onDelete={() => setDeleting(VDocument)}
                />
              ))}
            </ul>
            {VTotalPages > 1 && (
              <nav aria-label="Páginas" className="flex items-center justify-end gap-2">
                <span className="text-sm text-muted-foreground">
                  Página {page} de {VTotalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Página anterior"
                  disabled={page <= 1}
                  onClick={() => setPage((VPage) => VPage - 1)}
                >
                  <ChevronLeftIcon />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Próxima página"
                  disabled={page >= VTotalPages}
                  onClick={() => setPage((VPage) => VPage + 1)}
                >
                  <ChevronRightIcon />
                </Button>
              </nav>
            )}
          </>
        )}
      </main>
      <RenameDocumentDialog document={renaming} onClose={() => setRenaming(null)} />
      <DeleteDocumentDialog document={deleting} onClose={() => setDeleting(null)} />
    </div>
  )
}

interface IDocumentRowProps {
  document: TDocumentResponse
  onRename: () => void
  onDelete: () => void
}

function DocumentRow({ document, onRename, onDelete }: IDocumentRowProps) {
  const VTitle = FDocumentTitle(document.title)
  return (
    <li className="flex items-center gap-2 pr-2 transition-colors hover:bg-muted/50">
      <Link
        to="/docs/$documentId"
        params={{ documentId: document.id }}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <FileTextIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span
          className={
            document.title.trim() ? 'truncate font-medium' : 'truncate text-muted-foreground'
          }
        >
          {VTitle}
        </span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          Editado {FRelativeTime(document.updatedAt)}
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${VTitle}`}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onRename}>
            <PencilIcon />
            Renomear
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2Icon />
            Apagar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

function DocumentsSkeleton() {
  return (
    <div
      className="divide-y rounded-xl border"
      role="status"
      aria-busy="true"
      aria-label="Carregando documentos"
    >
      {[0, 1, 2].map((VIndex) => (
        <div key={VIndex} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-4" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="ml-auto h-3 w-24" />
        </div>
      ))}
    </div>
  )
}
