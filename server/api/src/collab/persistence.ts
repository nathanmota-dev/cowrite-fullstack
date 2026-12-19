import { eq } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import * as Y from 'yjs'
import { FRecordBatch } from '../common/telemetry/metrics'
import { FWithSpan } from '../common/telemetry/spans'
import { VDb } from '../db'
import { VDocUpdates, VDocuments } from '../db/schema'

export function FLoadDocument(VId: string) {
  return FWithSpan('collab.load', {}, async () => {
    const VRows = await VDb.select({ update: VDocUpdates.update })
      .from(VDocUpdates)
      .where(eq(VDocUpdates.documentId, VId))
      .orderBy(VDocUpdates.seq)
    const VDoc = new Y.Doc()
    for (const VRow of VRows) Y.applyUpdate(VDoc, VRow.update)
    return VDoc
  })
}

async function FWrite(VId: string, VUpdates: Uint8Array[]) {
  const VStart = performance.now()
  try {
    return await FWithSpan('collab.flush', {}, () =>
      VDb.transaction(async (VTx) => {
        // Lock the parent before inserting. A deleted document needs no retries.
        const VRows = await VTx.update(VDocuments)
          .set({ updatedAt: new Date() })
          .where(eq(VDocuments.id, VId))
          .returning({ id: VDocuments.id })
        if (!VRows.length) return false
        await VTx.insert(VDocUpdates).values({
          documentId: VId,
          update: Buffer.from(Y.mergeUpdates(VUpdates)),
        })
        return true
      }),
    )
  } finally {
    FRecordBatch((performance.now() - VStart) / 1000)
  }
}

interface IPendingUpdate {
  update: Uint8Array
  integrated?: Uint8Array
  onSaved?: () => void
}

export class CUpdateBuffer {
  private readonly VPending: IPendingUpdate[] = []
  private VTimer?: NodeJS.Timeout
  private VWriting?: Promise<boolean>
  constructor(
    private readonly VId: string,
    private readonly VLog: Pick<FastifyBaseLogger, 'warn'>,
  ) {}

  MAdd(VUpdate: Uint8Array, VOnSaved?: () => void, VIntegrated?: Uint8Array) {
    this.VPending.push({ update: VUpdate, onSaved: VOnSaved, integrated: VIntegrated })
    if (this.VPending.length >= 50 && !this.VWriting) void this.MFlush()
    else this.MSchedule()
  }

  private MSchedule() {
    this.VTimer ??= setTimeout(() => {
      this.VTimer = undefined
      void this.MFlush()
    }, 500)
  }

  async MFlush(): Promise<boolean> {
    while (this.VWriting) {
      if (!(await this.VWriting)) return false
    }
    clearTimeout(this.VTimer)
    this.VTimer = undefined
    if (!this.VPending.length) return true
    const VBatch = this.VPending.splice(0)
    this.VWriting = FWrite(
      this.VId,
      VBatch.flatMap(({ update: VUpdate, integrated: VIntegrated }) =>
        VIntegrated ? [VUpdate, VIntegrated] : [VUpdate],
      ),
    )
      .then(
        (VStored) => {
          if (VStored) for (const VEntry of VBatch) VEntry.onSaved?.()
          return true
        },
        () => {
          this.VPending.unshift(...VBatch)
          this.VLog.warn('collab flush failed, retrying')
          this.MSchedule()
          return false
        },
      )
      .finally(() => {
        this.VWriting = undefined
      })
    const VOk = await this.VWriting
    if (VOk && this.VPending.length >= 50) return this.MFlush()
    return VOk
  }

  async MReconcile(VDoc: Y.Doc) {
    return FWithSpan('collab.reconcile', {}, async () => {
      if (!(await this.MFlush())) return false
      const VStored = await FLoadDocument(this.VId)
      try {
        // Delete sets can be nonempty even when the log is complete. Only persist actual changes.
        VStored.on('update', (VUpdate: Uint8Array) => this.MAdd(VUpdate))
        Y.applyUpdate(VStored, Y.encodeStateAsUpdate(VDoc, Y.encodeStateVector(VStored)))
        return await this.MFlush()
      } finally {
        VStored.destroy()
      }
    })
  }
}
