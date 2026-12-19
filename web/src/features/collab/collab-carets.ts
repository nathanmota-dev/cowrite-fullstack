import type { DecorationAttrs } from '@tiptap/pm/view'
import type { Awareness } from 'y-protocols/awareness'
import { FPresenceColor } from '@/features/presence/presence-color'
import { FTranslate as t } from '@/i18n'

/** How long a name stays over a cursor after it moves. The bar stays. */
export const VCaretLabelMs = 3_000

/** Shows a label again and restarts its timer, even when it had already faded. */
function FRestartLabel(VLabel: HTMLElement) {
  VLabel.style.animationName = 'none'
  // Reading the layout makes the browser drop the old animation before the next one starts.
  void VLabel.offsetWidth
  VLabel.style.animationName = ''
  VLabel.style.animationDelay = '0ms'
}

/** `user` of a cursor, as the server sets it from the session. */
interface ICaretUser {
  id?: unknown
  name?: unknown
}

/** Name over someone's cursor: "Sem nome" when the account has none. */
export function FCaretName(VUser: ICaretUser): string {
  return (typeof VUser.name === 'string' && VUser.name.trim()) || t('unnamed')
}

/** The person's presence color, the same as the avatar's: from the id the server set. */
export function FCaretColor(VUser: ICaretUser): string {
  return `var(--${FPresenceColor(typeof VUser.id === 'string' ? VUser.id : '')})`
}

/**
 * Builds the others' cursors and selections for the editor. Each cursor is a bar in the person's
 * color with the name above it; the name shows when the cursor moves and fades after
 * `VCaretLabelMs`, so it does not cover the text for good.
 */
export function FCaretRenderer(VAwareness: Awareness) {
  /** When each person's cursor last moved, by user id. */
  const VMovedAt = new Map<string, number>()
  /** The name labels on screen, to restart their timer when the cursor moves again. */
  const VLabels = new Map<string, Set<HTMLElement>>()

  function FOnChange(VChanges: { added: number[]; updated: number[] }) {
    const VStates = VAwareness.getStates()
    for (const VClient of [...VChanges.added, ...VChanges.updated]) {
      if (VClient === VAwareness.clientID) continue
      const VId = (VStates.get(VClient)?.user as ICaretUser | undefined)?.id
      if (typeof VId !== 'string') continue
      VMovedAt.set(VId, Date.now())
      // The editor may keep a cursor's element when it moves: its timer starts over.
      for (const VLabel of VLabels.get(VId) ?? []) {
        if (!VLabel.isConnected) VLabels.get(VId)?.delete(VLabel)
        else FRestartLabel(VLabel)
      }
    }
  }
  return {
    /** Follows the cursors' moves until the returned function is called. */
    watch() {
      VAwareness.on('change', FOnChange)
      return () => VAwareness.off('change', FOnChange)
    },
    render(VUser: ICaretUser): HTMLElement {
      const VId = typeof VUser.id === 'string' ? VUser.id : ''
      const VCaret = document.createElement('span')
      VCaret.className = 'collaboration-carets__caret'
      // Inside the text: a screen reader would read the name in the middle of a sentence.
      VCaret.setAttribute('aria-hidden', 'true')
      VCaret.style.setProperty('--caret-color', FCaretColor(VUser))
      const VLabel = document.createElement('span')
      VLabel.className = 'collaboration-carets__label'
      VLabel.textContent = FCaretName(VUser)
      // Built again for a change of someone else: the label keeps the time it has left.
      const VElapsed = Date.now() - (VMovedAt.get(VId) ?? Date.now())
      VLabel.style.animationDelay = `-${Math.min(VElapsed, VCaretLabelMs)}ms`
      VCaret.append(VLabel)
      const VSet = VLabels.get(VId) ?? new Set()
      VLabels.set(VId, VSet.add(VLabel))
      return VCaret
    },
    selectionRender(VUser: ICaretUser): DecorationAttrs {
      return {
        class: 'collaboration-carets__selection',
        style: `--caret-color: ${FCaretColor(VUser)}`,
      }
    },
  }
}
