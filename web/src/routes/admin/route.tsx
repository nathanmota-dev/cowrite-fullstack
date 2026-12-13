import { createFileRoute, Outlet } from '@tanstack/react-router'
import { FRequireAdmin } from '@/features/auth/require-admin'

export const Route = createFileRoute('/admin')({
  beforeLoad: FRequireAdmin,
  component: Outlet,
})
