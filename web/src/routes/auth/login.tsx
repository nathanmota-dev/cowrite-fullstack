import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { KeyRoundIcon, MailIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
        title={t('check_your_email')}
        onResend={() => FSendMagicLink(email)}
        backLabel={t('use_a_different_email')}
        onBack={() => setMode('magic-link')}
      >
        {t('we_sent_a_signin_link_to')} <span className="font-medium text-foreground">{email}</span>
        {t('it_expires_in_5_minutes_and')}
      </CheckEmail>
    )
  }

  return (
    <>
      <AuthHeading
        title={t('sign_in_to_cowrite')}
        description={
          mode === 'password'
            ? t('use_your_email_and_password_to')
            : t('get_a_signin_link_by_email')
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

      <FieldSeparator className="my-6">{t('or')}</FieldSeparator>

      {mode === 'password' ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => setMode('magic-link')}
        >
          <MailIcon data-icon="inline-start" />
          {t('sign_in_with_an_email_link')}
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
          {t('sign_in_with_email_and_password')}
        </Button>
      )}

      <AuthSwitchLink
        question={t('dont_have_an_account')}
        label={t('create_account')}
        to="/auth/register"
      />
    </>
  )
}
