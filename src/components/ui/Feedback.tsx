import type { HTMLAttributes, ReactNode } from 'react'

export type FeedbackTone = 'info' | 'success' | 'error' | 'warning'

interface FeedbackProps extends HTMLAttributes<HTMLDivElement> {
  tone?: FeedbackTone
  children: ReactNode
}

export function Feedback({ tone = 'info', className = '', children, ...props }: FeedbackProps) {
  const role = tone === 'error' ? 'alert' : 'status'
  return <div {...props} className={`ui-feedback ui-feedback--${tone} ${className}`.trim()} role={role}>{children}</div>
}
