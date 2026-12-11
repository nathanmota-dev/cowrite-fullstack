import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { VAuthClient } from '@/lib/auth-client'
import { RegisterForm } from './register-form'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/lib/auth-client', () => ({ VAuthClient: { signUp: { email: vi.fn() } } }))

const FSignUpMock = vi.mocked(VAuthClient.signUp.email)
const FOnRegistered = vi.fn()

function FFill(VEmail: string, VPassword: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: VEmail } })
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: VPassword } })
  fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
}

describe('RegisterForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    render(<RegisterForm onRegistered={FOnRegistered} />)
  })

  it('signs up without a name', async () => {
    FSignUpMock.mockResolvedValue({ data: {}, error: null } as never)

    FFill('ana@example.com', 'correct-horse')

    await waitFor(() => expect(FOnRegistered).toHaveBeenCalledWith('ana@example.com'))
    expect(FSignUpMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: '', email: 'ana@example.com', password: 'correct-horse' }),
    )
  })

  it('shows the password rule under the field', async () => {
    FFill('ana@example.com', 'short')

    expect(
      await screen.findByText('A senha precisa ter pelo menos 8 caracteres'),
    ).toBeInTheDocument()
    expect(FSignUpMock).not.toHaveBeenCalled()
  })

  it('toasts the API error', async () => {
    FSignUpMock.mockResolvedValue({ data: null, error: { status: 500 } } as never)

    FFill('ana@example.com', 'correct-horse')

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Não foi possível criar a conta agora. Tente de novo em instantes.',
      ),
    )
    expect(FOnRegistered).not.toHaveBeenCalled()
  })
})
