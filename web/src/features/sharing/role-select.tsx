import type { TShareRole } from '@cowrite/contracts'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { VRoleLabels, VShareRoles } from './share-roles'

interface IRoleSelectProps {
  value: TShareRole
  onChange: (VRole: TShareRole) => void
  /** Accessible name, for a select without a visible label. */
  label?: string
  id?: string
  disabled?: boolean
  className?: string
}

export function RoleSelect({ value, onChange, label, id, disabled, className }: IRoleSelectProps) {
  return (
    <Select
      value={value}
      onValueChange={(VValue) => onChange(VValue as TShareRole)}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {VShareRoles.map((VRole) => (
          <SelectItem key={VRole} value={VRole}>
            {VRoleLabels[VRole]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
