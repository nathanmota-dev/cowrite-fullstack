import {
  type TCreateShareLinkRequest,
  type TShareLinkResponse,
  VCreateShareLinkRequestSchema,
} from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckIcon, CopyIcon, LinkIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { FRelativeTime } from '@/features/documents/document-format'
import { FDocumentErrorMessage } from '@/features/documents/documents-error'
import { ConfirmDialog } from './confirm-dialog'
import { RoleSelect } from './role-select'
import { SectionError } from './section-error'
import { FExpiryLabel, FShareLinkUrl } from './share-link-url'
import { VRoleLabels } from './share-roles'
import { FUseCreateShareLink, FUseRevokeShareLink, FUseShareLinks } from './sharing-queries'

const VNever = 'never'

export function ShareLinksSection({ documentId }: { documentId: string }) {
  const { t } = useTranslation()
  const links = FUseShareLinks(documentId)
  const revokeLink = FUseRevokeShareLink(documentId)
  const [created, setCreated] = useState<{ id: string; url: string } | null>(null)
  const [revoking, setRevoking] = useState<TShareLinkResponse | null>(null)

  async function revoke() {
    if (!revoking) return
    try {
      await revokeLink.mutateAsync(revoking.id)
      toast.success(t('link_revoked'))
      if (created?.id === revoking.id) setCreated(null)
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
    setRevoking(null)
  }

  return (
    <section aria-labelledby="share-links-title" className="grid grid-cols-1 gap-3">
      <div className="grid gap-1">
        <h3 id="share-links-title" className="text-sm font-medium">
          {t('links')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('anyone_with_the_link_gets_the')}</p>
      </div>
      <CreateLinkForm
        documentId={documentId}
        onCreated={(VId, VToken) => setCreated({ id: VId, url: FShareLinkUrl(documentId, VToken) })}
      />
      {created && <CreatedLink key={created.id} url={created.url} />}
      {links.isPending ? (
        <Skeleton className="h-10 w-full" role="status" aria-label={t('loading_links')} />
      ) : links.isError ? (
        <SectionError error={links.error} onRetry={() => links.refetch()} />
      ) : links.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('no_active_links')}</p>
      ) : (
        <ul aria-label={t('active_links')} className="divide-y rounded-lg border">
          {links.data.map((VLink) => (
            <li key={VLink.id} className="flex items-center gap-3 py-2 pr-2 pl-3">
              <LinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{t(VRoleLabels[VLink.role])}</p>
                <p className="text-xs text-muted-foreground">
                  {FExpiryLabel(VLink.expiresAt)} {t('created')} {FRelativeTime(VLink.createdAt)}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setRevoking(VLink)}>
                {t('revoke')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={revoking !== null}
        title={t('revoke_this_link')}
        description={t('anyone_who_joined_only_through_it')}
        confirmLabel={t('revoke')}
        pending={revokeLink.isPending}
        onConfirm={revoke}
        onClose={() => setRevoking(null)}
      />
    </section>
  )
}

interface ICreateLinkFormProps {
  documentId: string
  onCreated: (VLinkId: string, VToken: string) => void
}

function CreateLinkForm({ documentId, onCreated }: ICreateLinkFormProps) {
  const { t } = useTranslation()
  const VExpiryOptions = [
    { value: VNever, label: t('never_expires') },
    { value: '1', label: t('1_day') },
    { value: '7', label: t('7_days') },
    { value: '30', label: t('30_days') },
    { value: '365', label: t('1_year') },
  ]
  const createLink = FUseCreateShareLink(documentId)
  const form = useForm<TCreateShareLinkRequest>({
    resolver: zodResolver(VCreateShareLinkRequestSchema),
    defaultValues: { role: 'viewer', expiresInDays: undefined },
  })

  async function onSubmit(VValues: TCreateShareLinkRequest) {
    try {
      const VLink = await createLink.mutateAsync(VValues)
      onCreated(VLink.id, VLink.token)
    } catch (VError) {
      toast.error(FDocumentErrorMessage(VError))
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-wrap gap-2">
      <Controller
        name="role"
        control={form.control}
        render={({ field }) => (
          <RoleSelect
            value={field.value}
            onChange={field.onChange}
            label={t('link_role')}
            className="min-w-36 flex-1"
          />
        )}
      />
      <Controller
        name="expiresInDays"
        control={form.control}
        render={({ field }) => (
          <Select
            value={field.value ? String(field.value) : VNever}
            onValueChange={(VValue) =>
              field.onChange(VValue === VNever ? undefined : Number(VValue))
            }
          >
            <SelectTrigger aria-label={t('link_expiration')} className="min-w-36 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {VExpiryOptions.map((VOption) => (
                <SelectItem key={VOption.value} value={VOption.value}>
                  {VOption.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting && <Spinner />}
        {t('create_link')}
      </Button>
    </form>
  )
}

function CreatedLink({ url }: { url: string }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success(t('link_copied'))
    } catch {
      // The browser refused the clipboard: leave the URL selected for a manual copy.
      input.current?.select()
      toast.error(t('could_not_copy_copy_the_selected'))
    }
  }

  return (
    <div className="grid gap-2 rounded-lg border border-brand/40 bg-brand/5 p-3">
      <p role="status" className="text-sm font-medium">
        {t('copy_now_this_link_is_only')}
      </p>
      <div className="flex gap-2">
        <Input
          ref={input}
          readOnly
          value={url}
          aria-label={t('created_link')}
          onFocus={(VEvent) => VEvent.target.select()}
        />
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {copied ? t('copied') : t('copy')}
        </Button>
      </div>
    </div>
  )
}
