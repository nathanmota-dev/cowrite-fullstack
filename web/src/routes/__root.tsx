import '@/i18n'
import { createRootRoute, Outlet } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  const { t } = useTranslation()
  return (
    <TooltipProvider>
      <Outlet />
      <Toaster theme="dark" containerAriaLabel={t('notifications')} />
    </TooltipProvider>
  )
}
