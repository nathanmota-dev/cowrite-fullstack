import { Resend } from 'resend'
import { VEnv } from '../../config/env'

export interface IEmail {
  to: string
  subject: string
  html: string
  text: string
}

const VResend = VEnv.RESEND_API_KEY ? new Resend(VEnv.RESEND_API_KEY) : null

/**
 * Sends an email through Resend. Without `RESEND_API_KEY` it only logs the email, so the
 * links work in dev without an account. Never throws: a failure is logged, because the
 * callers do not await it (awaiting would let the response time reveal whether a user exists).
 */
export async function FSendEmail(VEmail: IEmail): Promise<void> {
  if (!VResend) {
    console.info(`[email] to=${VEmail.to} subject="${VEmail.subject}"\n${VEmail.text}`)
    return
  }

  try {
    const { error: VError } = await VResend.emails.send({ from: VEnv.EMAIL_FROM, ...VEmail })
    if (VError) console.error(`[email] Resend refused the email to ${VEmail.to}:`, VError)
  } catch (VError) {
    console.error(`[email] failed to send the email to ${VEmail.to}:`, VError)
  }
}
