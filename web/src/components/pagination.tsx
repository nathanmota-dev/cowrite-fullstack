import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface IPaginationProps {
  page: number
  totalPages: number
  onPageChange: (VPage: number) => void
}

/** Previous and next buttons of a paginated list. Renders nothing when there is one page. */
export function Pagination({ page, totalPages, onPageChange }: IPaginationProps) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Páginas" className="flex items-center justify-end gap-2">
      <span className="text-sm text-muted-foreground">
        Página {page} de {totalPages}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Página anterior"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label="Próxima página"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRightIcon />
      </Button>
    </nav>
  )
}
