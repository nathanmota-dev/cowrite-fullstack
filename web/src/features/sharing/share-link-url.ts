/** URL that opens the document with the role of the link. */
export function FShareLinkUrl(VDocumentId: string, VToken: string): string {
  return `${window.location.origin}/docs/${VDocumentId}?link=${encodeURIComponent(VToken)}`
}

/** "Não expira" or "Expira em 18/12/2026". */
export function FExpiryLabel(VExpiresAt: string | null): string {
  if (!VExpiresAt) return 'Não expira'
  return `Expira em ${new Date(VExpiresAt).toLocaleDateString('pt-BR')}`
}
