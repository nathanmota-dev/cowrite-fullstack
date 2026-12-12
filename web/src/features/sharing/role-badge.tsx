import type { TDocumentRole } from '@cowrite/contracts'
import { Badge } from '@/components/ui/badge'
import { VRoleLabels } from './share-roles'

/** The person's role in a document. */
export function RoleBadge({ role }: { role: TDocumentRole }) {
  return (
    <Badge variant="secondary">
      <span className="sr-only">Seu papel: </span>
      {VRoleLabels[role]}
    </Badge>
  )
}
