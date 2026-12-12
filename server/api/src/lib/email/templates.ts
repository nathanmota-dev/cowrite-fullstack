import type { IEmail, TEmailTemplate } from './send-email'

interface IEmailContent {
  template: TEmailTemplate
  subject: string
  intro: string
  action: string
  outro: string
}

function FEscapeHtml(VValue: string): string {
  return VValue.replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function FBuildEmail(VTo: string, VUrl: string, VContent: IEmailContent): IEmail {
  const VHref = FEscapeHtml(VUrl)
  return {
    to: VTo,
    subject: VContent.subject,
    template: VContent.template,
    text: `${VContent.intro}\n\n${VContent.action}: ${VUrl}\n\n${VContent.outro}`,
    html: `<!DOCTYPE html>
<html>
  <body style="font-family: sans-serif; line-height: 1.5; color: #111;">
    <p>${VContent.intro}</p>
    <p><a href="${VHref}" style="display: inline-block; padding: 10px 16px; background: #111; color: #fff; text-decoration: none; border-radius: 6px;">${VContent.action}</a></p>
    <p style="font-size: 13px; color: #555;">${VContent.outro}</p>
    <p style="font-size: 12px; color: #888; word-break: break-all;">${VHref}</p>
  </body>
</html>`,
  }
}

export function FVerifyEmailTemplate(VTo: string, VUrl: string): IEmail {
  return FBuildEmail(VTo, VUrl, {
    template: 'verify_email',
    subject: 'Confirme seu email no Cowrite',
    intro: 'Confirme seu email para entrar no Cowrite.',
    action: 'Confirmar email',
    outro: 'Se você não criou uma conta no Cowrite, ignore este email.',
  })
}

export function FMagicLinkTemplate(VTo: string, VUrl: string): IEmail {
  return FBuildEmail(VTo, VUrl, {
    template: 'magic_link',
    subject: 'Seu link de acesso ao Cowrite',
    intro:
      'Use o link abaixo para entrar no Cowrite. Ele vale por 5 minutos e só pode ser usado uma vez.',
    action: 'Entrar no Cowrite',
    outro: 'Se você não pediu este link, ignore este email.',
  })
}

export function FResetPasswordTemplate(VTo: string, VUrl: string): IEmail {
  return FBuildEmail(VTo, VUrl, {
    template: 'reset_password',
    subject: 'Redefina sua senha do Cowrite',
    intro: 'Recebemos um pedido para redefinir a senha da sua conta no Cowrite.',
    action: 'Redefinir senha',
    outro: 'Se você não pediu, ignore este email: sua senha continua a mesma.',
  })
}
