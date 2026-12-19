import {
  type TDocumentResponse,
  type TUpdateDocumentRequest,
  VUpdateDocumentRequestSchema,
} from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { FieldError } from '@/components/ui/field'
import type { TDocumentSaveState } from '@/features/collab/use-collab'
import { FUseRenameDocument } from './document-queries'
import { FDocumentErrorMessage } from './documents-error'

interface IDocumentTitleInputProps {
  document: TDocumentResponse
  /** Token of the share link the person entered by. */
  linkToken?: string
  onSaveStateChange: (state: TDocumentSaveState) => void
}

/**
 * The document title as an inline field: saves on Enter or when it loses focus, only when the
 * title changed. For people with the editor role or higher.
 */
export function DocumentTitleInput({
  document,
  linkToken,
  onSaveStateChange,
}: IDocumentTitleInputProps) {
  const { t } = useTranslation()
  const renameDocument = FUseRenameDocument(linkToken)
  const pendingTitle = useRef<TUpdateDocumentRequest | null>(null)
  const form = useForm<TUpdateDocumentRequest>({
    resolver: zodResolver(VUpdateDocumentRequestSchema),
    defaultValues: { title: document.title },
  })
  const { isDirty } = form.formState
  const saveState = renameDocument.isPending ? 'saving' : isDirty ? 'unsaved' : 'saved'

  useEffect(() => {
    onSaveStateChange(saveState)
  }, [onSaveStateChange, saveState])

  useEffect(() => {
    form.reset({ title: document.title })
  }, [document.title, form])

  async function onSubmit(VValues: TUpdateDocumentRequest) {
    if (VValues.title === pendingTitle.current?.title) return
    if (VValues.title === document.title) {
      form.reset({ title: document.title })
      return
    }
    pendingTitle.current = VValues
    try {
      await renameDocument.mutateAsync({ id: document.id, ...VValues })
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
      form.reset({ title: document.title })
    } finally {
      if (pendingTitle.current === VValues) pendingTitle.current = null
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
              aria-label={t('document_title')}
              aria-invalid={fieldState.invalid}
              autoComplete="off"
              placeholder={t('untitled')}
              className="w-full min-w-0 rounded-md border bg-transparent px-3 py-2 font-heading text-3xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/40 sm:text-4xl"
            />
            <FieldError errors={[fieldState.error]} />
          </div>
        )}
      />
    </form>
  )
}
