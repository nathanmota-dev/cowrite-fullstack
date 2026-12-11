import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { FSignInErrorMessage } from './auth-error'
import { type TMagicLinkInput, VMagicLinkSchema } from './schemas'
import { FSendMagicLink } from './send-magic-link'

interface IMagicLinkFormProps {
  defaultEmail: string
  onEmailChange: (VEmail: string) => void
  onSent: (VEmail: string) => void
}

export function MagicLinkForm({ defaultEmail, onEmailChange, onSent }: IMagicLinkFormProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<TMagicLinkInput>({
    resolver: zodResolver(VMagicLinkSchema),
    defaultValues: { email: defaultEmail },
  })

  async function onSubmit({ email }: TMagicLinkInput) {
    setFormError(null)
    const { error } = await FSendMagicLink(email)
    if (error) {
      setFormError(FSignInErrorMessage(error.status))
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
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="magic-link-email">Email</FieldLabel>
              <Input
                {...field}
                id="magic-link-email"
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
              <FieldDescription>
                Enviamos um link de acesso. Se ainda não tiver conta, ela é criada na hora.
              </FieldDescription>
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
          Enviar link de acesso
        </Button>
      </FieldGroup>
    </form>
  )
}
