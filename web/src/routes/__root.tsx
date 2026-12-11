import { createRootRoute, Link, Outlet } from '@tanstack/react-router'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  return (
    <TooltipProvider>
      <div className="min-h-screen bg-background text-foreground">
        <nav className="flex gap-4 border-b px-6 py-4">
          <Link to="/" className="[&.active]:font-semibold">
            Home
          </Link>
        </nav>
        <main className="p-6">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </TooltipProvider>
  )
}
