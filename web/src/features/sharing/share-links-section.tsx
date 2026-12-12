import {
  type TCreateShareLinkRequest,
  type TShareLinkResponse,
  VCreateShareLinkRequestSchema,
} from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckIcon, CopyIcon, LinkIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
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
const VExpiryOptions = [
  { value: VNever, label: 'Não expira' },
  { value: '1', label: '1 dia' },
  { value: '7', label: '7 dias' },
  { value: '30', label: '30 dias' },
  { value: '365', label: '1 ano' },
]

export function ShareLinksSection({ documentId }: { documentId: string }) {
  const links = FUseShareLinks(documentId)
  const revokeLink = FUseRevokeShareLink(documentId)
  const [created, setCreated] = useState<{ id: string; url: string } | null>(null)
  const [revoking, setRevoking] = useState<TShareLinkResponse | null>(null)

  async function revoke() {
    if (!revoking) return
    try {
      await revokeLink.mutateAsync(revoking.id)
      toast.success('Link revogado.')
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
          Links
        </h3>
        <p className="text-sm text-muted-foreground">
          Quem abrir o link entra com o papel escolhido, mesmo sem conta.
        </p>
      </div>
      <CreateLinkForm
        documentId={documentId}
        onCreated={(VId, VToken) => setCreated({ id: VId, url: FShareLinkUrl(documentId, VToken) })}
      />
      {created && <CreatedLink key={created.id} url={created.url} />}
      {links.isPending ? (
        <Skeleton className="h-10 w-full" role="status" aria-label="Carregando links" />
      ) : links.isError ? (
        <SectionError error={links.error} onRetry={() => links.refetch()} />
      ) : links.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum link ativo.</p>
      ) : (
        <ul aria-label="Links ativos" className="divide-y rounded-lg border">
          {links.data.map((VLink) => (
            <li key={VLink.id} className="flex items-center gap-3 py-2 pr-2 pl-3">
              <LinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{VRoleLabels[VLink.role]}</p>
                <p className="text-xs text-muted-foreground">
                  {FExpiryLabel(VLink.expiresAt)} · Criado {FRelativeTime(VLink.createdAt)}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setRevoking(VLink)}>
                Revogar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={revoking !== null}
        title="Revogar este link?"
        description="Quem entrou só por ele perde o acesso, e não dá para reativar o link."
        confirmLabel="Revogar"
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
            label="Papel do link"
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
            <SelectTrigger aria-label="Validade do link" className="min-w-36 flex-1">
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
        Criar link
      </Button>
    </form>
  )
}

function CreatedLink({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast.success('Link copiado.')
    } catch {
      // The browser refused the clipboard: leave the URL selected for a manual copy.
      input.current?.select()
      toast.error('Não foi possível copiar. Copie o link selecionado.')
    }
  }

  return (
    <div className="grid gap-2 rounded-lg border border-brand/40 bg-brand/5 p-3">
      <p role="status" className="text-sm font-medium">
        Copie agora: este link não aparece de novo
      </p>
      <div className="flex gap-2">
        <Input
          ref={input}
          readOnly
          value={url}
          aria-label="Link criado"
          onFocus={(VEvent) => VEvent.target.select()}
        />
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
          {copied ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
    </div>
  )
}
