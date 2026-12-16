import type { TPresenceUser } from '@cowrite/contracts'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FPresenceColor } from '@/features/presence/presence-color'
import { PresenceAvatars } from './presence-avatars'

function person(name: string, index: number): TPresenceUser {
  return {
    userId: `0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a${String(index).padStart(2, '0')}`,
    name,
    isAnonymous: false,
  }
}

const me = person('Ana Lima', 0)

describe('PresenceAvatars', () => {
  it('shows nothing while nobody is known to be there', () => {
    const { container } = render(<PresenceAvatars users={[]} currentUserId={me.userId} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('puts the person first as "Você", with the initials and color of each one', () => {
    const guest = person('Coelho Anônimo', 1)
    const unnamed = person('', 2)

    render(<PresenceAvatars users={[guest, unnamed, me]} currentUserId={me.userId} />)

    const group = screen.getByRole('img', {
      name: 'No documento: Você, Coelho Anônimo e Sem nome',
    })
    const avatars = [...group.querySelectorAll<HTMLElement>('[data-slot=avatar-fallback]')]
    expect(avatars.map((avatar) => avatar.textContent)).toEqual(['AL', 'CA', ''])
    expect(avatars.map((avatar) => avatar.style.backgroundColor)).toEqual(
      [me, guest, unnamed].map((user) => `var(--${FPresenceColor(user.userId)})`),
    )
  })

  it('shows up to five avatars and counts the rest, with a lower limit on phones', () => {
    const others = Array.from({ length: 7 }, (_, index) => person(`Pessoa ${index}`, index + 1))

    render(<PresenceAvatars users={[me, ...others]} currentUserId={me.userId} />)

    const group = screen.getByRole('img')
    const avatars = [...group.querySelectorAll('[data-slot=avatar-fallback]')]
    expect(avatars).toHaveLength(5)
    expect(avatars.filter((avatar) => !avatar.closest('.max-sm\\:hidden'))).toHaveLength(2)
    expect(screen.getByText('+3')).toHaveClass('max-sm:hidden')
    expect(screen.getByText('+6')).toHaveClass('sm:hidden')
    expect(group).toHaveAccessibleName(/Pessoa 6/)
  })
})
