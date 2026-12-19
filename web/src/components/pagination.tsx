import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

interface IPaginationProps {
  page: number
  totalPages: number
  onPageChange: (VPage: number) => void
}

/** Previous and next buttons of a paginated list. Renders nothing when there is one page. */
export function Pagination({ page, totalPages, onPageChange }: IPaginationProps) {
  const { t } = useTranslation()
  if (totalPages <= 1) return null
  return (
    <nav aria-label={t('pages')} className="flex items-center justify-end gap-2">
      <span className="text-sm text-muted-foreground">{t('page_of', { page, totalPages })}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('previous_page')}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('next_page')}
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRightIcon />
      </Button>
    </nav>
  )
}
