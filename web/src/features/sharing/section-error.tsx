import { Button } from '@/components/ui/button'
import { FDocumentErrorMessage } from '@/features/documents/documents-error'

/** A list of the share dialog that failed to load. */
export function SectionError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground">{FDocumentErrorMessage(error)}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}
