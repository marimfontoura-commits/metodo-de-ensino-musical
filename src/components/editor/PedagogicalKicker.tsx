import { PEDAGOGICAL_ROLE_LABELS, type PedagogicalRole } from './pedagogicalRoles'

interface PedagogicalKickerProps {
  role: PedagogicalRole
}

export function PedagogicalKicker({ role }: PedagogicalKickerProps) {
  return (
    <div className={`pedagogical-kicker pedagogical-kicker--${role}`}>
      <span>{PEDAGOGICAL_ROLE_LABELS[role]}</span>
      <span className="pedagogical-kicker-line" aria-hidden="true" />
    </div>
  )
}
