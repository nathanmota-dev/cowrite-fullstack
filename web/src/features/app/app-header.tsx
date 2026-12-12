import { Link, useNavigate } from '@tanstack/react-router'
import { LogOutIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { VAuthClient } from '@/lib/auth-client'

/**
 * Header of the signed-in pages: the logo (back to the documents list), the page's own actions
 * and the sign-out button.
 */
export function AppHeader({ children }: { children?: ReactNode }) {
  const navigate = useNavigate()

  async function signOut() {
    await VAuthClient.signOut()
    await navigate({ to: '/' })
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b px-6">
      <Link to="/home" aria-label="Meus documentos" className="rounded-md">
        <Logo />
      </Link>
      <div className="flex items-center gap-2">
        {children}
        <Button variant="ghost" onClick={signOut}>
          <LogOutIcon data-icon="inline-start" />
          Sair
        </Button>
      </div>
    </header>
  )
}
