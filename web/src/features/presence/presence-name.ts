/** Name to show for a person in the document: an empty name means the account has none. */
export function FPresenceName(
  VUser: { userId: string; name: string },
  VCurrentUserId: string,
): string {
  if (VUser.userId === VCurrentUserId) return 'Você'
  return VUser.name.trim() || 'Sem nome'
}

/** Up to two initials: "Coelho Anônimo" becomes "CA". Empty for an empty name. */
export function FInitials(VName: string): string {
  const VWords = VName.trim().split(/\s+/).filter(Boolean)
  const VPicked = VWords.length > 1 ? [VWords[0], VWords.at(-1)] : VWords
  // Spreading keeps an emoji or an accented letter in one piece.
  return VPicked.map((VWord) => [...(VWord ?? '')][0] ?? '')
    .join('')
    .toLocaleUpperCase('pt-BR')
}
