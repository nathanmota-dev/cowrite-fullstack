import { z } from 'zod'

/**
 * Content of a document as the editor's JSON. Only the root is checked: the nodes inside belong
 * to the editor.
 */
export const VDocumentContentSchema = z
  .looseObject({
    type: z.literal('doc'),
    content: z.array(z.unknown()).optional(),
  })
  .describe('Editor JSON of the document: `{ type: "doc", content: [...] }`.')
  .meta({ id: 'DocumentContent' })

export type TDocumentContent = z.infer<typeof VDocumentContentSchema>

export const VDocumentContentResponseSchema = z
  .object({
    content: VDocumentContentSchema.nullable().describe(
      'The saved content. `null` until the first save.',
    ),
    updatedAt: z.iso.datetime().nullable().describe('When the content was last saved.'),
  })
  .meta({ id: 'DocumentContentResponse' })

export type TDocumentContentResponse = z.infer<typeof VDocumentContentResponseSchema>

export const VUpdateDocumentContentRequestSchema = z
  .object({
    content: VDocumentContentSchema,
  })
  .meta({ id: 'UpdateDocumentContentRequest' })

export type TUpdateDocumentContentRequest = z.infer<typeof VUpdateDocumentContentRequestSchema>
