import { ArrowLeftIcon, MailCheckIcon } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { FSignInErrorMessage } from './auth-error'

const VResendCooldownSeconds = 30

interface ICheckEmailProps {
  title: string
  /** What was sent and what the link does. */
  children: ReactNode
  /** Sends the email again; `error.status` is the API status when it fails. */
  onResend: () => Promise<{ error: { status?: number } | null }>
  backLabel: string
  onBack: () => void
}

/**
 * "Check your email" step after a magic link or a sign-up, with a resend button that unlocks
 * every 30 s.
 */
export function CheckEmail({ title, children, onResend, backLabel, onBack }: ICheckEmailProps) {
  const { t } = useTranslation()
  const [cooldown, setCooldown] = useState(VResendCooldownSeconds)
  const [isResending, setIsResending] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const VTimer = window.setTimeout(() => setCooldown((VLeft) => VLeft - 1), 1000)
    return () => window.clearTimeout(VTimer)
  }, [cooldown])

  async function resend() {
    setIsResending(true)
    const { error } = await onResend()
    setIsResending(false)
    if (error) {
      toast.error(FSignInErrorMessage(error.status))
      return
    }
    toast.success(t('we_sent_the_email_again'))
    setCooldown(VResendCooldownSeconds)
  }

  return (
    <div className="flex flex-col items-center text-center">
      <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-brand/10 text-brand ring-8 ring-brand/5">
        <MailCheckIcon className="size-5" />
      </div>
      <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-balance text-muted-foreground">{children}</p>
      <div className="mt-8 flex w-full flex-col gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          disabled={cooldown > 0 || isResending}
          onClick={resend}
        >
          {isResending && <Spinner />}
          {cooldown > 0 ? t('resend_in_s', { v1: cooldown }) : t('resend_email')}
        </Button>
        <Button type="button" variant="ghost" size="lg" className="w-full" onClick={onBack}>
          <ArrowLeftIcon data-icon="inline-start" />
          {backLabel}
        </Button>
      </div>
    </div>
  )
}
