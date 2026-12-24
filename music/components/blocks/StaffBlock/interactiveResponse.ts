import type { BookBlock } from '../../../models/book'
import type {
  InteractiveExpectedAnswerState,
  InteractiveResourceReadiness,
  InteractiveResponseResult,
  InteractiveResponseStatus,
} from '../music'
import { isStaffBeatMarkerAvailable } from './beatMarkers'
import {
  STAFF_BLOCK_TYPE,
  getStaffBeatMarkerKey,
  normalizeStaffBeatMarkers,
  normalizeStaffContent,
  normalizeStaffSettings,
  type NormalizedStaffBlockSettings,
  type StaffLearnerAnswer,
} from './types'

export function isStaffInteractiveResponseValid(block: BookBlock): boolean {
  if (block.type !== STAFF_BLOCK_TYPE) return false
  const settings = normalizeStaffSettings(block.settings)
  return settings.learnerInteraction === 'interactive-response' && settings.interactionMode === 'mark-beats'
}

export function getStaffExpectedAnswerState(block: BookBlock): InteractiveExpectedAnswerState {
  if (block.type !== STAFF_BLOCK_TYPE) {
    return { hasExpectedAnswer: false, isValid: false, issues: ['O bloco não é uma Pauta.'] }
  }

  const content = normalizeStaffContent(block.content)
  const settings = normalizeStaffSettings(block.settings)
  const rawSettings = (block.settings ?? {}) as {
    expectedBeatMarkers?: unknown
    requiredMarkerCount?: unknown
  }
  const issues: string[] = []
  if (settings.expectedBeatMarkers.length === 0) issues.push('Defina as divisões corretas.')
  if (
    Array.isArray(rawSettings.expectedBeatMarkers) &&
    settings.expectedBeatMarkers.length !== rawSettings.expectedBeatMarkers.length
  ) {
    issues.push('O gabarito contém uma divisão inválida.')
  }
  if (settings.expectedBeatMarkers.some((marker) => !isStaffBeatMarkerAvailable(content, marker))) {
    issues.push('Existe uma divisão fora do intervalo do compasso.')
  }
  if (rawSettings.requiredMarkerCount !== undefined) {
    const required = Number(rawSettings.requiredMarkerCount)
    if (!Number.isInteger(required) || required <= 0) {
      issues.push('A quantidade exigida é inválida.')
    }
  }
  if (settings.markerCountRule === 'exact' && settings.requiredMarkerCount !== undefined &&
      settings.requiredMarkerCount !== settings.expectedBeatMarkers.length) {
    issues.push('A quantidade exigida não corresponde ao gabarito.')
  }

  return {
    hasExpectedAnswer: settings.expectedBeatMarkers.length > 0,
    isValid: issues.length === 0,
    issues,
  }
}

export function getStaffInteractiveResourceReadiness(block: BookBlock): InteractiveResourceReadiness {
  if (block.type !== STAFF_BLOCK_TYPE) return { isReady: false, issues: ['O bloco não é uma Pauta.'] }
  const content = normalizeStaffContent(block.content)
  const settings = normalizeStaffSettings(block.settings)
  const issues: string[] = []
  if (settings.learnerInteraction !== 'interactive-response' || settings.interactionMode !== 'mark-beats') {
    issues.push('A Pauta não está configurada como resposta interativa.')
  }
  if (content.measures.length === 0) issues.push('A Pauta deve possuir pelo menos um compasso.')
  issues.push(...getStaffExpectedAnswerState(block).issues)
  return { isReady: issues.length === 0, issues: Array.from(new Set(issues)) }
}

export function getStaffInteractiveResponseStatus(
  settings: NormalizedStaffBlockSettings,
  answer: StaffLearnerAnswer,
): InteractiveResponseStatus {
  const count = normalizeStaffBeatMarkers(answer.markers).length
  if (settings.expectedBeatMarkers.length === 0) {
    return {
      hasResponse: count > 0,
      isComplete: false,
      canSubmit: false,
      message: 'Esta questão ainda não possui resposta esperada configurada.',
    }
  }
  const required = settings.requiredMarkerCount ?? settings.expectedBeatMarkers.length
  const isComplete = settings.markerCountRule === 'minimum' ? count >= required : count === required
  const instruction = settings.markerCountRule === 'minimum'
    ? `Marque pelo menos ${required} ${required === 1 ? 'divisão' : 'divisões'} de tempo.`
    : `Marque exatamente ${required} ${required === 1 ? 'divisão' : 'divisões'} de tempo.`
  return { hasResponse: count > 0, isComplete, canSubmit: isComplete, message: isComplete ? undefined : instruction }
}

export function evaluateStaffInteractiveResponse(
  settings: NormalizedStaffBlockSettings,
  answer: StaffLearnerAnswer,
): InteractiveResponseResult {
  const status = getStaffInteractiveResponseStatus(settings, answer)
  const expected = new Set(settings.expectedBeatMarkers.map(getStaffBeatMarkerKey))
  const selected = new Set(normalizeStaffBeatMarkers(answer.markers).map(getStaffBeatMarkerKey))
  const missingCount = Array.from(expected).filter((key) => !selected.has(key)).length
  const extraCount = Array.from(selected).filter((key) => !expected.has(key)).length
  return {
    isComplete: status.isComplete,
    isCorrect: status.isComplete && missingCount === 0 && extraCount === 0 && expected.size === selected.size,
    missingCount,
    extraCount,
  }
}
