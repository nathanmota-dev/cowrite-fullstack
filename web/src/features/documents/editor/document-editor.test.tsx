import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { FPresenceColor } from '@/features/presence/presence-color'
import { DocumentEditor } from './document-editor'

const VBia = { id: '3d5f7a9b-1c2e-4f60-8a7b-9c0d1e2f3a4b', name: 'Bia' }
const VCleanup: (() => void)[] = []

afterEach(() => {
  for (const FDone of VCleanup.splice(0)) FDone()
})

/** A document with one paragraph, the person's awareness and someone else's, Bia's. */
function FSetup() {
  const VDoc = new Y.Doc()
  const VParagraph = new Y.XmlElement('paragraph')
  const VText = new Y.XmlText()
  VText.insert(0, 'Primeira linha')
  VParagraph.insert(0, [VText])
  VDoc.getXmlFragment('default').insert(0, [VParagraph])
  const VAwareness = new Awareness(VDoc)
  const VOther = new Awareness(new Y.Doc())
  VCleanup.push(() => {
    VAwareness.destroy()
    VOther.destroy()
  })
  /** Bia selects the text from `VFrom` to `VTo`, as the server relays it. */
  function FSelect(VFrom: number, VTo: number) {
    const FPosition = (VIndex: number) =>
      Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(VText, VIndex))
    VOther.setLocalState({
      user: VBia,
      cursor: { anchor: FPosition(VFrom), head: FPosition(VTo) },
    })
    applyAwarenessUpdate(VAwareness, encodeAwarenessUpdate(VOther, [VOther.clientID]), 'remote')
  }
  return { doc: VDoc, awareness: VAwareness, select: FSelect, other: VOther }
}

function FRender(VSetup: ReturnType<typeof FSetup>, VEditable: boolean) {
  return render(
    <DocumentEditor
      doc={VSetup.doc}
      awareness={VSetup.awareness}
      editable={VEditable}
      saveState="saved"
      failed={false}
      retry={() => {}}
    />,
  )
}

it("shows someone else's cursor and selection with the name and the avatar's color", async () => {
  const VSetup = FSetup()
  FRender(VSetup, true)
  act(() => VSetup.select(0, 8))

  const VLabel = await screen.findByText('Bia')
  const VColor = `var(--${FPresenceColor(VBia.id)})`
  expect(VLabel).toHaveClass('collaboration-carets__label')
  expect(VLabel.parentElement?.style.getPropertyValue('--caret-color')).toBe(VColor)
  const VSelection = document.querySelector('.collaboration-carets__selection')
  expect(VSelection).toHaveTextContent('Primeira')
  expect(VSelection?.getAttribute('style')).toContain(VColor)
})

it('removes the cursor of who left', async () => {
  const VSetup = FSetup()
  FRender(VSetup, true)
  act(() => VSetup.select(0, 0))
  await screen.findByText('Bia')

  act(() => {
    VSetup.other.setLocalState(null)
    applyAwarenessUpdate(
      VSetup.awareness,
      encodeAwarenessUpdate(VSetup.other, [VSetup.other.clientID]),
      'remote',
    )
  })

  await waitFor(() => expect(screen.queryByText('Bia')).toBeNull())
})

it('lets a read-only editor take focus, so the reader shares the cursor too', () => {
  const VSetup = FSetup()
  FRender(VSetup, false)

  const VContent = screen.getByLabelText('Conteúdo do documento')
  expect(VContent).toHaveAttribute('contenteditable', 'false')
  expect(VContent).toHaveAttribute('tabindex', '0')
  act(() => VContent.focus())
  expect(VContent).toHaveFocus()
})
