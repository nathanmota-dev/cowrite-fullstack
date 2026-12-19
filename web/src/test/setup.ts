import { VI18n } from '@/i18n'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Existing UI assertions use Portuguese copy, independently of the test runner locale.
await VI18n.changeLanguage('pt-BR')

// Vitest runs without globals, so Testing Library does not unmount between tests on its own.
afterEach(() => cleanup())

// jsdom has no scrolling; the router restores the scroll position on every navigation.
window.scrollTo = () => {}

// jsdom lacks what Radix Select needs to open.
Element.prototype.scrollIntoView = () => {}
Element.prototype.hasPointerCapture = () => false

// jsdom has no layout; ProseMirror (the Tiptap editor) measures text to scroll to the cursor.
const FEmptyRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
const FEmptyRect = () => new DOMRect(0, 0, 0, 0)
Range.prototype.getClientRects = FEmptyRects
Range.prototype.getBoundingClientRect = FEmptyRect
Element.prototype.getClientRects = FEmptyRects
document.elementFromPoint = () => null
