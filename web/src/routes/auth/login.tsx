import { createFileRoute } from '@tanstack/react-router'
import { CircleAlertIcon, KeyRoundIcon, MailIcon } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { FieldSeparator } from '@/components/ui/field'
import { FMagicLinkErrorMessage } from '@/features/auth/auth-error'
import { AuthHeading } from '@/features/auth/auth-layout'
import { AuthSwitchLink } from '@/features/auth/auth-switch-link'
import { CheckEmail } from '@/features/auth/check-email'
import { MagicLinkForm } from '@/features/auth/magic-link-form'
import { PasswordLoginForm } from '@/features/auth/password-login-form'
import { FRedirectIfSignedIn } from '@/features/auth/redirect-if-signed-in'
import { FSendMagicLink } from '@/features/auth/send-magic-link'

const VLoginSearchSchema = z.object({
  // Set by the API when a magic link fails (expired or already used).
  error: z.string().optional(),
})

export const Route = createFileRoute('/auth/login')({
  validateSearch: VLoginSearchSchema,
  beforeLoad: FRedirectIfSignedIn,
  component: LoginPage,
})

type TLoginMode = 'password' | 'magic-link' | 'sent'

function LoginPage() {
  const { error: linkError } = Route.useSearch()
  const [mode, setMode] = useState<TLoginMode>(linkError ? 'magic-link' : 'password')
  const [email, setEmail] = useState('')

  if (mode === 'sent') {
    return (
      <CheckEmail
        title="Confira seu email"
        onResend={() => FSendMagicLink(email)}
        backLabel="Usar outro email"
        onBack={() => setMode('magic-link')}
      >
        Enviamos um link de acesso para <span className="font-medium text-foreground">{email}</span>
        . Ele vale 5 minutos e funciona uma vez só.
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading
        title="Entrar no Cowrite"
        description={
          mode === 'password'
            ? 'Use seu email e senha para continuar.'
            : 'Receba um link de acesso no seu email, sem senha.'
        }
      />

      {linkError && mode === 'magic-link' && (
        <Alert variant="destructive" className="mb-4">
          <CircleAlertIcon />
          <AlertDescription>{FMagicLinkErrorMessage(linkError)}</AlertDescription>
        </Alert>
      )}

      {mode === 'password' ? (
        <PasswordLoginForm defaultEmail={email} onEmailChange={setEmail} />
      ) : (
        <MagicLinkForm
          defaultEmail={email}
          onEmailChange={setEmail}
          onSent={(VSentTo) => {
            setEmail(VSentTo)
            setMode('sent')
          }}
        />
      )}

      <FieldSeparator className="my-6">ou</FieldSeparator>

      {mode === 'password' ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => setMode('magic-link')}
        >
          <MailIcon data-icon="inline-start" />
          Entrar com link por email
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => setMode('password')}
        >
          <KeyRoundIcon data-icon="inline-start" />
          Entrar com email e senha
        </Button>
      )}

      <AuthSwitchLink question="Ainda não tem conta?" label="Criar conta" to="/auth/register" />
    </>
  )
}
