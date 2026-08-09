import type {
  StaffBeatMarker,
  StaffDuration,
  StaffEvent,
  StaffMeasure,
  StaffTimeSignatureNumerator,
} from './types'

const DURATION_UNITS: Record<StaffDuration, number> = {
  whole: 16,
  half: 8,
  quarter: 4,
  eighth: 2,
  sixteenth: 1,
}

export interface StaffMeasureRhythmStatus {
  state: 'complete' | 'incomplete' | 'exceeded'
  totalUnits: number
  expectedUnits: number
  differenceUnits: number
  message: string
}

export function getStaffEventsDurationUnits(events: StaffEvent[]): number {
  return events.reduce((total, event) => total + DURATION_UNITS[event.duration], 0)
}

export function getStaffAvailableBeatMarkers(measure: StaffMeasure): StaffBeatMarker[] {
  const markers: StaffBeatMarker[] = []
  let offsetUnits = 0

  measure.events.forEach((event, index) => {
    offsetUnits += DURATION_UNITS[event.duration]
    if (index < measure.events.length - 1) {
      markers.push({ measureId: measure.id, offsetUnits })
    }
  })

  return markers
}

function greatestCommonDivisor(a: number, b: number): number {
  let left = Math.abs(a)
  let right = Math.abs(b)
  while (right !== 0) {
    const remainder = left % right
    left = right
    right = remainder
  }
  return left || 1
}

export function formatStaffDurationUnits(units: number): string {
  if (units % 4 === 0) {
    return String(units / 4)
  }

  const divisor = greatestCommonDivisor(units, 4)
  return `${units / divisor}/${4 / divisor}`
}

export function getStaffMeasureRhythmStatus(
  measure: StaffMeasure,
  numerator: StaffTimeSignatureNumerator,
): StaffMeasureRhythmStatus {
  const totalUnits = getStaffEventsDurationUnits(measure.events)
  const expectedUnits = numerator * 4
  const differenceUnits = Math.abs(expectedUnits - totalUnits)

  if (totalUnits === expectedUnits) {
    return { state: 'complete', totalUnits, expectedUnits, differenceUnits: 0, message: 'Compasso completo.' }
  }

  const amount = formatStaffDurationUnits(differenceUnits)
  const unitLabel = differenceUnits <= 4 ? 'tempo' : 'tempos'
  if (totalUnits < expectedUnits) {
    const verb = differenceUnits <= 4 ? 'Falta' : 'Faltam'
    return {
      state: 'incomplete',
      totalUnits,
      expectedUnits,
      differenceUnits,
      message: `${verb} ${amount} ${unitLabel}.`,
    }
  }

  return {
    state: 'exceeded',
    totalUnits,
    expectedUnits,
    differenceUnits,
    message: `Excede em ${amount} ${unitLabel}.`,
  }
}
