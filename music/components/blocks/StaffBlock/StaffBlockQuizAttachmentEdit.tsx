import type { StaffBlockData } from './types'
import { StaffBlockEdit } from './StaffBlockEdit'
import { StaffBlockProperties } from './StaffBlockProperties'

interface StaffBlockQuizAttachmentEditProps {
  block: StaffBlockData
  onChange: (next: StaffBlockData) => void
}

export function StaffBlockQuizAttachmentEdit({ block, onChange }: StaffBlockQuizAttachmentEditProps) {
  return (
    <div className="quiz-attachment-modal-editor">
      <StaffBlockEdit block={block} onChange={onChange} />
      <StaffBlockProperties block={block} onChange={onChange} />
    </div>
  )
}
