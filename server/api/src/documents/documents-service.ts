import type { TDocumentResponse, TDocumentRole, TPaginatedResponse } from '@cowrite/contracts'
import { count, desc, eq } from 'drizzle-orm'
import { VDb } from '../db'
import { type TDocumentRow, VDocuments } from '../db/schema'

export function FToDocumentResponse(VRow: TDocumentRow, VRole: TDocumentRole): TDocumentResponse {
  return {
    id: VRow.id,
    title: VRow.title,
    ownerId: VRow.ownerId,
    role: VRole,
    createdAt: VRow.createdAt.toISOString(),
    updatedAt: VRow.updatedAt.toISOString(),
  }
}

export async function FCreateDocument(VInput: {
  ownerId: string
  title?: string
}): Promise<TDocumentResponse> {
  const [VRow] = await VDb.insert(VDocuments)
    .values({ ownerId: VInput.ownerId, title: VInput.title ?? '' })
    .returning()
  return FToDocumentResponse(VRow as TDocumentRow, 'owner')
}

/**
 * Documents the user owns, most recently changed first.
 */
export async function FListOwnedDocuments(VInput: {
  userId: string
  page: number
  pageSize: number
}): Promise<TPaginatedResponse<TDocumentResponse>> {
  const VWhere = eq(VDocuments.ownerId, VInput.userId)
  const [VRows, [VTotal]] = await Promise.all([
    VDb.select()
      .from(VDocuments)
      .where(VWhere)
      .orderBy(desc(VDocuments.updatedAt), desc(VDocuments.id))
      .limit(VInput.pageSize)
      .offset((VInput.page - 1) * VInput.pageSize),
    VDb.select({ value: count() }).from(VDocuments).where(VWhere),
  ])

  return {
    items: VRows.map((VRow) => FToDocumentResponse(VRow, 'owner')),
    page: VInput.page,
    pageSize: VInput.pageSize,
    total: VTotal?.value ?? 0,
  }
}

export async function FRenameDocument(VDocumentId: string, VTitle: string): Promise<TDocumentRow> {
  const [VRow] = await VDb.update(VDocuments)
    .set({ title: VTitle })
    .where(eq(VDocuments.id, VDocumentId))
    .returning()
  return VRow as TDocumentRow
}

export async function FDeleteDocument(VDocumentId: string): Promise<void> {
  await VDb.delete(VDocuments).where(eq(VDocuments.id, VDocumentId))
}
