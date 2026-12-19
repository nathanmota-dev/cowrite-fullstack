import { afterEach, expect, it } from 'vitest'
import { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { FPresenceColor } from '@/features/presence/presence-color'
import { FCaretName, FCaretRenderer } from './collab-carets'

const VAna = { id: '0b8f8e8a-3c4d-4e5f-8a9b-1c2d3e4f5a6b', name: 'Ana' }
const VAwarenesses: Awareness[] = []

function FCreate() {
  const VAwareness = new Awareness(new Y.Doc())
  VAwarenesses.push(VAwareness)
  return { awareness: VAwareness, carets: FCaretRenderer(VAwareness) }
}

afterEach(() => {
  for (const VAwareness of VAwarenesses.splice(0)) VAwareness.destroy()
})

it("draws the cursor in the avatar's color with the name above it", () => {
  const VCaret = FCreate().carets.render(VAna)

  expect(VCaret).toHaveClass('collaboration-carets__caret')
  expect(VCaret).toHaveAttribute('aria-hidden', 'true')
  expect(VCaret.style.getPropertyValue('--caret-color')).toBe(`var(--${FPresenceColor(VAna.id)})`)
  expect(VCaret.querySelector('.collaboration-carets__label')).toHaveTextContent('Ana')
})

it('colors the selection the same, through the stylesheet', () => {
  expect(FCreate().carets.selectionRender(VAna)).toEqual({
    class: 'collaboration-carets__selection',
    style: `--caret-color: var(--${FPresenceColor(VAna.id)})`,
  })
})

it('names a person without a name "Sem nome"', () => {
  expect(FCaretName({ id: VAna.id, name: '  ' })).toBe('Sem nome')
  expect(FCaretName({})).toBe('Sem nome')
  expect(FCaretName(VAna)).toBe('Ana')
})

it('shows the name again when the cursor moves, and keeps it faded otherwise', () => {
  const { awareness: VAwareness, carets: VCarets } = FCreate()
  const FStop = VCarets.watch()
  const VCaret = VCarets.render(VAna)
  document.body.append(VCaret)
  const VLabel = VCaret.firstElementChild as HTMLElement
  VLabel.style.animationDelay = '-3000ms'

  // Another person's state changes: Ana's label stays as it was.
  VAwareness.emit('change', [{ added: [], updated: [], removed: [] }, 'remote'])
  expect(VLabel.style.animationDelay).toBe('-3000ms')

  VAwareness.states.set(7, { user: VAna, cursor: {} })
  VAwareness.emit('change', [{ added: [7], updated: [], removed: [] }, 'remote'])
  expect(VLabel.style.animationDelay).toBe('0ms')

  FStop()
  VCaret.remove()
})
