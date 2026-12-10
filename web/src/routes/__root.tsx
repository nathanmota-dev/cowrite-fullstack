import { createRootRoute, Link, Outlet } from '@tanstack/react-router'

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <nav className="flex gap-4 border-b border-zinc-800 px-6 py-4">
        <Link to="/" className="[&.active]:font-semibold">
          Home
        </Link>
      </nav>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  )
}
