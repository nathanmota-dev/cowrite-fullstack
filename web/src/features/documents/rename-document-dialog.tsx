import {
  type TDocumentResponse,
  type TUpdateDocumentRequest,
  VUpdateDocumentRequestSchema,
} from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { FUseRenameDocument } from './document-queries'
import { FDocumentErrorMessage } from './documents-error'

interface IRenameDocumentDialogProps {
  /** The document to rename; `null` keeps the dialog closed. */
  document: TDocumentResponse | null
  onClose: () => void
}

export function RenameDocumentDialog({ document, onClose }: IRenameDocumentDialogProps) {
  const renameDocument = FUseRenameDocument()
  const form = useForm<TUpdateDocumentRequest>({
    resolver: zodResolver(VUpdateDocumentRequestSchema),
    defaultValues: { title: '' },
  })

  useEffect(() => {
    if (document) form.reset({ title: document.title })
  }, [document, form])

  async function onSubmit(VValues: TUpdateDocumentRequest) {
    if (!document) return
    try {
      await renameDocument.mutateAsync({ id: document.id, ...VValues })
      onClose()
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
  }

  return (
    <Dialog open={document !== null} onOpenChange={(VOpen) => !VOpen && onClose()}>
      <DialogContent>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Renomear documento</DialogTitle>
            <DialogDescription>Deixe em branco para ficar sem título.</DialogDescription>
          </DialogHeader>
          <Controller
            name="title"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="rename-document-title">Título</FieldLabel>
                <Input
                  {...field}
                  id="rename-document-title"
                  autoComplete="off"
                  placeholder="Sem título"
                  aria-invalid={fieldState.invalid}
                  className="h-9"
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
