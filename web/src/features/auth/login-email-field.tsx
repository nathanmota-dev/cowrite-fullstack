import type { TMagicLinkRequest, TSignInRequest } from '@cowrite/contracts'
import type { ControllerFieldState, ControllerRenderProps } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

interface ILoginEmailFieldProps {
  id: string
  field:
    | ControllerRenderProps<TMagicLinkRequest, 'email'>
    | ControllerRenderProps<TSignInRequest, 'email'>
  fieldState: ControllerFieldState
  onEmailChange: (VEmail: string) => void
  description?: string
}

export function LoginEmailField({
  id,
  field,
  fieldState,
  onEmailChange,
  description,
}: ILoginEmailFieldProps) {
  return (
    <Field data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>Email</FieldLabel>
      <Input
        {...field}
        id={id}
        type="email"
        autoComplete="email"
        placeholder="voce@empresa.com"
        aria-invalid={fieldState.invalid}
        className="h-9"
        onChange={(event) => {
          field.onChange(event)
          onEmailChange(event.target.value)
        }}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  )
}
