import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VAuthClient } from '@/lib/auth-client'
import { PasswordLoginForm } from './password-login-form'

const VNavigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => VNavigate }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signIn: { email: vi.fn() } } }))

const FSignInMock = vi.mocked(VAuthClient.signIn.email)

function FFill(VEmail: string, VPassword: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: VEmail } })
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: VPassword } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('PasswordLoginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    render(<PasswordLoginForm defaultEmail="" onEmailChange={() => {}} />)
  })

  it('shows the field errors and does not call the API', async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Informe um email válido')).toBeInTheDocument()
    expect(screen.getByText('Informe sua senha')).toBeInTheDocument()
    expect(FSignInMock).not.toHaveBeenCalled()
  })

  it('toasts the API error', async () => {
    FSignInMock.mockResolvedValue({ data: null, error: { status: 401 } } as never)

    FFill('ana@example.com', 'wrong-password')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Email ou senha incorretos.'))
    expect(VNavigate).not.toHaveBeenCalled()
  })

  it('goes to /home after signing in', async () => {
    FSignInMock.mockResolvedValue({ data: {}, error: null } as never)

    FFill('ana@example.com', 'correct-horse')

    await waitFor(() => expect(VNavigate).toHaveBeenCalledWith({ to: '/home' }))
    expect(FSignInMock).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ana@example.com', password: 'correct-horse' }),
    )
    expect(toast.error).not.toHaveBeenCalled()
  })
})
