import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { AuthHeading } from '@/features/auth/auth-layout'
import { AuthSwitchLink } from '@/features/auth/auth-switch-link'
import { CheckEmail } from '@/features/auth/check-email'
import { FRedirectIfSignedIn } from '@/features/auth/redirect-if-signed-in'
import { RegisterForm } from '@/features/auth/register-form'
import { FSendVerificationEmail } from '@/features/auth/send-verification-email'

export const Route = createFileRoute('/auth/register')({
  beforeLoad: FRedirectIfSignedIn,
  component: RegisterPage,
})

function RegisterPage() {
  const navigate = useNavigate()
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)

  if (registeredEmail) {
    return (
      <CheckEmail
        title="Confirme seu email"
        onResend={() => FSendVerificationEmail(registeredEmail)}
        backLabel="Voltar para o login"
        onBack={() => navigate({ to: '/auth/login' })}
      >
        Enviamos um link de confirmação para{' '}
        <span className="font-medium text-foreground">{registeredEmail}</span>. Abra o link para
        ativar sua conta e entrar.
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading title="Criar sua conta" description="Comece a escrever com o seu time." />
      <RegisterForm onRegistered={setRegisteredEmail} />
      <AuthSwitchLink question="Já tem uma conta?" label="Entrar" to="/auth/login" />
    </>
  )
}
