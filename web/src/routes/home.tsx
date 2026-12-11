import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { LogOutIcon } from 'lucide-react'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { FRequireSession } from '@/features/auth/require-session'
import { VAuthClient } from '@/lib/auth-client'

export const Route = createFileRoute('/home')({
  beforeLoad: FRequireSession,
  component: HomePage,
})

// Placeholder for the signed-in app: the documents list comes here.
function HomePage() {
  const { session } = Route.useRouteContext()
  const navigate = useNavigate()
  // The name is optional at sign-up: fall back to the first part of the email.
  const displayName = session.user.name || session.user.email.split('@')[0]

  async function signOut() {
    await VAuthClient.signOut()
    await navigate({ to: '/' })
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-16 items-center justify-between border-b px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={signOut}>
            <LogOutIcon data-icon="inline-start" />
            Sair
          </Button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-6">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">
          Olá, <span className="text-brand">{displayName}</span>
        </h1>
      </main>
    </div>
  )
}
