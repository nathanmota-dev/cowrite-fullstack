import { type TMagicLinkRequest, VMagicLinkRequestSchema } from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { FSignInErrorMessage } from './auth-error'
import { LoginEmailField } from './login-email-field'
import { FSendMagicLink } from './send-magic-link'

interface IMagicLinkFormProps {
  defaultEmail: string
  onEmailChange: (VEmail: string) => void
  onSent: (VEmail: string) => void
}

export function MagicLinkForm({ defaultEmail, onEmailChange, onSent }: IMagicLinkFormProps) {
  const { t } = useTranslation()
  const form = useForm<TMagicLinkRequest>({
    resolver: zodResolver(VMagicLinkRequestSchema),
    defaultValues: { email: defaultEmail },
  })

  async function onSubmit({ email }: TMagicLinkRequest) {
    const { error } = await FSendMagicLink(email)
    if (error) {
      toast.error(FSignInErrorMessage(error.status))
      return
    }
    onSent(email)
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <LoginEmailField
              id="magic-link-email"
              field={field}
              fieldState={fieldState}
              onEmailChange={onEmailChange}
              description={t('we_sent_a_signin_link_if')}
            />
          )}
        />
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          {t('send_signin_link')}
        </Button>
      </FieldGroup>
    </form>
  )
}
