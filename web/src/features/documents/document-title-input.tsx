import {
  type TDocumentResponse,
  type TUpdateDocumentRequest,
  VUpdateDocumentRequestSchema,
} from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FieldError } from '@/components/ui/field'
import { FUseRenameDocument } from './document-queries'
import { FDocumentErrorMessage } from './documents-error'

interface IDocumentTitleInputProps {
  document: TDocumentResponse
  /** Token of the share link the person entered by. */
  linkToken?: string
}

/**
 * The document title as an inline field: saves on Enter or when it loses focus, only when the
 * title changed. For people with the editor role or higher.
 */
export function DocumentTitleInput({ document, linkToken }: IDocumentTitleInputProps) {
  const renameDocument = FUseRenameDocument(linkToken)
  const form = useForm<TUpdateDocumentRequest>({
    resolver: zodResolver(VUpdateDocumentRequestSchema),
    defaultValues: { title: document.title },
  })

  useEffect(() => {
    form.reset({ title: document.title })
  }, [document.title, form])

  async function onSubmit(VValues: TUpdateDocumentRequest) {
    if (VValues.title === document.title) return
    try {
      await renameDocument.mutateAsync({ id: document.id, ...VValues })
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
      form.reset({ title: document.title })
    }
  }

  const save = form.handleSubmit(onSubmit)

  return (
    <form onSubmit={save} noValidate>
      <Controller
        name="title"
        control={form.control}
        render={({ field, fieldState }) => (
          <div className="grid gap-1">
            <input
              {...field}
              onBlur={() => {
                field.onBlur()
                void save()
              }}
              aria-label="Título do documento"
              aria-invalid={fieldState.invalid}
              autoComplete="off"
              placeholder="Sem título"
              className="w-full rounded-md bg-transparent font-heading text-4xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground/60 focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:ring-3 aria-invalid:ring-destructive/40"
            />
            <FieldError errors={[fieldState.error]} />
          </div>
        )}
      />
    </form>
  )
}
