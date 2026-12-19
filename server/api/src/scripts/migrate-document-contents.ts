import { pathToFileURL } from 'node:url'
import { getSchema } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { prosemirrorJSONToYDoc } from '@tiptap/y-tiptap'
import { eq } from 'drizzle-orm'
import * as Y from 'yjs'
import { VDb, VSql } from '../db'
import { VDocUpdates } from '../db/schema'

// Keep this in step with VExtensions in document-editor.tsx until the cutover.
const VSchema = getSchema([
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    blockquote: false,
    horizontalRule: false,
    link: false,
    strike: false,
    underline: false,
    undoRedo: false,
    trailingNode: false,
  }),
])

export async function FMigrateContents(VDryRun: boolean) {
  const VCounts = { converted: 0, skipped: 0, failed: 0 }
  const VRows = await VSql<{ documentId: string; content: Record<string, unknown> }[]>`
    select document_id as "documentId", content from document_contents
  `
  for (const { documentId: VId, content: VContent } of VRows) {
    try {
      const [VExisting] = await VDb.select({ seq: VDocUpdates.seq })
        .from(VDocUpdates)
        .where(eq(VDocUpdates.documentId, VId))
        .limit(1)
      if (VExisting) {
        VCounts.skipped++
        continue
      }
      VSchema.nodeFromJSON(VContent).check()
      const VDoc = prosemirrorJSONToYDoc(VSchema, VContent, 'default')
      const VData = Buffer.from(Y.encodeStateAsUpdate(VDoc))
      VDoc.destroy()
      if (!VDryRun) await VDb.insert(VDocUpdates).values({ documentId: VId, update: VData })
      VCounts.converted++
    } catch {
      console.error('Failed to convert document', VId)
      VCounts.failed++
    }
  }
  return VCounts
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const VDryRun = process.argv.includes('--dry-run')
    const VCounts = await FMigrateContents(VDryRun)
    console.log({ dryRun: VDryRun, ...VCounts })
    if (VCounts.failed) process.exitCode = 1
  } finally {
    await VSql.end()
  }
}
