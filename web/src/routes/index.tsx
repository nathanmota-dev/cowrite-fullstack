import { createFileRoute, Link } from '@tanstack/react-router'
import { Logo } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { FFetchHealth } from '@/lib/api/health'
import { VAuthClient } from '@/lib/auth-client'

export const Route = createFileRoute('/')({
  loader: () => FFetchHealth().catch(() => null),
  component: Home,
})

function Home() {
  const health = Route.useLoaderData()
  const { data: session } = VAuthClient.useSession()

  return (
    <div className="min-h-svh">
      <header className="flex items-center justify-between border-b px-6 py-3">
        <Logo />
        <div className="flex items-center gap-2">
          {session ? (
            <Button variant="ghost" onClick={() => VAuthClient.signOut()}>
              Sair
            </Button>
          ) : (
            <Button asChild>
              <Link to="/auth/login">Entrar</Link>
            </Button>
          )}
          <ThemeToggle />
        </div>
      </header>
      <main className="space-y-2 p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Cowrite</h1>
        {session && (
          <p className="text-sm text-muted-foreground">Conectado como {session.user.email}</p>
        )}
        <p className="text-sm text-muted-foreground">
          API: {health ? `${health.status} (${health.timestamp})` : 'offline'}
        </p>
      </main>
    </div>
  )
}
