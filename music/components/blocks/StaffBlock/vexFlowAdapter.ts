import {
  Accidental,
  Formatter,
  Renderer,
  Stave,
  StaveNote,
  Voice,
} from 'vexflow/bravura'
import type { StaffAccidental, StaffBlockContent, StaffDuration, StaffEvent } from './types'
import { calculateStaffLayout, type StaffRenderedEventLayout, type StaffRenderedLayout } from './staffLayout'

const DURATION_TO_VEXFLOW: Record<StaffDuration, string> = {
  whole: 'w',
  half: 'h',
  quarter: 'q',
  eighth: '8',
  sixteenth: '16',
}

const ACCIDENTAL_TO_VEXFLOW: Record<Exclude<StaffAccidental, 'none'>, string> = {
  sharp: '#',
  flat: 'b',
  natural: 'n',
  'double-sharp': '##',
  'double-flat': 'bb',
}

function createVexFlowEvent(event: StaffEvent): StaveNote {
  const duration = `${DURATION_TO_VEXFLOW[event.duration]}${event.type === 'rest' ? 'r' : ''}`
  const key = event.type === 'rest' ? 'b/4' : `${event.step.toLowerCase()}/${event.octave}`
  const note = new StaveNote({ clef: 'treble', keys: [key], duration, autoStem: true })

  if (event.type === 'note' && event.accidental !== 'none') {
    note.addModifier(new Accidental(ACCIDENTAL_TO_VEXFLOW[event.accidental]), 0)
  }

  return note
}

export function renderStaffWithVexFlow(
  container: HTMLDivElement,
  content: StaffBlockContent,
  availableWidth: number,
): StaffRenderedLayout {
  container.replaceChildren()

  const layout = calculateStaffLayout(content, availableWidth)
  const renderer = new Renderer(container, Renderer.Backends.SVG)
  renderer.resize(layout.width, layout.height)

  const context = renderer.getContext()
  const renderedEvents: StaffRenderedEventLayout[] = []
  const renderedMeasures = layout.measures.map((measure) => ({ ...measure }))
  layout.measures.forEach((measureLayout) => {
      const measureIndex = measureLayout.measureIndex
      const measure = content.measures[measureIndex]
      const stave = new Stave(measureLayout.x, measureLayout.y, measureLayout.width)
      if (measureIndex === 0) {
        stave.addClef('treble').addTimeSignature(`${content.timeSignature.numerator}/4`)
      }
      stave.setContext(context).draw()

      const leadingWidth = stave.getNoteStartX() - measureLayout.x
      const notationWidth = Math.max(74, measureLayout.width - leadingWidth - 16)
      renderedMeasures[measureIndex] = {
        ...measureLayout,
        noteStartX: stave.getNoteStartX(),
        notationWidth,
      }

      if (measure.events.length === 0) {
        return
      }

      const notes = measure.events.map(createVexFlowEvent)
      const voice = new Voice({
        numBeats: content.timeSignature.numerator,
        beatValue: content.timeSignature.denominator,
      })
        .setMode(Voice.Mode.SOFT)
        .addTickables(notes)

      new Formatter().joinVoices([voice]).format([voice], notationWidth)
      voice.draw(context, stave)

      notes.forEach((note, eventIndex) => {
        const event = measure.events[eventIndex]
        const beginX = note.getNoteHeadBeginX()
        const endX = note.getNoteHeadEndX()
        const headX = (beginX + endX) / 2
        const headY = note.getYs()[0] ?? measureLayout.y + 60
        const headWidth = Math.max(10, endX - beginX)
        renderedEvents.push({
          eventId: event.id,
          measureId: measure.id,
          measureIndex,
          rowIndex: measureLayout.rowIndex,
          headX,
          headY,
          headWidth,
          hitbox: {
            x: headX - Math.max(14, headWidth / 2 + 5),
            y: headY - 18,
            width: Math.max(28, headWidth + 10),
            height: 36,
          },
        })
      })
  })

  return { ...layout, measures: renderedMeasures, events: renderedEvents }
}
