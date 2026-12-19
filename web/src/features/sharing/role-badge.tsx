import type { TDocumentRole } from '@cowrite/contracts'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { VRoleLabels } from './share-roles'

/** The person's role in a document. */
export function RoleBadge({ role }: { role: TDocumentRole }) {
  const { t } = useTranslation()
  return (
    <Badge variant="secondary">
      <span className="sr-only">{t('your_role')} </span>
      {t(VRoleLabels[role])}
    </Badge>
  )
}
