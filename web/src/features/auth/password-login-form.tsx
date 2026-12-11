import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { CircleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { VAuthClient } from '@/lib/auth-client'
import { FSignInErrorMessage } from './auth-error'
import { PasswordInput } from './password-input'
import { type TPasswordLoginInput, VPasswordLoginSchema } from './schemas'

interface IPasswordLoginFormProps {
  defaultEmail: string
  onEmailChange: (VEmail: string) => void
}

export function PasswordLoginForm({ defaultEmail, onEmailChange }: IPasswordLoginFormProps) {
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<TPasswordLoginInput>({
    resolver: zodResolver(VPasswordLoginSchema),
    defaultValues: { email: defaultEmail, password: '' },
  })

  async function onSubmit(VValues: TPasswordLoginInput) {
    setFormError(null)
    const { error } = await VAuthClient.signIn.email({
      ...VValues,
      callbackURL: `${window.location.origin}/`,
    })
    if (error) {
      setFormError(FSignInErrorMessage(error.status))
      return
    }
    await navigate({ to: '/' })
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="login-email">Email</FieldLabel>
              <Input
                {...field}
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="voce@empresa.com"
                aria-invalid={fieldState.invalid}
                className="h-9"
                onChange={(VEvent) => {
                  field.onChange(VEvent)
                  onEmailChange(VEvent.target.value)
                }}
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
              <FieldLabel htmlFor="login-password">Senha</FieldLabel>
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
        {formError && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Entrar
        </Button>
      </FieldGroup>
    </form>
  )
}
