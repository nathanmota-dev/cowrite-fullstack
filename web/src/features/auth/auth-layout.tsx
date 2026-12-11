import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Logo } from '@/components/logo'
import { LoginShowcase } from './showcase/login-showcase'

/**
 * Shell of the auth pages: the form on the left, the product carousel on the right (large
 * screens only).
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col p-6 md:p-10 lg:border-r">
        <header>
          <Link to="/" aria-label="Cowrite, início">
            <Logo />
          </Link>
        </header>
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </div>
      <LoginShowcase />
    </div>
  )
}

/**
 * Title and subtitle at the top of an auth form.
 */
export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
    </div>
  )
}
