import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest runs without globals, so Testing Library does not unmount between tests on its own.
afterEach(() => cleanup())

// jsdom has no scrolling; the router restores the scroll position on every navigation.
window.scrollTo = () => {}

// jsdom lacks what Radix Select needs to open.
Element.prototype.scrollIntoView = () => {}
Element.prototype.hasPointerCapture = () => false
