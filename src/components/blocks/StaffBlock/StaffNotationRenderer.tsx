import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import type { StaffBlockContent } from './types'
import type { StaffRenderedLayout } from './staffLayout'

interface StaffNotationRendererProps {
  content: StaffBlockContent
  description: string
  onLayout?: (layout: StaffRenderedLayout) => void
  authoringOverlay?: ReactNode
  authoringSurfaceRef?: Ref<HTMLDivElement>
}

export function StaffNotationRenderer({ content, description, onLayout, authoringOverlay, authoringSurfaceRef }: StaffNotationRendererProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [renderError, setRenderError] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }
    const target = container
    let disposed = false

    async function draw() {
      try {
        const { renderStaffWithVexFlow } = await import('./vexFlowAdapter')
        if (disposed) {
          return
        }
        const layout = renderStaffWithVexFlow(target, content, target.clientWidth)
        onLayout?.(layout)
        setRenderError(false)
      } catch {
        if (disposed) {
          return
        }
        target.replaceChildren()
        setRenderError(true)
      }
    }

    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(target)

    return () => {
      disposed = true
      observer.disconnect()
      target.replaceChildren()
    }
  }, [content, onLayout])

  return (
    <div className="staff-notation-frame">
      <div ref={authoringSurfaceRef} className="staff-notation-surface">
        <div ref={containerRef} className="staff-notation-svg" aria-hidden="true" />
        {authoringOverlay}
      </div>
      {renderError ? (
        <p className="staff-notation-fallback">Não foi possível desenhar a pauta. {description}</p>
      ) : null}
    </div>
  )
}
