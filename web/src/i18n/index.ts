import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import ptBr from './pt-br.json'

const VLanguageStorageKey = 'cowrite-language'

function FStoredLanguage() {
  const VBrowserLanguage = globalThis.navigator?.language.toLowerCase().split('-')[0]
  try {
    const VStoredLanguage = localStorage.getItem(VLanguageStorageKey)
    if (VStoredLanguage === 'en' || VStoredLanguage === 'pt-BR') return VStoredLanguage
  } catch {
    // Browser preferences still work when storage is blocked.
  }
  return VBrowserLanguage === 'en' ? 'en' : 'pt-BR'
}

export const VI18n = i18next.createInstance()

export function FChangeLanguage(VLanguage: 'en' | 'pt-BR') {
  void VI18n.changeLanguage(VLanguage)
  try {
    localStorage.setItem(VLanguageStorageKey, VLanguage)
  } catch {
    // The switch also works when browser storage is blocked.
  }
}

VI18n.on('languageChanged', (VLanguage) => {
  if (typeof document !== 'undefined') document.documentElement.lang = VLanguage
})
void VI18n.use(initReactI18next).init({
  resources: { en: { translation: en }, 'pt-BR': { translation: ptBr } },
  lng: FStoredLanguage(),
  fallbackLng: 'pt-BR',
  supportedLngs: ['en', 'pt-BR'],
  load: 'currentOnly',
  initAsync: false,
  interpolation: { escapeValue: false },
})

export const FTranslate = VI18n.t.bind(VI18n)
