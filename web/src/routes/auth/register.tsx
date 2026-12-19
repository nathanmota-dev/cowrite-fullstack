import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)

  if (registeredEmail) {
    return (
      <CheckEmail
        title={t('verify_your_email')}
        onResend={() => FSendVerificationEmail(registeredEmail)}
        backLabel={t('back_to_sign_in')}
        onBack={() => navigate({ to: '/auth/login' })}
      >
        {t('we_sent_a_verification_link_to')}{' '}
        <span className="font-medium text-foreground">{registeredEmail}</span>
        {t('open_the_link_to_activate_your')}
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading
        title={t('create_your_account')}
        description={t('start_writing_with_your_team')}
      />
      <RegisterForm onRegistered={setRegisteredEmail} />
      <AuthSwitchLink
        question={t('already_have_an_account')}
        label={t('sign_in')}
        to="/auth/login"
      />
    </>
  )
}
