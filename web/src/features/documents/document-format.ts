import { FTranslate as t, VI18n } from '@/i18n'
/** Title to show: an empty title means the document is untitled. */
export function FDocumentTitle(VTitle: string): string {
  return VTitle.trim() || t('untitled')
}

const VUnits: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
]

/** "agora", "há 5 minutos", "ontem"… for an ISO date in the past. */
export function FRelativeTime(VIsoDate: string, VNow: number = Date.now()): string {
  const VSeconds = Math.round((Date.parse(VIsoDate) - VNow) / 1000)
  for (const [VUnit, VUnitSeconds] of VUnits) {
    if (Math.abs(VSeconds) >= VUnitSeconds) {
      return new Intl.RelativeTimeFormat(VI18n.language, { numeric: 'auto' }).format(
        Math.trunc(VSeconds / VUnitSeconds),
        VUnit,
      )
    }
  }
  return t('now')
}
