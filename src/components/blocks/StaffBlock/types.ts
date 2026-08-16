import type { BookBlock } from '../../../models/book'
import type { MusicLearnerInteraction } from '../music'

export const STAFF_BLOCK_TYPE = 'staff' as const

export type StaffClef = 'treble'
export type StaffTimeSignatureNumerator = 2 | 3 | 4
export type StaffTimeSignatureDenominator = 4
export type StaffStep = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'
export type StaffAccidental = 'none' | 'sharp' | 'flat' | 'natural' | 'double-sharp' | 'double-flat'
export type StaffDuration = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth'

export interface StaffNoteEvent {
  id: string
  type: 'note'
  step: StaffStep
  octave: number
  accidental: StaffAccidental
  duration: StaffDuration
}

export interface StaffRestEvent {
  id: string
  type: 'rest'
  duration: StaffDuration
}

export type StaffEvent = StaffNoteEvent | StaffRestEvent

export interface StaffMeasure {
  id: string
  events: StaffEvent[]
}

export interface StaffBlockContent {
  clef: StaffClef
  timeSignature: {
    numerator: StaffTimeSignatureNumerator
    denominator: StaffTimeSignatureDenominator
  }
  measures: StaffMeasure[]
}

export type StaffInteractionMode = 'static' | 'mark-beats'
export type StaffMarkerCountRule = 'exact' | 'minimum'

export interface StaffBeatMarker {
  measureId: string
  offsetUnits: number
}

export interface StaffLearnerAnswer {
  markers: StaffBeatMarker[]
}

export interface StaffBlockSettings {
  learnerInteraction?: MusicLearnerInteraction
  interactionMode?: StaffInteractionMode
  expectedBeatMarkers?: StaffBeatMarker[]
  showMarkerCounter?: boolean
  requiredMarkerCount?: number
  markerCountRule?: StaffMarkerCountRule
  playbackEnabledForLearner?: boolean
  tempoBpm?: number
}

export interface NormalizedStaffBlockSettings {
  learnerInteraction: MusicLearnerInteraction
  interactionMode: StaffInteractionMode
  expectedBeatMarkers: StaffBeatMarker[]
  showMarkerCounter: boolean
  requiredMarkerCount?: number
  markerCountRule: StaffMarkerCountRule
  playbackEnabledForLearner: boolean
  tempoBpm: number
}

export interface StaffBlockData extends BookBlock {
  type: typeof STAFF_BLOCK_TYPE
  content: StaffBlockContent
  settings: StaffBlockSettings
}

export const STAFF_STEPS: StaffStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
export const STAFF_DURATIONS: StaffDuration[] = ['whole', 'half', 'quarter', 'eighth', 'sixteenth']
export const STAFF_ACCIDENTALS: StaffAccidental[] = [
  'none',
  'sharp',
  'flat',
  'natural',
  'double-sharp',
  'double-flat',
]

export const STAFF_DURATION_LABELS: Record<StaffDuration, string> = {
  whole: 'semibreve',
  half: 'mínima',
  quarter: 'semínima',
  eighth: 'colcheia',
  sixteenth: 'semicolcheia',
}

export const STAFF_STEP_LABELS: Record<StaffStep, string> = {
  C: 'Dó',
  D: 'Ré',
  E: 'Mi',
  F: 'Fá',
  G: 'Sol',
  A: 'Lá',
  B: 'Si',
}

export const STAFF_ACCIDENTAL_LABELS: Record<StaffAccidental, string> = {
  none: 'sem acidente',
  sharp: 'sustenido',
  flat: 'bemol',
  natural: 'bequadro',
  'double-sharp': 'dobrado-sustenido',
  'double-flat': 'dobrado-bemol',
}

export const STAFF_ACCIDENTAL_SYMBOLS: Record<StaffAccidental, string> = {
  none: '',
  sharp: '♯',
  flat: '♭',
  natural: '♮',
  'double-sharp': '𝄪',
  'double-flat': '𝄫',
}

export const DEFAULT_STAFF_CONTENT: StaffBlockContent = {
  clef: 'treble',
  timeSignature: { numerator: 4, denominator: 4 },
  measures: [{ id: 'measure-1', events: [] }],
}

export const DEFAULT_STAFF_SETTINGS: NormalizedStaffBlockSettings = {
  learnerInteraction: 'disabled',
  interactionMode: 'static',
  expectedBeatMarkers: [],
  showMarkerCounter: true,
  markerCountRule: 'exact',
  playbackEnabledForLearner: false,
  tempoBpm: 90,
}

export function getStaffBeatMarkerKey(marker: StaffBeatMarker): string {
  return `${marker.measureId}:${marker.offsetUnits}`
}

export function normalizeStaffBeatMarkers(value: unknown): StaffBeatMarker[] {
  if (!Array.isArray(value)) {
    return []
  }

  const markers = value.flatMap((item) => {
    const raw = (item ?? {}) as Partial<StaffBeatMarker>
    const measureId = typeof raw.measureId === 'string' ? raw.measureId.trim() : ''
    const offsetUnits = Number(raw.offsetUnits)
    return measureId && Number.isInteger(offsetUnits) && offsetUnits > 0
      ? [{ measureId, offsetUnits }]
      : []
  })

  return Array.from(new Map(markers.map((marker) => [getStaffBeatMarkerKey(marker), marker])).values())
}

export function normalizeStaffSettings(value: unknown): NormalizedStaffBlockSettings {
  const raw = (value ?? {}) as StaffBlockSettings
  const enabled = raw.learnerInteraction === 'interactive-response' && raw.interactionMode === 'mark-beats'
  const required = Number(raw.requiredMarkerCount)
  const tempoBpm = Number(raw.tempoBpm)

  return {
    learnerInteraction: enabled ? 'interactive-response' : 'disabled',
    interactionMode: enabled ? 'mark-beats' : 'static',
    expectedBeatMarkers: normalizeStaffBeatMarkers(raw.expectedBeatMarkers),
    showMarkerCounter: typeof raw.showMarkerCounter === 'boolean' ? raw.showMarkerCounter : true,
    requiredMarkerCount: Number.isInteger(required) && required > 0 ? required : undefined,
    markerCountRule: raw.markerCountRule === 'minimum' ? 'minimum' : 'exact',
    playbackEnabledForLearner: raw.playbackEnabledForLearner === true,
    tempoBpm: Number.isFinite(tempoBpm) ? Math.max(30, Math.min(240, Math.round(tempoBpm))) : 90,
  }
}

function normalizeStableId(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

function normalizeDuration(value: unknown): StaffDuration {
  return STAFF_DURATIONS.includes(value as StaffDuration) ? value as StaffDuration : 'quarter'
}

function normalizeStep(value: unknown): StaffStep {
  return STAFF_STEPS.includes(value as StaffStep) ? value as StaffStep : 'C'
}

function normalizeOctave(value: unknown): number {
  const numeric = Number(value)
  return Number.isInteger(numeric) && numeric >= 3 && numeric <= 6 ? numeric : 4
}

function normalizeAccidental(value: unknown): StaffAccidental {
  return STAFF_ACCIDENTALS.includes(value as StaffAccidental) ? value as StaffAccidental : 'none'
}

function normalizeStaffEvent(value: unknown, index: number): StaffEvent {
  const raw = (value ?? {}) as Partial<StaffEvent>
  const id = normalizeStableId(raw.id, `event-${index + 1}`)

  if (raw.type === 'rest') {
    return { id, type: 'rest', duration: normalizeDuration(raw.duration) }
  }

  const note = raw as Partial<StaffNoteEvent>
  return {
    id,
    type: 'note',
    step: normalizeStep(note.step),
    octave: normalizeOctave(note.octave),
    accidental: normalizeAccidental(note.accidental),
    duration: normalizeDuration(note.duration),
  }
}

function uniqueStableId(value: unknown, fallback: string, seenIds: Set<string>): string {
  const base = normalizeStableId(value, fallback)
  let id = base
  let suffix = 2
  while (seenIds.has(id)) {
    id = `${base}-${suffix}`
    suffix += 1
  }
  seenIds.add(id)
  return id
}

function normalizeStaffMeasure(
  value: unknown,
  index: number,
  seenMeasureIds: Set<string>,
  seenEventIds: Set<string>,
): StaffMeasure {
  const raw = (value ?? {}) as Partial<StaffMeasure>
  const id = uniqueStableId(raw.id, `measure-${index + 1}`, seenMeasureIds)
  const events = Array.isArray(raw.events)
    ? raw.events.map(normalizeStaffEvent).map((event, eventIndex) => ({
        ...event,
        id: uniqueStableId(event.id, `${id}-event-${eventIndex + 1}`, seenEventIds),
      }))
    : []

  return { id, events }
}

export function normalizeStaffContent(value: unknown): StaffBlockContent {
  const raw = (value ?? {}) as Partial<StaffBlockContent> & { measure?: StaffMeasure }
  const rawTime = raw.timeSignature ?? DEFAULT_STAFF_CONTENT.timeSignature
  const numerator = rawTime.numerator === 2 || rawTime.numerator === 3 || rawTime.numerator === 4
    ? rawTime.numerator
    : DEFAULT_STAFF_CONTENT.timeSignature.numerator

  const rawMeasures = Array.isArray(raw.measures) && raw.measures.length > 0
    ? raw.measures
    : raw.measure
      ? [raw.measure]
      : DEFAULT_STAFF_CONTENT.measures
  const seenMeasureIds = new Set<string>()
  const seenEventIds = new Set<string>()
  const measures = rawMeasures.map((measure, index) =>
    normalizeStaffMeasure(measure, index, seenMeasureIds, seenEventIds))

  return {
    clef: 'treble',
    timeSignature: { numerator, denominator: 4 },
    measures,
  }
}

export function describeStaff(contentValue: unknown): string {
  const content = normalizeStaffContent(contentValue)
  const heading = `Pauta em clave de sol, compasso ${content.timeSignature.numerator} por 4.`
  const measures = content.measures.map((measure, index) => {
    if (measure.events.length === 0) {
      return `Compasso ${index + 1}: vazio.`
    }

    const events = measure.events.map((event) => {
      if (event.type === 'rest') {
        return `pausa de ${STAFF_DURATION_LABELS[event.duration]}`
      }

      const accidental = event.accidental === 'none' ? '' : ` ${STAFF_ACCIDENTAL_LABELS[event.accidental]}`
      return `${STAFF_STEP_LABELS[event.step]}${accidental} ${event.octave} ${STAFF_DURATION_LABELS[event.duration]}`
    })

    return `Compasso ${index + 1}: ${events.join(' e ')}.`
  })

  return `${heading} ${measures.join(' ')}`
}

export function summarizeStaffEvent(event: StaffEvent): string {
  if (event.type === 'rest') {
    return `Pausa — ${capitalizeStaffLabel(STAFF_DURATION_LABELS[event.duration])}`
  }

  const pitch = `${STAFF_STEP_LABELS[event.step]}${STAFF_ACCIDENTAL_SYMBOLS[event.accidental]}${event.octave}`
  return `Nota — ${pitch} — ${capitalizeStaffLabel(STAFF_DURATION_LABELS[event.duration])}`
}

export function capitalizeStaffLabel(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`
}
