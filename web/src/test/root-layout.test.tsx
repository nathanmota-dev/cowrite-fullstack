import {
  createMemoryHistory,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Route } from '@/routes/__root'

it('mounts the client layout without injecting a theme script', async () => {
  const page = createRoute({
    getParentRoute: () => Route,
    path: '/',
    component: () => <p>Editor</p>,
  })
  const router = createRouter({
    routeTree: Route.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const { container } = render(<RouterProvider router={router as never} />)
  await screen.findByText('Editor')
  expect(container.querySelector('script')).toBeNull()
})
