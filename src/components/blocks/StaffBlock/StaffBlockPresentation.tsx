import { useMemo } from 'react'
import { describeStaff, normalizeStaffContent, type StaffBlockData } from './types'
import { StaffNotationRenderer } from './StaffNotationRenderer'
import type { StaffRenderedLayout } from './staffLayout'
import '../../../styles/blocks.css'

interface StaffBlockPresentationProps {
  block: StaffBlockData
  onLayout?: (layout: StaffRenderedLayout) => void
}

export function StaffBlockPresentation({ block, onLayout }: StaffBlockPresentationProps) {
  const content = useMemo(() => normalizeStaffContent(block.content), [block.content])
  const description = useMemo(() => describeStaff(content), [content])

  return (
    <figure className="staff-block" aria-label={description}>
      <StaffNotationRenderer content={content} description={description} onLayout={onLayout} />
      <figcaption className="visually-hidden">{description}</figcaption>
    </figure>
  )
}
