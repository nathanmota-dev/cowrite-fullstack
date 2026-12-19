import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { FPresenceColor } from '@/features/presence/presence-color'

export interface IGuest {
  id: string
  name: string
}

/** Tells a visitor who entered by a share link which identity they have. */
export function GuestBanner({ guest }: { guest: IGuest }) {
  const { t } = useTranslation()
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-muted/40 px-6 py-2 text-sm text-muted-foreground"
    >
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className="size-2 rounded-full"
          style={{ backgroundColor: `var(--${FPresenceColor(guest.id)})` }}
        />
        <span>
          {t('youre_joining_as')} <span className="font-medium text-foreground">{guest.name}</span>
        </span>
      </span>
      <Link
        to="/auth/register"
        className="font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:underline"
      >
        {t('create_account')}
      </Link>
    </div>
  )
}
