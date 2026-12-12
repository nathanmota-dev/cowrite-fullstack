import type { TDocumentResponse, TPaginatedResponse } from '@cowrite/contracts'
import { count, desc, eq } from 'drizzle-orm'
import { VDb } from '../db'
import { type TDocumentRow, VDocumentMembers, VDocuments, VUser } from '../db/schema'
import type { IResolvedDocumentAccess } from './document-access'
import { FNotifyPermissionChanged } from './permission-events'

export function FToDocumentResponse({
  document: VRow,
  ownerName: VOwnerName,
  role: VRole,
}: IResolvedDocumentAccess): TDocumentResponse {
  return {
    id: VRow.id,
    title: VRow.title,
    ownerId: VRow.ownerId,
    ownerName: VOwnerName,
    role: VRole,
    createdAt: VRow.createdAt.toISOString(),
    updatedAt: VRow.updatedAt.toISOString(),
  }
}

export async function FCreateDocument(VInput: {
  ownerId: string
  ownerName: string
  title?: string
}): Promise<TDocumentResponse> {
  const [VRow] = await VDb.insert(VDocuments)
    .values({ ownerId: VInput.ownerId, title: VInput.title ?? '' })
    .returning()
  return FToDocumentResponse({
    document: VRow as TDocumentRow,
    ownerName: VInput.ownerName,
    role: 'owner',
  })
}

interface IListDocumentsInput {
  userId: string
  page: number
  pageSize: number
}

/**
 * Documents the user owns, most recently changed first.
 */
export async function FListOwnedDocuments(
  VInput: IListDocumentsInput,
): Promise<TPaginatedResponse<TDocumentResponse>> {
  const VWhere = eq(VDocuments.ownerId, VInput.userId)
  const [VRows, [VTotal]] = await Promise.all([
    VDb.select({ document: VDocuments, ownerName: VUser.name })
      .from(VDocuments)
      .innerJoin(VUser, eq(VUser.id, VDocuments.ownerId))
      .where(VWhere)
      .orderBy(desc(VDocuments.updatedAt), desc(VDocuments.id))
      .limit(VInput.pageSize)
      .offset((VInput.page - 1) * VInput.pageSize),
    VDb.select({ value: count() }).from(VDocuments).where(VWhere),
  ])

  return {
    items: VRows.map((VRow) => FToDocumentResponse({ ...VRow, role: 'owner' })),
    page: VInput.page,
    pageSize: VInput.pageSize,
    total: VTotal?.value ?? 0,
  }
}

/**
 * Documents the user was invited to, most recently changed first. Opening a document by link
 * does not add it here.
 */
export async function FListSharedDocuments(
  VInput: IListDocumentsInput,
): Promise<TPaginatedResponse<TDocumentResponse>> {
  const VWhere = eq(VDocumentMembers.userId, VInput.userId)
  const [VRows, [VTotal]] = await Promise.all([
    VDb.select({ document: VDocuments, ownerName: VUser.name, role: VDocumentMembers.role })
      .from(VDocumentMembers)
      .innerJoin(VDocuments, eq(VDocuments.id, VDocumentMembers.documentId))
      .innerJoin(VUser, eq(VUser.id, VDocuments.ownerId))
      .where(VWhere)
      .orderBy(desc(VDocuments.updatedAt), desc(VDocuments.id))
      .limit(VInput.pageSize)
      .offset((VInput.page - 1) * VInput.pageSize),
    VDb.select({ value: count() }).from(VDocumentMembers).where(VWhere),
  ])

  return {
    items: VRows.map(FToDocumentResponse),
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
  await FNotifyPermissionChanged(VDocumentId)
}
