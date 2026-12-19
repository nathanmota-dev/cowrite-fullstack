import { type TSignInRequest, VSignInRequestSchema } from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { VAuthClient } from '@/lib/auth-client'
import { FAfterSignInUrl, VAfterSignInPath } from './after-sign-in'
import { FSignInErrorMessage } from './auth-error'
import { LoginEmailField } from './login-email-field'
import { PasswordInput } from './password-input'

interface IPasswordLoginFormProps {
  defaultEmail: string
  onEmailChange: (VEmail: string) => void
}

export function PasswordLoginForm({ defaultEmail, onEmailChange }: IPasswordLoginFormProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const form = useForm<TSignInRequest>({
    resolver: zodResolver(VSignInRequestSchema),
    defaultValues: { email: defaultEmail, password: '' },
  })

  async function onSubmit(VValues: TSignInRequest) {
    const { error } = await VAuthClient.signIn.email({
      ...VValues,
      callbackURL: FAfterSignInUrl(),
    })
    if (error) {
      toast.error(FSignInErrorMessage(error.status))
      return
    }
    await navigate({ to: VAfterSignInPath })
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <LoginEmailField
              id="login-email"
              field={field}
              fieldState={fieldState}
              onEmailChange={onEmailChange}
            />
          )}
        />
        <Controller
          name="password"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="login-password">{t('password')}</FieldLabel>
              <PasswordInput
                {...field}
                id="login-password"
                autoComplete="current-password"
                placeholder="••••••••"
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          {t('sign_in')}
        </Button>
      </FieldGroup>
    </form>
  )
}
