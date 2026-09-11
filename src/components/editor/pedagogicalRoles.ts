import type { BookBlock } from '../../models/book'
import { PIANO_BLOCK_TYPE, getPianoLearnerInteraction } from '../blocks/PianoBlock'
import { QUIZ_BLOCK_TYPE } from '../blocks/QuizBlock'
import { STAFF_BLOCK_TYPE, normalizeStaffSettings } from '../blocks/StaffBlock'

export type PedagogicalRole = 'activity' | 'experiment' | 'listen' | 'observe'

export const PEDAGOGICAL_ROLE_LABELS: Record<PedagogicalRole, string> = {
  activity: 'Atividade',
  experiment: 'Experimente',
  listen: 'Ouça',
  observe: 'Observe',
}

export function getPedagogicalRole(block: BookBlock): PedagogicalRole | null {
  if (block.type === QUIZ_BLOCK_TYPE) return 'activity'

  if (block.type === PIANO_BLOCK_TYPE) {
    return getPianoLearnerInteraction(block.settings) === 'disabled' ? 'observe' : 'experiment'
  }

  if (block.type === STAFF_BLOCK_TYPE) {
    const settings = normalizeStaffSettings(block.settings)
    if (settings.learnerInteraction !== 'disabled') return 'experiment'
    if (settings.playbackEnabledForLearner) return 'listen'
    return 'observe'
  }

  return null
}
