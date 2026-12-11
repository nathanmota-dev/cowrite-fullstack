import { ThemeProvider as NextThemesProvider } from 'next-themes'
import type { ReactNode } from 'react'

/**
 * The app is dark only: the `dark` class is forced on `<html>`, whatever the system preference
 * or a choice saved before. The light tokens stay in `index.css` in case a light theme comes
 * back.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider attribute="class" forcedTheme="dark" disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  )
}
