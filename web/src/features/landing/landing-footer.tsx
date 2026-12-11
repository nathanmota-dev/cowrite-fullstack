import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Logo } from '@/components/logo'

/**
 * Landing page footer: the brand, links to the sections and to the auth pages.
 */
export function LandingFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:grid-cols-[1fr_auto_auto] sm:gap-16">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-3 text-sm text-muted-foreground">
            Documentos que o time escreve junto, com uma IA que conhece cada um deles.
          </p>
        </div>
        <FooterColumn title="Produto">
          <a href="#colaboracao" className="hover:text-foreground">
            Colaboração
          </a>
          <a href="#ia" className="hover:text-foreground">
            IA
          </a>
        </FooterColumn>
        <FooterColumn title="Conta">
          <Link to="/auth/login" className="hover:text-foreground">
            Entrar
          </Link>
          <Link to="/auth/register" className="hover:text-foreground">
            Criar conta
          </Link>
        </FooterColumn>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-6 py-6 text-xs text-muted-foreground">
          © {new Date().getFullYear()} Cowrite
        </p>
      </div>
    </footer>
  )
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-3 text-sm font-medium">{title}</p>
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">{children}</div>
    </div>
  )
}
