import type { TPresenceUser } from '@cowrite/contracts'
import { UserIcon } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from '@/components/ui/avatar'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { FPresenceColor } from '@/features/presence/presence-color'
import { FInitials, FPresenceName } from '@/features/presence/presence-name'
import { cn } from '@/lib/utils'

const VMaxAvatars = 5
/** On a phone the header also has to fit the logo and the actions. */
const VMaxAvatarsNarrow = 2

/**
 * Separates the overlapping avatars. `AvatarGroup` does it by `data-slot`, which the tooltip trigger
 * replaces.
 */
const VRing = 'ring-2 ring-background'

const VListFormat = new Intl.ListFormat('pt-BR')

interface IPresenceAvatarsProps {
  users: TPresenceUser[]
  currentUserId: string
}

/** Who has the document open: the person first, then the others in order of arrival. */
export function PresenceAvatars({ users, currentUserId }: IPresenceAvatarsProps) {
  if (users.length === 0) return null

  const people = [...users]
    .sort((a, b) => Number(b.userId === currentUserId) - Number(a.userId === currentUserId))
    .map((user) => ({ ...user, label: FPresenceName(user, currentUserId) }))

  return (
    <TooltipProvider>
      <AvatarGroup
        role="img"
        className="-space-x-1"
        aria-label={`No documento: ${VListFormat.format(people.map((person) => person.label))}`}
      >
        {people.slice(0, VMaxAvatars).map((person, index) => (
          <Tooltip key={person.userId}>
            <TooltipTrigger asChild>
              <Avatar className={cn(VRing, index >= VMaxAvatarsNarrow && 'max-sm:hidden')}>
                <AvatarFallback
                  className="text-xs font-semibold text-background"
                  style={{ backgroundColor: `var(--${FPresenceColor(person.userId)})` }}
                >
                  {FInitials(person.name) || <UserIcon className="size-4" />}
                </AvatarFallback>
              </Avatar>
            </TooltipTrigger>
            <TooltipContent>{person.label}</TooltipContent>
          </Tooltip>
        ))}
        <HiddenCount
          names={people.slice(VMaxAvatarsNarrow).map((person) => person.label)}
          className="sm:hidden"
        />
        <HiddenCount
          names={people.slice(VMaxAvatars).map((person) => person.label)}
          className="max-sm:hidden"
        />
      </AvatarGroup>
    </TooltipProvider>
  )
}

/** "+N" for the people without an avatar, with their names on hover. */
function HiddenCount({ names, className }: { names: string[]; className: string }) {
  if (names.length === 0) return null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <AvatarGroupCount className={cn(VRing, 'text-xs', className)}>
          +{names.length}
        </AvatarGroupCount>
      </TooltipTrigger>
      <TooltipContent>{VListFormat.format(names)}</TooltipContent>
    </Tooltip>
  )
}
