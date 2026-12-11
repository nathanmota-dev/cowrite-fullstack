import { Link } from '@tanstack/react-router'

interface IAuthSwitchLinkProps {
  question: string
  label: string
  to: '/auth/login' | '/auth/register'
}

/**
 * "Don't have an account? Sign up" line at the bottom of the auth forms.
 */
export function AuthSwitchLink({ question, label, to }: IAuthSwitchLinkProps) {
  return (
    <p className="mt-8 text-center text-sm text-muted-foreground">
      {question}{' '}
      <Link
        to={to}
        className="font-medium text-brand underline-offset-4 outline-none hover:underline focus-visible:underline"
      >
        {label}
      </Link>
    </p>
  )
}
