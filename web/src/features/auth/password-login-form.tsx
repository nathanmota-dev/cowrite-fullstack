import { type TSignInRequest, VSignInRequestSchema } from '@cowrite/contracts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { VAuthClient } from '@/lib/auth-client'
import { FAfterSignInUrl, VAfterSignInPath } from './after-sign-in'
import { FSignInErrorMessage } from './auth-error'
import { PasswordInput } from './password-input'

interface IPasswordLoginFormProps {
  defaultEmail: string
  onEmailChange: (VEmail: string) => void
}

export function PasswordLoginForm({ defaultEmail, onEmailChange }: IPasswordLoginFormProps) {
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
        <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Entrar
        </Button>
      </FieldGroup>
    </form>
  )
}
