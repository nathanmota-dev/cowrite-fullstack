import { FHasMinRole, type TDocumentResponse } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FileTextIcon,
  LogOutIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AppHeader } from '@/features/app/app-header'
import { LeaveDocumentDialog } from '@/features/sharing/leave-document-dialog'
import { RoleBadge } from '@/features/sharing/role-badge'
import { DeleteDocumentDialog } from './delete-document-dialog'
import { FDocumentTitle, FRelativeTime } from './document-format'
import {
  FUseCreateDocument,
  FUseDocuments,
  type TDocumentsScope,
  VDocumentsPageSize,
} from './document-queries'
import { FDocumentErrorMessage } from './documents-error'
import { RenameDocumentDialog } from './rename-document-dialog'

interface IDocumentsPageProps {
  userId: string
  /** Open tab: the documents I own or the ones I was invited to. */
  scope: TDocumentsScope
  onScopeChange: (VScope: TDocumentsScope) => void
}

/**
 * `/home`: the documents the person owns and the ones shared with them, in two tabs.
 */
export function DocumentsPage({ userId, scope, onScopeChange }: IDocumentsPageProps) {
  const navigate = useNavigate()
  const createDocument = FUseCreateDocument()

  async function create() {
    try {
      const VDocument = await createDocument.mutateAsync()
      await navigate({ to: '/docs/$documentId', params: { documentId: VDocument.id } })
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader>
        <Button onClick={create} disabled={createDocument.isPending}>
          {createDocument.isPending ? <Spinner /> : <PlusIcon data-icon="inline-start" />}
          Novo documento
        </Button>
      </AppHeader>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Documentos</h1>
        <Tabs
          value={scope}
          onValueChange={(VValue) => onScopeChange(VValue as TDocumentsScope)}
          className="gap-4"
        >
          <TabsList>
            <TabsTrigger value="owned" className="px-2 sm:px-3">
              Meus documentos
            </TabsTrigger>
            <TabsTrigger value="shared" className="px-2 sm:px-3">
              Compartilhados comigo
            </TabsTrigger>
          </TabsList>
          <TabsContent value="owned">
            <DocumentsList
              scope="owned"
              userId={userId}
              empty={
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
              }
            />
          </TabsContent>
          <TabsContent value="shared">
            <DocumentsList
              scope="shared"
              userId={userId}
              empty={
                <Empty className="flex-none border py-12">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <UsersIcon />
                    </EmptyMedia>
                    <EmptyTitle>Nada compartilhado com você</EmptyTitle>
                    <EmptyDescription>
                      Quando alguém convidar você pelo email, o documento aparece aqui. Documentos
                      abertos por link não entram na lista.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              }
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

interface IDocumentsListProps {
  scope: TDocumentsScope
  userId: string
  /** Shown when the list has no document. */
  empty: ReactNode
}

/** One tab: a page of documents, most recently changed first, with the actions of each. */
function DocumentsList({ scope, userId, empty }: IDocumentsListProps) {
  const [page, setPage] = useState(1)
  const documents = FUseDocuments({ scope, page })
  const [renaming, setRenaming] = useState<TDocumentResponse | null>(null)
  const [deleting, setDeleting] = useState<TDocumentResponse | null>(null)
  const [leaving, setLeaving] = useState<TDocumentResponse | null>(null)

  // Removing the last document of a page leaves it empty: go back one page.
  useEffect(() => {
    if (page > 1 && documents.data?.items.length === 0) setPage(page - 1)
  }, [page, documents.data])

  const VTotalPages = Math.max(1, Math.ceil((documents.data?.total ?? 0) / VDocumentsPageSize))

  return (
    <div className="grid gap-6">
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
        empty
      ) : (
        <>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {documents.data.items.map((VDocument) => (
              <DocumentRow
                key={VDocument.id}
                document={VDocument}
                scope={scope}
                onRename={() => setRenaming(VDocument)}
                onDelete={() => setDeleting(VDocument)}
                onLeave={() => setLeaving(VDocument)}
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
      <RenameDocumentDialog document={renaming} onClose={() => setRenaming(null)} />
      <DeleteDocumentDialog document={deleting} onClose={() => setDeleting(null)} />
      <LeaveDocumentDialog document={leaving} userId={userId} onClose={() => setLeaving(null)} />
    </div>
  )
}

interface IDocumentRowProps {
  document: TDocumentResponse
  scope: TDocumentsScope
  onRename: () => void
  onDelete: () => void
  onLeave: () => void
}

function DocumentRow({ document, scope, onRename, onDelete, onLeave }: IDocumentRowProps) {
  const VTitle = FDocumentTitle(document.title)
  return (
    <li className="flex items-center gap-2 pr-2 transition-colors hover:bg-muted/50">
      <Link
        to="/docs/$documentId"
        params={{ documentId: document.id }}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <FileTextIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1">
          <span
            className={
              document.title.trim()
                ? 'block truncate font-medium'
                : 'block truncate text-muted-foreground'
            }
          >
            {VTitle}
          </span>
          {scope === 'shared' && (
            <span className="block truncate text-xs text-muted-foreground">
              De {document.ownerName || 'alguém sem nome'}
            </span>
          )}
        </span>
        {scope === 'shared' && <RoleBadge role={document.role} />}
        <span className="shrink-0 text-xs text-muted-foreground max-sm:hidden">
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
          {FHasMinRole(document.role, 'editor') && (
            <DropdownMenuItem onSelect={onRename}>
              <PencilIcon />
              Renomear
            </DropdownMenuItem>
          )}
          {scope === 'owned' ? (
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Apagar
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onSelect={onLeave}>
              <LogOutIcon />
              Sair do documento
            </DropdownMenuItem>
          )}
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
