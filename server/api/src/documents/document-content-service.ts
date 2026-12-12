import type { TDocumentContent, TDocumentContentResponse } from '@cowrite/contracts'
import { eq } from 'drizzle-orm'
import { VDb } from '../db'
import { type TDocumentContentRow, VDocumentContents, VDocuments } from '../db/schema'

function FToContentResponse(VRow: TDocumentContentRow | undefined): TDocumentContentResponse {
  if (!VRow) return { content: null, updatedAt: null }
  return {
    content: VRow.content as TDocumentContent,
    updatedAt: VRow.updatedAt.toISOString(),
  }
}

/**
 * The saved content of a document, or `null` fields when it was never saved.
 */
export async function FGetDocumentContent(VDocumentId: string): Promise<TDocumentContentResponse> {
  const [VRow] = await VDb.select()
    .from(VDocumentContents)
    .where(eq(VDocumentContents.documentId, VDocumentId))
  return FToContentResponse(VRow)
}

/**
 * Replaces the content of a document (the last save wins) and bumps the document's `updatedAt`,
 * so the document list shows the edit.
 */
export async function FSaveDocumentContent(
  VDocumentId: string,
  VContent: TDocumentContent,
): Promise<TDocumentContentResponse> {
  return VDb.transaction(async (VTx) => {
    const VNow = new Date()
    const [VRow] = await VTx.insert(VDocumentContents)
      .values({ documentId: VDocumentId, content: VContent, updatedAt: VNow })
      .onConflictDoUpdate({
        target: VDocumentContents.documentId,
        set: { content: VContent, updatedAt: VNow },
      })
      .returning()
    await VTx.update(VDocuments).set({ updatedAt: VNow }).where(eq(VDocuments.id, VDocumentId))
    return FToContentResponse(VRow)
  })
}
