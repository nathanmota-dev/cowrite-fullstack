import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { VAuthClient } from '@/lib/auth-client'
import { FSignUpErrorMessage } from './auth-error'
import { PasswordInput } from './password-input'
import { type TRegisterInput, VRegisterSchema } from './schemas'
import { FVerificationCallbackUrl } from './send-verification-email'

interface IRegisterFormProps {
  /** Called after the API accepts the sign-up; the confirmation email is on its way. */
  onRegistered: (VEmail: string) => void
}

export function RegisterForm({ onRegistered }: IRegisterFormProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<TRegisterInput>({
    resolver: zodResolver(VRegisterSchema),
    defaultValues: { name: '', email: '', password: '' },
  })

  async function onSubmit(VValues: TRegisterInput) {
    setFormError(null)
    const { error } = await VAuthClient.signUp.email({
      ...VValues,
      callbackURL: FVerificationCallbackUrl(),
    })
    if (error) {
      setFormError(FSignUpErrorMessage(error.status))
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
              <FieldLabel htmlFor="register-name">Nome</FieldLabel>
              <Input
                {...field}
                id="register-name"
                autoComplete="name"
                placeholder="Como o time vai te ver"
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
              <FieldLabel htmlFor="register-email">Email</FieldLabel>
              <Input
                {...field}
                id="register-email"
                type="email"
                autoComplete="email"
                placeholder="voce@empresa.com"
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
              <FieldLabel htmlFor="register-password">Senha</FieldLabel>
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
                <FieldDescription>Pelo menos 8 caracteres.</FieldDescription>
              )}
            </Field>
          )}
        />
        {formError && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Criar conta
        </Button>
      </FieldGroup>
    </form>
  )
}
