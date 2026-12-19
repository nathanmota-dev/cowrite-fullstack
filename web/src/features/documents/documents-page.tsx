import { FHasMinRole, type TDocumentResponse } from '@cowrite/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  EllipsisIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UserMinusIcon,
  UsersIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Pagination } from '@/components/pagination'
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
import { CApiError } from '@/lib/api-client'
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
  /** Shows the link to the admin area. */
  isAdmin?: boolean
  /** Open tab: the documents I own or the ones I was invited to. */
  scope: TDocumentsScope
  onScopeChange: (VScope: TDocumentsScope) => void
}

/**
 * `/home`: the documents the person owns and the ones shared with them, in two tabs.
 */
export function DocumentsPage({ userId, isAdmin, scope, onScopeChange }: IDocumentsPageProps) {
  const { t } = useTranslation()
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
      <AppHeader isAdmin={isAdmin} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6 lg:max-w-4xl">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 sm:gap-x-3">
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            {t('documents')}
          </h1>
          <Button
            className="ml-auto max-sm:px-2 max-sm:text-xs"
            onClick={create}
            disabled={createDocument.isPending}
          >
            {createDocument.isPending ? <Spinner /> : <PlusIcon data-icon="inline-start" />}
            {t('new_document')}
          </Button>
        </div>
        <Tabs
          value={scope}
          onValueChange={(VValue) => onScopeChange(VValue as TDocumentsScope)}
          className="gap-4"
        >
          <TabsList aria-label={t('documents')} data-scope={scope} className="document-tabs-list">
            <TabsTrigger
              value="owned"
              className="px-2 max-[374px]:px-0.5 max-[374px]:text-xs sm:px-3"
            >
              {t('my_documents')}
            </TabsTrigger>
            <TabsTrigger
              value="shared"
              className="px-2 max-[374px]:px-0.5 max-[374px]:text-xs sm:px-3"
            >
              {t('shared_with_me')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="owned" forceMount hidden={scope !== 'owned'}>
            <DocumentsList
              scope="owned"
              active={scope === 'owned'}
              userId={userId}
              empty={
                <Empty className="flex-none border py-12">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FileTextIcon />
                    </EmptyMedia>
                    <EmptyTitle>{t('no_documents_yet')}</EmptyTitle>
                    <EmptyDescription>
                      {t('create_your_first_document_and_invite')}
                    </EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button onClick={create} disabled={createDocument.isPending}>
                      <PlusIcon data-icon="inline-start" />
                      {t('create_document')}
                    </Button>
                  </EmptyContent>
                </Empty>
              }
            />
          </TabsContent>
          <TabsContent value="shared" forceMount hidden={scope !== 'shared'}>
            <DocumentsList
              scope="shared"
              active={scope === 'shared'}
              userId={userId}
              empty={
                <Empty className="flex-none border py-12">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <UsersIcon />
                    </EmptyMedia>
                    <EmptyTitle>{t('nothing_shared_with_you_yet')}</EmptyTitle>
                    <EmptyDescription>{t('when_someone_invites_you_by_email')}</EmptyDescription>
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
  active: boolean
  userId: string
  /** Shown when the list has no document. */
  empty: ReactNode
}

/** One tab: a page of documents, most recently changed first, with the actions of each. */
function DocumentsList({ scope, active, userId, empty }: IDocumentsListProps) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const documents = FUseDocuments({ scope, page, enabled: active })
  const [renaming, setRenaming] = useState<TDocumentResponse | null>(null)
  const [deleting, setDeleting] = useState<TDocumentResponse | null>(null)
  const [leaving, setLeaving] = useState<TDocumentResponse | null>(null)

  useEffect(() => {
    if (active) return
    setRenaming(null)
    setDeleting(null)
    setLeaving(null)
  }, [active])

  const VAccessDenied =
    documents.error instanceof CApiError && [401, 403].includes(documents.error.VStatus)
  const VData = VAccessDenied ? undefined : documents.data

  // Removing the last document of a page leaves it empty: go back one page.
  useEffect(() => {
    if (page > 1 && VData?.items.length === 0) setPage(page - 1)
  }, [page, VData])

  const VTotalPages = Math.max(1, Math.ceil((VData?.total ?? 0) / VDocumentsPageSize))

  return (
    <div className="grid gap-6">
      {!VData && !documents.isError ? (
        active && <DocumentsSkeleton />
      ) : !VData ? (
        <Empty className="flex-none border py-12">
          <EmptyHeader>
            <EmptyTitle>{t('could_not_load_your_documents')}</EmptyTitle>
            <EmptyDescription>{FDocumentErrorMessage(documents.error)}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => documents.refetch()}>
              {t('try_again')}
            </Button>
          </EmptyContent>
        </Empty>
      ) : VData.items.length === 0 ? (
        empty
      ) : (
        <>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {VData.items.map((VDocument) => (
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
          <Pagination page={page} totalPages={VTotalPages} onPageChange={setPage} />
        </>
      )}
      <RenameDocumentDialog document={active ? renaming : null} onClose={() => setRenaming(null)} />
      <DeleteDocumentDialog document={active ? deleting : null} onClose={() => setDeleting(null)} />
      <LeaveDocumentDialog
        document={active ? leaving : null}
        userId={userId}
        onClose={() => setLeaving(null)}
      />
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
  const { t } = useTranslation()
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
              {t('by')} {document.ownerName || t('someone_without_a_name')}
            </span>
          )}
        </span>
        {scope === 'shared' && <RoleBadge role={document.role} />}
        <span className="shrink-0 text-xs text-muted-foreground max-sm:hidden">
          {t('edited')} {FRelativeTime(document.updatedAt)}
        </span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t('actions_for', { v1: VTitle })}>
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-max">
          {FHasMinRole(document.role, 'editor') && (
            <DropdownMenuItem onSelect={onRename}>
              <PencilIcon />
              {t('rename')}
            </DropdownMenuItem>
          )}
          {scope === 'owned' ? (
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              {t('delete_2')}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onSelect={onLeave}>
              <UserMinusIcon />
              {t('remove_my_access')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

function DocumentsSkeleton() {
  const { t } = useTranslation()
  return (
    <div
      className="divide-y rounded-xl border motion-reduce:[&_[data-slot=skeleton]]:animate-none"
      role="status"
      aria-busy="true"
      aria-label={t('loading_documents')}
    >
      {[0, 1, 2].map((VIndex) => (
        <div key={VIndex} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-4 shrink-0" />
          <Skeleton className="h-4 w-1/2 max-w-48" />
          <Skeleton className="ml-auto h-3 w-24 max-sm:hidden" />
          <Skeleton className="ml-auto h-4 w-6 shrink-0 sm:ml-0" />
        </div>
      ))}
    </div>
  )
}
