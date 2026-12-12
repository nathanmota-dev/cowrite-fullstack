import { z } from 'zod'

/**
 * Title of a document. An empty title means "untitled".
 */
export const VDocumentTitleSchema = z
  .string()
  .trim()
  .max(200, 'O título pode ter até 200 caracteres')
  .describe('Document title, up to 200 characters. Empty means untitled.')
