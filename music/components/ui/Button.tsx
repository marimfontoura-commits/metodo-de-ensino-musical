import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  compact?: boolean
  loading?: boolean
  children: ReactNode
}

export function Button({
  variant = 'secondary',
  compact = false,
  loading = false,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = [
    'ui-button',
    `ui-button--${variant}`,
    compact ? 'ui-button--compact' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <button {...props} className={classes} disabled={disabled || loading} aria-busy={loading || undefined}>
      {loading ? 'Carregando…' : children}
    </button>
  )
}
