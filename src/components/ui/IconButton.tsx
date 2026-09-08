import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  children: ReactNode
}

export function IconButton({ label, className = '', children, ...props }: IconButtonProps) {
  return (
    <button {...props} className={`ui-icon-button ${className}`.trim()} aria-label={label} title={label}>
      {children}
    </button>
  )
}
