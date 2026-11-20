import type { ReactElement } from 'react'

interface TooltipProps {
  content: string
  children: ReactElement
}

export function Tooltip({ content, children }: TooltipProps) {
  return <span className="ui-tooltip"><span className="ui-tooltip-trigger">{children}</span><span className="ui-tooltip-content" role="tooltip">{content}</span></span>
}
