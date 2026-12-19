import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { LogOutIcon, UsersIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageToggle } from '@/components/language-toggle'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { VAuthClient } from '@/lib/auth-client'

/**
 * Header of the signed-in pages: the logo (back to the documents list), the page's own actions
 * and the sign-out button. A guest has no list and no account, so it links to the landing page
 * and to the login instead. An admin also gets the link to the users.
 */
export function AppHeader({
  children,
  isGuest,
  isAdmin,
}: {
  children?: ReactNode
  isGuest?: boolean
  isAdmin?: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  async function signOut() {
    await VAuthClient.signOut()
    await navigate({ to: '/' })
    // The next person to sign in here must not see this person's documents.
    queryClient.clear()
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b px-4 sm:px-6">
      <Link
        to={isGuest ? '/' : '/home'}
        aria-label={isGuest ? 'Cowrite' : t('my_documents')}
        // Below 360 px only the mark fits next to the actions of a document.
        className="shrink-0 rounded-md max-[359px]:w-7 max-[359px]:overflow-hidden"
      >
        <Logo />
      </Link>
      <div className="flex items-center gap-2">
        {isAdmin && (
          <Button variant="ghost" asChild>
            <Link to="/admin/users">
              <UsersIcon data-icon="inline-start" />
              <span className="max-sm:sr-only">{t('users')}</span>
            </Link>
          </Button>
        )}
        <LanguageToggle />
        {children}
        {isGuest ? (
          <Button variant="ghost" asChild>
            <Link to="/auth/login">{t('sign_in')}</Link>
          </Button>
        ) : (
          <Button variant="ghost" onClick={signOut}>
            <LogOutIcon data-icon="inline-start" />
            <span className="max-sm:sr-only">{t('sign_out')}</span>
          </Button>
        )}
      </div>
    </header>
  )
}
