import type { HTMLAttributes, ReactNode } from 'react'

interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean
  children: ReactNode
}

export function Surface({ elevated = false, className = '', children, ...props }: SurfaceProps) {
  return <div {...props} className={`ui-surface${elevated ? ' ui-surface--elevated' : ''} ${className}`.trim()}>{children}</div>
}
