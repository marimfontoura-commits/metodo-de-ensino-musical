import type { StaffBlockContent } from './types'

export const STAFF_LAYOUT = {
  horizontalPadding: 12,
  minimumMeasureWidth: 260,
  rowHeight: 155,
  firstRowY: 28,
  minimumHeight: 190,
  bottomPadding: 18,
  firstMeasureLeadingWidth: 76,
  measureLeadingWidth: 28,
  notationEndPadding: 16,
  trebleFifthLineY: 40,
  diatonicStepHeight: 5,
} as const

export interface StaffMeasureLayout {
  measureIndex: number
  rowIndex: number
  x: number
  y: number
  width: number
  noteStartX: number
  notationWidth: number
}

export interface StaffLayoutResult {
  width: number
  height: number
  measuresPerRow: number
  measures: StaffMeasureLayout[]
}

export interface StaffRenderedEventLayout {
  eventId: string
  measureId: string
  measureIndex: number
  rowIndex: number
  headX: number
  headY: number
  headWidth: number
  hitbox: { x: number; y: number; width: number; height: number }
}

export interface StaffRenderedLayout extends StaffLayoutResult {
  events: StaffRenderedEventLayout[]
}

export function calculateStaffLayout(content: StaffBlockContent, availableWidth: number): StaffLayoutResult {
  const width = Math.max(300, Math.floor(availableWidth) || 300)
  const usableWidth = width - STAFF_LAYOUT.horizontalPadding * 2
  const measuresPerRow = Math.max(1, Math.floor(usableWidth / STAFF_LAYOUT.minimumMeasureWidth))
  const rowCount = Math.ceil(content.measures.length / measuresPerRow)
  const height = Math.max(
    STAFF_LAYOUT.minimumHeight,
    rowCount * STAFF_LAYOUT.rowHeight + STAFF_LAYOUT.bottomPadding,
  )
  const measures: StaffMeasureLayout[] = []

  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const rowStart = rowIndex * measuresPerRow
    const rowMeasures = content.measures.slice(rowStart, rowStart + measuresPerRow)
    const measureWidth = usableWidth / rowMeasures.length
    rowMeasures.forEach((_, rowMeasureIndex) => {
      const measureIndex = rowStart + rowMeasureIndex
      const x = STAFF_LAYOUT.horizontalPadding + rowMeasureIndex * measureWidth
      const leadingWidth = measureIndex === 0
        ? STAFF_LAYOUT.firstMeasureLeadingWidth
        : STAFF_LAYOUT.measureLeadingWidth
      measures.push({
        measureIndex,
        rowIndex,
        x,
        y: STAFF_LAYOUT.firstRowY + rowIndex * STAFF_LAYOUT.rowHeight,
        width: measureWidth,
        noteStartX: x + leadingWidth,
        notationWidth: Math.max(74, measureWidth - leadingWidth - STAFF_LAYOUT.notationEndPadding),
      })
    })
  }

  return { width, height, measuresPerRow, measures }
}
