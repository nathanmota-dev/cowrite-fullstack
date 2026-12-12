import { act, fireEvent, render, screen } from '@testing-library/react'
import { Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorToolbar } from './editor-toolbar'

let editor: Editor

function renderToolbar(content: string) {
  editor = new Editor({ extensions: [StarterKit], content })
  // Select the text of the first paragraph: "Texto" spans positions 1 to 6.
  editor.commands.setTextSelection({ from: 1, to: 6 })
  return render(<EditorToolbar editor={editor} />)
}

afterEach(() => editor.destroy())

describe('EditorToolbar', () => {
  it.each([
    ['Negrito', '<strong>'],
    ['Itálico', '<em>'],
    ['Código', '<code>'],
    ['Título 1', '<h1>'],
    ['Título 2', '<h2>'],
    ['Título 3', '<h3>'],
    ['Lista com marcadores', '<ul>'],
    ['Lista numerada', '<ol>'],
    ['Bloco de código', '<pre>'],
  ])('applies "%s" and marks the button as pressed', (label, tag) => {
    renderToolbar('<p>Texto</p>')
    const button = screen.getByRole('button', { name: label })
    expect(button).toHaveAttribute('aria-pressed', 'false')

    act(() => fireEvent.click(button))

    expect(editor.getHTML()).toContain(tag)
    expect(button).toHaveAttribute('aria-pressed', 'true')
  })

  it('undoes and redoes, and disables them when there is nothing to do', () => {
    renderToolbar('<p>Texto</p>')
    const undo = screen.getByRole('button', { name: 'Desfazer' })
    const redo = screen.getByRole('button', { name: 'Refazer' })
    expect(undo).toBeDisabled()

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Negrito' })))
    expect(undo).toBeEnabled()

    act(() => fireEvent.click(undo))
    expect(editor.getHTML()).not.toContain('<strong>')
    expect(redo).toBeEnabled()

    act(() => fireEvent.click(redo))
    expect(editor.getHTML()).toContain('<strong>')
  })

  it('keeps the focus in the editor when a button is pressed with the mouse', () => {
    renderToolbar('<p>Texto</p>')
    const enabled = screen
      .getAllByRole('button')
      .filter((button) => !button.hasAttribute('disabled'))
    expect(enabled.length).toBeGreaterThan(8)
    for (const button of enabled) {
      // A prevented mousedown keeps the button from taking the focus and the editor's cursor.
      expect(fireEvent.mouseDown(button)).toBe(false)
    }
  })

  it('shows the save status at the end of the bar', () => {
    editor = new Editor({ extensions: [StarterKit] })
    render(<EditorToolbar editor={editor} status={<span>Salvo</span>} />)
    expect(screen.getByRole('toolbar', { name: 'Formatação' })).toHaveTextContent('Salvo')
  })
})
