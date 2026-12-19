import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LanguageToggle } from '@/components/language-toggle'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { VAuthClient } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

/**
 * Landing page navbar, fixed over the page. Transparent at the top, so the hero background
 * shows through; once the page scrolls it gets the page background and a bottom border. Shows
 * sign in and sign up, or a way into the app once there is a session.
 */
export function LandingNavbar() {
  const { t } = useTranslation()
  const VSections = [
    { href: '#colaboracao', label: t('collaboration') },
    { href: '#ia', label: t('ai') },
  ]

  const { data: session } = VAuthClient.useSession()
  const scrolled = useScrolled()

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color] duration-300',
        scrolled ? 'border-border bg-background' : 'border-transparent bg-transparent',
      )}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-8 sm:px-6">
        <Link to="/" aria-label={t('cowrite_home')}>
          <Logo />
        </Link>
        <ul className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          {VSections.map((VSection) => (
            <li key={VSection.href}>
              <a href={VSection.href} className="transition-colors hover:text-foreground">
                {VSection.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-2">
          <LanguageToggle />
          {session ? (
            <Button asChild>
              <Link to="/home">{t('go_to_the_app')}</Link>
            </Button>
          ) : (
            <>
              <Button variant="ghost" asChild className="hidden sm:inline-flex">
                <Link to="/auth/login">{t('sign_in')}</Link>
              </Button>
              <Button asChild>
                <Link to="/auth/register">{t('create_account')}</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}

/** True once the page is scrolled past the top. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return scrolled
}
