import { FTranslate as t, VI18n } from '@/i18n'
/** URL that opens the document with the role of the link. */
export function FShareLinkUrl(VDocumentId: string, VToken: string): string {
  return `${window.location.origin}/docs/${VDocumentId}?link=${encodeURIComponent(VToken)}`
}

/** "Não expira" or "Expira em 18/12/2026". */
export function FExpiryLabel(VExpiresAt: string | null): string {
  if (!VExpiresAt) return t('never_expires')
  return t('expires_on', { v1: new Date(VExpiresAt).toLocaleDateString(VI18n.language) })
}
