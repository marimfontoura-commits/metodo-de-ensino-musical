import type { StaffBlockData } from './types'
import { StaffBlockPresentation } from './StaffBlockPresentation'

interface StaffBlockQuizAttachmentProps {
  block: StaffBlockData
}

export function StaffBlockQuizAttachment({ block }: StaffBlockQuizAttachmentProps) {
  return <StaffBlockPresentation block={block} playbackAudience="learner" />
}
