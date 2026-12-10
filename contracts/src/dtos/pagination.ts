import { z } from 'zod'

/**
 * Query string of every paginated list.
 */
export const VPaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1).describe('Page number, starting at 1.'),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe('Items per page, between 1 and 100.'),
})

export type TPaginationQuery = z.infer<typeof VPaginationQuerySchema>

/**
 * Builds the response schema of a paginated list of `VItemSchema`.
 */
export function FPaginatedResponseSchema<TItem extends z.ZodType>(VItemSchema: TItem) {
  return z.object({
    items: z.array(VItemSchema),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int().describe('Total number of items across every page.'),
  })
}

export type TPaginatedResponse<TItem> = {
  items: TItem[]
  page: number
  pageSize: number
  total: number
}
