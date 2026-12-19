import { useTranslation } from 'react-i18next'
import brazilFlag from '@/assets/flags/br.png'
import unitedStatesFlag from '@/assets/flags/us.png'
import { Button } from '@/components/ui/button'
import { FChangeLanguage, VI18n } from '@/i18n'

export function LanguageToggle() {
  const { t } = useTranslation(undefined, { i18n: VI18n })
  const isEnglish = VI18n.language === 'en'

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="shrink-0"
      aria-label={t('switch_language')}
      onClick={() => FChangeLanguage(isEnglish ? 'pt-BR' : 'en')}
    >
      <span
        className="relative flex h-4 w-6 items-stretch overflow-hidden rounded-xs"
        aria-hidden="true"
      >
        <img
          src={isEnglish ? unitedStatesFlag : brazilFlag}
          alt=""
          className="w-full object-cover"
        />
        <span className="absolute inset-0 bg-black/35" />
      </span>
      {t('current_language')}
    </Button>
  )
}
