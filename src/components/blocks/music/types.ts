import type { BookBlock } from '../../../models/book'

export type MusicLearnerInteraction = 'disabled' | 'free-exploration' | 'interactive-response'

export interface InteractiveResourceReadiness {
  isReady: boolean
  issues: string[]
}

export interface InteractiveExpectedAnswerState {
  hasExpectedAnswer: boolean
  isValid: boolean
  issues: string[]
}

export interface InteractiveResponseResult {
  isCorrect: boolean
  isComplete: boolean
  missingCount?: number
  extraCount?: number
}

export interface InteractiveResponseStatus {
  hasResponse: boolean
  isComplete: boolean
  canSubmit: boolean
  message?: string
}

export interface InteractiveResponseController {
  hasResponse: () => boolean
  getStatus: () => InteractiveResponseStatus
  evaluate: () => InteractiveResponseResult
  reset: () => void
}

export interface InteractiveResponseComponentProps {
  block: BookBlock
  locked: boolean
  onControllerReady: (controller: InteractiveResponseController | null) => void
  onStatusChange: (status: InteractiveResponseStatus) => void
}

export interface InteractiveMusicResourceContract {
  getReadiness: (block: BookBlock) => InteractiveResourceReadiness
  getExpectedAnswerState: (block: BookBlock) => InteractiveExpectedAnswerState
  supportsPlayback?: boolean
}
