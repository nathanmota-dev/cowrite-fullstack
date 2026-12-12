import { SpanStatusCode } from '@opentelemetry/api'
import { Resend } from 'resend'
import { VAppLogger } from '../../common/logging/logger-options'
import { FIncrementAuthEmailDispatched } from '../../common/telemetry/metrics'
import { FWithSpan } from '../../common/telemetry/spans'
import { VEnv } from '../../config/env'

export type TEmailTemplate = 'verify_email' | 'magic_link' | 'reset_password'

export interface IEmail {
  to: string
  subject: string
  html: string
  text: string
  template?: TEmailTemplate
}

const VResend = VEnv.RESEND_API_KEY ? new Resend(VEnv.RESEND_API_KEY) : null

/**
 * Sends an email through Resend. Without `RESEND_API_KEY` it only logs the email, so the
 * links work in dev without an account. Never throws: a failure is logged, because the
 * callers do not await it (awaiting would let the response time reveal whether a user exists).
 */
export async function FSendEmail(VEmail: IEmail): Promise<void> {
  const VTemplate = VEmail.template ?? 'unknown'
  const VDelivery = VResend ? 'resend' : 'console'

  await FWithSpan(
    'email.send',
    { 'email.template': VTemplate, 'email.delivery': VDelivery },
    async (VSpan) => {
      if (!VResend) {
        // Keep printing the email link directly to local stdout for dev usability without sending
        // recipient addresses or auth links to OTLP/Loki.
        console.info(`[email] to=${VEmail.to} subject="${VEmail.subject}"\n${VEmail.text}`)
        VAppLogger.info(
          { emailTemplate: VTemplate, delivery: 'console' },
          'auth email logged (RESEND_API_KEY not set)',
        )
        FIncrementAuthEmailDispatched(VTemplate, 'logged')
        return
      }

      try {
        const { data: VData, error: VError } = await VResend.emails.send({
          from: VEnv.EMAIL_FROM,
          to: VEmail.to,
          subject: VEmail.subject,
          html: VEmail.html,
          text: VEmail.text,
        })
        if (VError) {
          VSpan.setStatus({ code: SpanStatusCode.ERROR, message: VError.message })
          VAppLogger.error(
            { err: VError, emailTemplate: VTemplate, delivery: 'resend' },
            'resend refused auth email',
          )
          FIncrementAuthEmailDispatched(VTemplate, 'failed')
          return
        }

        VAppLogger.info(
          { emailTemplate: VTemplate, delivery: 'resend', emailId: VData?.id },
          'auth email sent',
        )
        FIncrementAuthEmailDispatched(VTemplate, 'sent')
      } catch (VError) {
        const VErr = VError instanceof Error ? VError : new Error(String(VError))
        VSpan.recordException(VErr)
        VSpan.setStatus({ code: SpanStatusCode.ERROR, message: VErr.message })
        VAppLogger.error(
          { err: VErr, emailTemplate: VTemplate, delivery: 'resend' },
          'failed to send auth email',
        )
        FIncrementAuthEmailDispatched(VTemplate, 'failed')
      }
    },
  )
}
