import type { TUserRole } from '@cowrite/contracts'

export const VUserRoleLabels: Record<TUserRole, string> = {
  user: 'Usuário',
  admin: 'Administrador',
}

/** Name to show: an empty name means the person did not tell one. */
export function FUserName(VName: string): string {
  return VName.trim() || 'Sem nome'
}

const VDateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' })

export function FFormatDate(VIsoDate: string): string {
  return VDateFormat.format(new Date(VIsoDate))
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
  if (VBrowser && VSystem) return `${VBrowser} no ${VSystem}`
  return VBrowser ?? VSystem ?? 'Dispositivo desconhecido'
}
