import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useParams,
} from '@tanstack/react-router'
import { render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect } from 'vitest'

function DocumentMarker() {
  const { documentId } = useParams({ strict: false })
  return <p>Página: documento {documentId}</p>
}

/**
 * Renders `VUi` at `/` inside a fresh QueryClient (no retries) and a memory router. `/home`,
 * `/docs/$documentId` and the auth pages render a marker text, so tests can assert where a
 * navigation went.
 */
export async function FRenderWithProviders(VUi: ReactNode) {
  const VQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const VRootRoute = createRootRoute({ component: Outlet })
  const VRouteTree = VRootRoute.addChildren([
    createRoute({ getParentRoute: () => VRootRoute, path: '/', component: () => VUi }),
    createRoute({
      getParentRoute: () => VRootRoute,
      path: '/home',
      component: () => <p>Página: home</p>,
    }),
    createRoute({
      getParentRoute: () => VRootRoute,
      path: '/auth/$page',
      component: () => <p>Página: auth</p>,
    }),
    createRoute({
      getParentRoute: () => VRootRoute,
      path: '/docs/$documentId',
      component: DocumentMarker,
    }),
  ])
  const VRouter = createRouter({
    routeTree: VRouteTree,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })

  const VResult = render(
    <QueryClientProvider client={VQueryClient}>
      <RouterProvider router={VRouter as never} />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(document.body).not.toHaveTextContent(/^$/))
  return { ...VResult, router: VRouter, queryClient: VQueryClient }
}
