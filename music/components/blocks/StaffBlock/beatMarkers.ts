import { formatStaffDurationUnits, getStaffAvailableBeatMarkers } from './rhythm'
import {
  getStaffBeatMarkerKey,
  normalizeStaffContent,
  type StaffBeatMarker,
  type StaffBlockContent,
} from './types'

export interface StaffBeatMarkerPoint extends StaffBeatMarker {
  measureIndex: number
  measureUnits: number
}

export function getStaffBeatMarkerPoints(contentValue: unknown): StaffBeatMarkerPoint[] {
  const content = normalizeStaffContent(contentValue)
  const measureUnits = content.timeSignature.numerator * 4

  return content.measures.flatMap((measure, measureIndex) =>
    getStaffAvailableBeatMarkers(measure)
      .filter((marker) => marker.offsetUnits > 0 && marker.offsetUnits < measureUnits)
      .map((marker) => ({ ...marker, measureIndex, measureUnits })),
  )
}

export function isStaffBeatMarkerAvailable(content: StaffBlockContent, marker: StaffBeatMarker): boolean {
  const key = getStaffBeatMarkerKey(marker)
  return getStaffBeatMarkerPoints(content).some((point) => getStaffBeatMarkerKey(point) === key)
}

export function describeStaffBeatMarker(marker: StaffBeatMarker, contentValue: unknown): string {
  const content = normalizeStaffContent(contentValue)
  const measureIndex = content.measures.findIndex((measure) => measure.id === marker.measureId)
  return `Compasso ${measureIndex + 1}, após ${formatStaffDurationUnits(marker.offsetUnits)} tempo(s)`
}
