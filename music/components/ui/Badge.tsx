import type { HTMLAttributes, ReactNode } from 'react'
import type { FeedbackTone } from './Feedback'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: FeedbackTone
  children: ReactNode
}

export function Badge({ tone, className = '', children, ...props }: BadgeProps) {
  return <span {...props} className={`ui-badge${tone ? ` ui-badge--${tone}` : ''} ${className}`.trim()}>{children}</span>
}
