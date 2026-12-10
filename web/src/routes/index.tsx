import { createFileRoute } from '@tanstack/react-router'
import { FFetchHealth } from '@/lib/api/health'

export const Route = createFileRoute('/')({
  loader: () => FFetchHealth().catch(() => null),
  component: Home,
})

function Home() {
  const health = Route.useLoaderData()

  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-bold">Cowrite</h1>
      <p className="text-sm text-zinc-400">
        API: {health ? `${health.status} (${health.timestamp})` : 'offline'}
      </p>
    </div>
  )
}
