import type { TUserRole } from '@cowrite/contracts'
import { FTranslate as t, VI18n } from '@/i18n'

export const VUserRoleLabels: Record<TUserRole, string> = {
  user: 'user',
  admin: 'administrator',
}

/** Name to show: an empty name means the person did not tell one. */
export function FUserName(VName: string): string {
  return VName.trim() || t('unnamed')
}

export function FFormatDate(VIsoDate: string): string {
  return new Intl.DateTimeFormat(VI18n.language, { dateStyle: 'medium' }).format(new Date(VIsoDate))
}

// The order matters: Edge and Opera also say "Chrome", and every one of them says "Safari".
const VBrowsers: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\//, 'Opera'],
  [/(Firefox|FxiOS)\//, 'Firefox'],
  [/(Chrome|CriOS)\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]

// Android also says "Linux", and the iPhone says "like Mac OS X".
const VSystems: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
]

/** "Chrome no Linux" from a user agent, as far as it can be told. */
export function FDeviceName(VUserAgent: string | null): string {
  const FMatch = (VOptions: [RegExp, string][]) =>
    VOptions.find(([VPattern]) => VPattern.test(VUserAgent ?? ''))?.[1]
  const VBrowser = FMatch(VBrowsers)
  const VSystem = FMatch(VSystems)
  if (VBrowser && VSystem) return t('on', { v1: VBrowser, v2: VSystem })
  return VBrowser ?? VSystem ?? t('unknown_device')
}
