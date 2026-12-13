import type { TUserResponse } from '@cowrite/contracts'
import { Link } from '@tanstack/react-router'
import { SearchIcon, UsersIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Pagination } from '@/components/pagination'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AppHeader } from '@/features/app/app-header'
import { FFormatDate, FUserName, VUserRoleLabels } from './user-format'
import { FUseUsers, type IUsersFilters, VUsersPageSize } from './user-queries'
import { FUserErrorMessage } from './users-error'

const VSearchDelayMs = 300

interface IUsersPageProps {
  currentUserId: string
  filters: IUsersFilters
  onFiltersChange: (VFilters: IUsersFilters) => void
}

/**
 * `/admin/users`: every account, or every guest, with a search. Each row opens the user.
 */
export function UsersPage({ currentUserId, filters, onFiltersChange }: IUsersPageProps) {
  const users = FUseUsers(filters)
  const VTotalPages = Math.max(1, Math.ceil((users.data?.total ?? 0) / VUsersPageSize))

  // A page past the end (an old URL, or the last user of it was deleted): go to the last one.
  const VIsPastEnd = !users.isPlaceholderData && users.isSuccess && filters.page > VTotalPages
  useEffect(() => {
    if (VIsPastEnd) onFiltersChange({ ...filters, page: VTotalPages })
  }, [VIsPastEnd, VTotalPages, filters, onFiltersChange])

  return (
    <div className="flex min-h-svh flex-col">
      <AppHeader isAdmin />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Usuários</h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={filters.type}
            onValueChange={(VType) =>
              onFiltersChange({ ...filters, type: VType as IUsersFilters['type'], page: 1 })
            }
          >
            <TabsList aria-label="Tipo de usuário">
              <TabsTrigger value="account" className="px-3">
                Contas
              </TabsTrigger>
              <TabsTrigger value="guest" className="px-3">
                Convidados
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <SearchInput
            value={filters.search}
            onChange={(VSearch) => onFiltersChange({ ...filters, search: VSearch, page: 1 })}
          />
        </div>

        {users.isPending ? (
          <UsersSkeleton />
        ) : users.isError ? (
          <Empty className="flex-none border py-12">
            <EmptyHeader>
              <EmptyTitle>Não foi possível carregar os usuários</EmptyTitle>
              <EmptyDescription>{FUserErrorMessage(users.error)}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" onClick={() => users.refetch()}>
                Tentar de novo
              </Button>
            </EmptyContent>
          </Empty>
        ) : users.data.items.length === 0 ? (
          <Empty className="flex-none border py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>
                {filters.type === 'guest' ? 'Nenhum convidado' : 'Nenhum usuário'}
              </EmptyTitle>
              <EmptyDescription>
                {filters.search
                  ? `Nada encontrado para “${filters.search}”.`
                  : 'Quem abre um link de compartilhamento sem conta aparece aqui.'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {users.data.items.map((VUser) => (
                <UserRow key={VUser.id} user={VUser} isCurrent={VUser.id === currentUserId} />
              ))}
            </ul>
            <Pagination
              page={filters.page}
              totalPages={VTotalPages}
              onPageChange={(VPage) => onFiltersChange({ ...filters, page: VPage })}
            />
          </>
        )}
      </main>
    </div>
  )
}

/** Search field that reports the text only after the person stops typing. */
function SearchInput({ value, onChange }: { value: string; onChange: (VValue: string) => void }) {
  const [text, setText] = useState(value)
  const reported = useRef(value)
  const report = useRef(onChange)
  report.current = onChange

  // The value changed outside of this field, such as by a link: show it.
  useEffect(() => {
    if (value === reported.current) return
    reported.current = value
    setText(value)
  }, [value])

  useEffect(() => {
    const VTimer = setTimeout(() => {
      const VSearch = text.trim()
      if (VSearch === reported.current) return
      reported.current = VSearch
      report.current(VSearch)
    }, VSearchDelayMs)
    return () => clearTimeout(VTimer)
  }, [text])

  return (
    <InputGroup className="sm:max-w-64">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label="Buscar por nome ou email"
        placeholder="Buscar por nome ou email"
        autoComplete="off"
        maxLength={254}
        value={text}
        onChange={(VEvent) => setText(VEvent.target.value)}
      />
    </InputGroup>
  )
}

function UserRow({ user, isCurrent }: { user: TUserResponse; isCurrent: boolean }) {
  return (
    <li className="transition-colors hover:bg-muted/50">
      <Link
        to="/admin/users/$userId"
        params={{ userId: user.id }}
        className="flex items-center gap-3 rounded-lg px-4 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1">
          <span
            className={
              user.name.trim()
                ? 'block truncate font-medium'
                : 'block truncate text-muted-foreground'
            }
          >
            {FUserName(user.name)}
            {isCurrent && <span className="text-muted-foreground"> (você)</span>}
          </span>
          {!user.isAnonymous && (
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          )}
        </span>
        {!user.isAnonymous && !user.emailVerified && (
          <Badge variant="outline">Não confirmado</Badge>
        )}
        {user.role === 'admin' && <Badge variant="secondary">{VUserRoleLabels.admin}</Badge>}
        <span className="shrink-0 text-xs text-muted-foreground max-sm:hidden">
          Desde {FFormatDate(user.createdAt)}
        </span>
      </Link>
    </li>
  )
}

function UsersSkeleton() {
  return (
    <div
      className="divide-y rounded-xl border"
      role="status"
      aria-busy="true"
      aria-label="Carregando usuários"
    >
      {[0, 1, 2].map((VIndex) => (
        <div key={VIndex} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="ml-auto h-3 w-24" />
        </div>
      ))}
    </div>
  )
}
