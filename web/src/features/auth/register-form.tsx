import { type TSignUpRequest, VSignUpRequestSchema } from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { VAuthClient } from '@/lib/auth-client'
import { FSignUpErrorMessage } from './auth-error'
import { PasswordInput } from './password-input'
import { FVerificationCallbackUrl } from './send-verification-email'

interface IRegisterFormProps {
  /** Called after the API accepts the sign-up; the confirmation email is on its way. */
  onRegistered: (VEmail: string) => void
}

export function RegisterForm({ onRegistered }: IRegisterFormProps) {
  const { t } = useTranslation()
  const form = useForm<TSignUpRequest>({
    resolver: zodResolver(VSignUpRequestSchema),
    defaultValues: { name: '', email: '', password: '' },
  })

  async function onSubmit(VValues: TSignUpRequest) {
    const { error } = await VAuthClient.signUp.email({
      ...VValues,
      callbackURL: FVerificationCallbackUrl(),
    })
    if (error) {
      toast.error(FSignUpErrorMessage(error.status))
      return
    }
    onRegistered(VValues.email)
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="register-name">
                {t('name')}{' '}
                <span className="font-normal text-muted-foreground">{t('optional')}</span>
              </FieldLabel>
              <Input
                {...field}
                id="register-name"
                autoComplete="name"
                placeholder={t('how_your_team_will_see_you')}
                aria-invalid={fieldState.invalid}
                className="h-9"
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="register-email">{t('email')}</FieldLabel>
              <Input
                {...field}
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder={t('youcompanycom')}
                aria-invalid={fieldState.invalid}
                className="h-9"
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          name="password"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="register-password">{t('password')}</FieldLabel>
              <PasswordInput
                {...field}
                id="register-password"
                autoComplete="new-password"
                placeholder="••••••••"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? (
                <FieldError errors={[fieldState.error]} />
              ) : (
                <FieldDescription>{t('at_least_8_characters')}</FieldDescription>
              )}
            </Field>
          )}
        />
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          {t('create_account')}
        </Button>
      </FieldGroup>
    </form>
  )
}
