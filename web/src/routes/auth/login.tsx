import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { KeyRoundIcon, MailIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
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
  const navigate = useNavigate({ from: Route.fullPath })
  const [mode, setMode] = useState<TLoginMode>(linkError ? 'magic-link' : 'password')
  const [email, setEmail] = useState('')

  // A failed magic link comes back with `?error=`: tell it once and clean the URL, so a
  // refresh does not show it again.
  useEffect(() => {
    if (!linkError) return
    // Fixed id: StrictMode runs the effect twice in dev, and sonner keeps one toast per id.
    toast.error(FMagicLinkErrorMessage(linkError), { id: 'magic-link-error' })
    void navigate({ search: {}, replace: true })
  }, [linkError, navigate])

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
