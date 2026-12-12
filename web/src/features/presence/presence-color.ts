export const VPresenceColors = [
  'presence-1',
  'presence-2',
  'presence-3',
  'presence-4',
  'presence-5',
  'presence-6',
] as const

export type TPresenceColor = (typeof VPresenceColors)[number]

/**
 * Presence color of a person, always the same for the same user id, for accounts and guests.
 * It names a design token: use it as `var(--presence-N)`.
 */
export function FPresenceColor(VUserId: string): TPresenceColor {
  let VHash = 0
  for (const VChar of VUserId) VHash = (VHash * 31 + VChar.charCodeAt(0)) >>> 0
  return VPresenceColors[VHash % VPresenceColors.length] as TPresenceColor
}
