import { useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent, MouseEvent, PointerEvent } from 'react'
import { createId } from '../../../services/idService'
import { duplicateStaffEvent } from './mutations'
import { clampTempoBpm } from './playback'
import { getStaffEventsDurationUnits, getStaffMeasureRhythmStatus } from './rhythm'
import { calculateStaffLayout, STAFF_LAYOUT, type StaffMeasureLayout, type StaffRenderedLayout } from './staffLayout'
import {
  STAFF_ACCIDENTAL_LABELS,
  STAFF_DURATIONS,
  STAFF_DURATION_LABELS,
  STAFF_STEP_LABELS,
  normalizeStaffContent,
  normalizeStaffSettings,
  type StaffAccidental,
  type StaffBlockData,
  type StaffDuration,
  type StaffEvent,
  type StaffMeasure,
  type StaffNoteEvent,
  type StaffStep,
} from './types'
import { StaffBlockPresentation } from './StaffBlockPresentation'

type StaffVisualTool = 'select' | StaffDuration | 'rest' | 'sharp' | 'flat' | 'natural'

interface StaffVisualEditorProps {
  block: StaffBlockData
  onChange: (next: StaffBlockData) => void
}

interface StaffVisualTarget {
  measureIndex: number
  measureId: string
  insertionIndex: number
  x: number
  y: number
  pitch: { step: StaffStep; octave: number }
  eventType: 'note' | 'rest'
  duration: StaffDuration
  accidental: StaffAccidental
  valid: boolean
}

interface StaffDragState {
  eventId: string
  sourceMeasureId: string
}

interface StaffPointerDrag extends StaffDragState {
  startX: number
  startY: number
  started: boolean
}

const NOTE_TOOLS: Array<{ tool: StaffDuration; label: string; key: string }> = [
  { tool: 'whole', label: 'Semibreve', key: '5' },
  { tool: 'half', label: 'Mínima', key: '4' },
  { tool: 'quarter', label: 'Semínima', key: '3' },
  { tool: 'eighth', label: 'Colcheia', key: '2' },
  { tool: 'sixteenth', label: 'Semicolcheia', key: '1' },
]

const DURATION_KEYS: Record<string, StaffDuration> = {
  '1': 'sixteenth',
  '2': 'eighth',
  '3': 'quarter',
  '4': 'half',
  '5': 'whole',
}

function StaffDurationIcon({ duration }: { duration: StaffDuration }) {
  const hollow = duration === 'whole' || duration === 'half'
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <ellipse cx="10" cy="20" rx="6" ry="4" transform="rotate(-18 10 20)" fill={hollow ? 'white' : 'currentColor'} stroke="currentColor" strokeWidth="2" />
      {duration !== 'whole' ? <path d="M15 19V5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /> : null}
      {duration === 'eighth' || duration === 'sixteenth' ? <path d="M15 5c6 2 7 5 4 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /> : null}
      {duration === 'sixteenth' ? <path d="M15 10c5 1 6 4 3 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /> : null}
    </svg>
  )
}

function StaffRestIcon() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <path d="M17 4l-6 8 6 3-6 9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10" cy="24" r="2" fill="currentColor" />
    </svg>
  )
}

const ACCIDENTAL_TOOLS: Array<{ tool: StaffVisualTool; label: string }> = [
  { tool: 'sharp', label: 'Sustenido' },
  { tool: 'flat', label: 'Bemol' },
  { tool: 'natural', label: 'Bequadro' },
]

function durationUnits(duration: StaffDuration): number {
  return getStaffEventsDurationUnits([{ id: 'duration', type: 'rest', duration }])
}

function pitchFromY(relativeY: number, measureY: number): { step: StaffStep; octave: number } {
  const steps: StaffStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
  const c3Y = measureY + STAFF_LAYOUT.trebleFifthLineY + 17 * STAFF_LAYOUT.diatonicStepHeight
  const diatonicIndex = Math.max(0, Math.min(21, Math.round((c3Y - relativeY) / STAFF_LAYOUT.diatonicStepHeight)))
  return { step: steps[diatonicIndex % 7], octave: 3 + Math.floor(diatonicIndex / 7) }
}

function pitchY(pitch: { step: StaffStep; octave: number }, measureY: number): number {
  const stepIndex = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].indexOf(pitch.step)
  const diatonicIndex = (pitch.octave - 3) * 7 + stepIndex
  const c3Y = measureY + STAFF_LAYOUT.trebleFifthLineY + 17 * STAFF_LAYOUT.diatonicStepHeight
  return c3Y - diatonicIndex * STAFF_LAYOUT.diatonicStepHeight
}

function accidentalSymbol(accidental: StaffAccidental): string {
  if (accidental === 'sharp') return '♯'
  if (accidental === 'flat') return '♭'
  if (accidental === 'natural') return '♮'
  return ''
}

function restSymbol(duration: StaffDuration): string {
  if (duration === 'whole') return '𝄻'
  if (duration === 'half') return '𝄼'
  if (duration === 'eighth') return '𝄾'
  if (duration === 'sixteenth') return '𝄿'
  return '𝄽'
}

function shiftPitch(step: StaffStep, octave: number, delta: number): { step: StaffStep; octave: number } {
  const steps: StaffStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
  const diatonic = Math.max(0, Math.min(21, (octave - 3) * 7 + steps.indexOf(step) + delta))
  return { step: steps[diatonic % 7], octave: 3 + Math.floor(diatonic / 7) }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

export function StaffVisualEditor({ block, onChange }: StaffVisualEditorProps) {
  const content = useMemo(() => normalizeStaffContent(block.content), [block.content])
  const settings = useMemo(() => normalizeStaffSettings(block.settings), [block.settings])
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const pointerDragRef = useRef<StaffPointerDrag | null>(null)
  const suppressClickRef = useRef(false)
  const historyRef = useRef<{ past: StaffMeasure[][]; future: StaffMeasure[][] }>({ past: [], future: [] })
  const [renderedLayout, setRenderedLayout] = useState<StaffRenderedLayout | null>(null)
  const [activeTool, setActiveTool] = useState<StaffVisualTool>('select')
  const [lastDuration, setLastDuration] = useState<StaffDuration>('quarter')
  const [selectedEventId, setSelectedEventId] = useState('')
  const [popoverEventId, setPopoverEventId] = useState('')
  const [ghost, setGhost] = useState<StaffVisualTarget | null>(null)
  const [dragState, setDragState] = useState<StaffDragState | null>(null)
  const [moveFeedback, setMoveFeedback] = useState('')
  const [cursorPosition, setCursorPosition] = useState<{ measureIndex: number; x: number } | null>(null)
  const fallbackLayout = useMemo(() => calculateStaffLayout(content, 720), [content])
  const layout = renderedLayout ?? { ...fallbackLayout, events: [] }
  const selectedEventLocation = (() => {
    for (const measure of content.measures) {
      const event = measure.events.find((candidate) => candidate.id === selectedEventId)
      if (event) return { measure, event }
    }
    return null
  })()

  function updateMeasures(measures: StaffMeasure[]) {
    historyRef.current.past.push(content.measures.map((m) => ({ ...m, events: [...m.events] })))
    historyRef.current.future = []
    onChange({ ...block, content: { ...content, measures } })
  }

  function undo() {
    const past = historyRef.current.past
    if (past.length === 0) return
    historyRef.current.future.push(content.measures.map((m) => ({ ...m, events: [...m.events] })))
    const previous = past.pop()!
    onChange({ ...block, content: { ...content, measures: previous } })
    setSelectedEventId('')
    setPopoverEventId('')
    setMoveFeedback('Ação desfeita.')
  }

  function redo() {
    const future = historyRef.current.future
    if (future.length === 0) return
    historyRef.current.past.push(content.measures.map((m) => ({ ...m, events: [...m.events] })))
    const next = future.pop()!
    onChange({ ...block, content: { ...content, measures: next } })
    setSelectedEventId('')
    setPopoverEventId('')
    setMoveFeedback('Ação refeita.')
  }

  function updateEvent(measureId: string, eventId: string, updater: (event: StaffEvent) => StaffEvent) {
    updateMeasures(content.measures.map((measure) => measure.id === measureId
      ? { ...measure, events: measure.events.map((event) => event.id === eventId ? updater(event) : event) }
      : measure))
  }

  function removeEvent(measureId: string, eventId: string) {
    updateMeasures(content.measures.map((measure) => measure.id === measureId
      ? { ...measure, events: measure.events.filter((event) => event.id !== eventId) }
      : measure))
    setSelectedEventId('')
    setPopoverEventId('')
  }

  function duplicateEvent(measureId: string, eventId: string) {
    updateMeasures(content.measures.map((measure) => {
      if (measure.id !== measureId) return measure
      const index = measure.events.findIndex((event) => event.id === eventId)
      if (index < 0) return measure
      const duplicate = duplicateStaffEvent(measure.events[index])
      const events = [...measure.events]
      events.splice(index + 1, 0, duplicate)
      setSelectedEventId(duplicate.id)
      setPopoverEventId(duplicate.id)
      return { ...measure, events }
    }))
  }

  function getDraggedEvent(currentDrag: StaffDragState | null = dragState): StaffEvent | undefined {
    if (!currentDrag) return undefined
    return content.measures.find((measure) => measure.id === currentDrag.sourceMeasureId)
      ?.events.find((event) => event.id === currentDrag.eventId)
  }

  function eventHeadsForMeasure(measureId: string) {
    return layout.events
      .filter((event) => event.measureId === measureId)
      .sort((left, right) => left.headX - right.headX)
  }

  function resolveInsertion(clickX: number, measure: StaffMeasure, measureLayout: StaffMeasureLayout, currentDrag: StaffDragState | null) {
    const heads = eventHeadsForMeasure(measure.id).filter((event) => event.eventId !== currentDrag?.eventId)
    const insertionIndex = heads.findIndex((event) => clickX < event.headX)
    const index = insertionIndex < 0 ? heads.length : insertionIndex
    const previous = heads[index - 1]
    const next = heads[index]
    const x = previous && next
      ? (previous.headX + next.headX) / 2
      : previous
        ? Math.min(measureLayout.x + measureLayout.width - 18, previous.headX + 34)
        : next
          ? Math.max(measureLayout.noteStartX + 8, next.headX - 34)
          : measureLayout.noteStartX + Math.min(36, measureLayout.notationWidth / 2)
    return { insertionIndex: index, x }
  }

  function targetFromPointer(
    clientX: number,
    clientY: number,
    measureLayout: StaffMeasureLayout,
    currentDrag: StaffDragState | null = dragState,
  ): StaffVisualTarget | null {
    const canvasRect = canvasRef.current?.getBoundingClientRect()
    const measure = content.measures[measureLayout.measureIndex]
    if (!canvasRect || !measure) return null
    const relativeX = clientX - canvasRect.left
    const relativeY = clientY - canvasRect.top
    const draggedEvent = getDraggedEvent(currentDrag)
    const duration = draggedEvent?.duration ?? (STAFF_DURATIONS.includes(activeTool as StaffDuration)
      ? activeTool as StaffDuration
      : lastDuration)
    const eventType = draggedEvent?.type ?? (activeTool === 'rest' ? 'rest' : 'note')
    const pitch = pitchFromY(relativeY, measureLayout.y)
    const insertion = resolveInsertion(relativeX, measure, measureLayout, currentDrag)
    const accidental: StaffAccidental = draggedEvent?.type === 'note'
      ? draggedEvent.accidental
      : activeTool === 'sharp' || activeTool === 'flat' || activeTool === 'natural'
        ? activeTool
        : 'none'
    const targetEvents = measure.events.filter((event) => event.id !== currentDrag?.eventId)
    const capacity = getStaffMeasureRhythmStatus({ ...measure, events: targetEvents }, content.timeSignature.numerator)
    const valid = capacity.totalUnits + durationUnits(duration) <= capacity.expectedUnits
    return {
      measureIndex: measureLayout.measureIndex,
      measureId: measure.id,
      insertionIndex: insertion.insertionIndex,
      x: insertion.x,
      y: eventType === 'rest' ? measureLayout.y + 64 : pitchY(pitch, measureLayout.y),
      pitch,
      eventType,
      duration,
      accidental,
      valid,
    }
  }

  function findInsertionMeasure(startIndex: number, duration: StaffDuration): number {
    const units = durationUnits(duration)
    let targetIndex = startIndex
    while (targetIndex < content.measures.length) {
      const rhythm = getStaffMeasureRhythmStatus(content.measures[targetIndex], content.timeSignature.numerator)
      if (rhythm.state !== 'complete' && rhythm.totalUnits + units <= rhythm.expectedUnits) return targetIndex
      targetIndex += 1
    }
    return targetIndex
  }

  function insertFromTarget(target: StaffVisualTarget) {
    const targetIndex = findInsertionMeasure(target.measureIndex, target.duration)
    const measures = content.measures.map((measure) => ({ ...measure, events: [...measure.events] }))
    if (targetIndex >= measures.length) measures.push({ id: createId('measure'), events: [] })
    const event: StaffEvent = target.eventType === 'rest'
      ? { id: createId('staff-rest'), type: 'rest', duration: target.duration }
      : {
          id: createId('staff-note'),
          type: 'note',
          ...target.pitch,
          accidental: target.accidental,
          duration: target.duration,
        }
    const insertionIndex = targetIndex === target.measureIndex ? target.insertionIndex : measures[targetIndex].events.length
    measures[targetIndex].events.splice(insertionIndex, 0, event)
    updateMeasures(measures)
    setSelectedEventId(event.id)
    setPopoverEventId('')
    setGhost(null)
  }

  function moveDraggedEvent(target: StaffVisualTarget, currentDrag: StaffDragState | null = dragState) {
    if (!currentDrag || !target.valid) {
      setMoveFeedback('O evento não cabe no compasso de destino. Movimento cancelado.')
      return
    }
    const measures = content.measures.map((measure) => ({ ...measure, events: [...measure.events] }))
    const source = measures.find((measure) => measure.id === currentDrag.sourceMeasureId)
    const sourceIndex = source?.events.findIndex((event) => event.id === currentDrag.eventId) ?? -1
    if (!source || sourceIndex < 0) return
    const [original] = source.events.splice(sourceIndex, 1)
    const destination = measures[target.measureIndex]
    if (!destination) return
    const moved: StaffEvent = original.type === 'note'
      ? { ...original, step: target.pitch.step, octave: target.pitch.octave }
      : original
    const insertionIndex = clamp(target.insertionIndex, 0, destination.events.length)
    destination.events.splice(insertionIndex, 0, moved)
    updateMeasures(measures)
    setSelectedEventId(moved.id)
    setPopoverEventId('')
    setMoveFeedback('Evento movido.')
  }

  function handlePointerMove(event: MouseEvent<HTMLButtonElement>, measureLayout: StaffMeasureLayout) {
    if (!dragState && activeTool === 'select') return
    const target = targetFromPointer(event.clientX, event.clientY, measureLayout)
    setGhost(target)
    if (target && !dragState) {
      setCursorPosition({ measureIndex: target.measureIndex, x: target.x })
    }
  }

  function handleMeasureClick(event: MouseEvent<HTMLButtonElement>, measureLayout: StaffMeasureLayout) {
    if (dragState || activeTool === 'select') return
    const target = targetFromPointer(event.clientX, event.clientY, measureLayout)
    if (target) insertFromTarget(target)
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>, measureLayout: StaffMeasureLayout) {
    if (!dragState) return
    event.preventDefault()
    setGhost(targetFromPointer(event.clientX, event.clientY, measureLayout))
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>, measureLayout: StaffMeasureLayout) {
    if (!dragState) return
    event.preventDefault()
    const target = targetFromPointer(event.clientX, event.clientY, measureLayout)
    if (target) moveDraggedEvent(target)
    setGhost(null)
    setDragState(null)
  }

  function measureLayoutAtPointer(clientX: number, clientY: number): StaffMeasureLayout | undefined {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return undefined
    const x = clientX - rect.left
    const y = clientY - rect.top
    return layout.measures.find((measure) =>
      x >= measure.x && x <= measure.x + measure.width && y >= measure.y + 10 && y <= measure.y + 130)
  }

  function beginPointerDrag(event: PointerEvent<HTMLButtonElement>, staffEvent: StaffEvent, measure: StaffMeasure) {
    if (activeTool !== 'select' || event.button !== 0) return
    pointerDragRef.current = {
      eventId: staffEvent.id,
      sourceMeasureId: measure.id,
      startX: event.clientX,
      startY: event.clientY,
      started: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function continuePointerDrag(event: PointerEvent<HTMLButtonElement>) {
    const pointerDrag = pointerDragRef.current
    if (!pointerDrag) return
    const distance = Math.hypot(event.clientX - pointerDrag.startX, event.clientY - pointerDrag.startY)
    if (!pointerDrag.started && distance < 5) return
    if (!pointerDrag.started) {
      pointerDrag.started = true
      setDragState({ eventId: pointerDrag.eventId, sourceMeasureId: pointerDrag.sourceMeasureId })
      setSelectedEventId(pointerDrag.eventId)
      setPopoverEventId('')
      setMoveFeedback('')
    }
    const measureLayout = measureLayoutAtPointer(event.clientX, event.clientY)
    setGhost(measureLayout ? targetFromPointer(event.clientX, event.clientY, measureLayout, pointerDrag) : null)
  }

  function finishPointerDrag(event: PointerEvent<HTMLButtonElement>) {
    const pointerDrag = pointerDragRef.current
    pointerDragRef.current = null
    if (!pointerDrag?.started) return
    suppressClickRef.current = true
    window.setTimeout(() => { suppressClickRef.current = false }, 0)
    const measureLayout = measureLayoutAtPointer(event.clientX, event.clientY)
    const target = measureLayout ? targetFromPointer(event.clientX, event.clientY, measureLayout, pointerDrag) : null
    if (target) {
      moveDraggedEvent(target, pointerDrag)
    } else {
      setMoveFeedback('Destino inválido. Movimento cancelado.')
    }
    setGhost(null)
    setDragState(null)
  }

  function chooseTool(tool: StaffVisualTool) {
    if (tool === 'select' && activeTool === 'select' && selectedEventId) {
      setSelectedEventId('')
      setPopoverEventId('')
      setMoveFeedback('')
      return
    }
    setActiveTool(tool)
    if (STAFF_DURATIONS.includes(tool as StaffDuration)) setLastDuration(tool as StaffDuration)
    setPopoverEventId('')
    setGhost(null)
    if (tool === 'select') setCursorPosition(null)
  }

  function chooseDuration(duration: StaffDuration) {
    if (selectedEventLocation && activeTool === 'select') {
      updateEvent(selectedEventLocation.measure.id, selectedEventLocation.event.id, (event) => ({ ...event, duration }))
      setMoveFeedback(`Duração alterada para ${STAFF_DURATION_LABELS[duration].toLowerCase()}.`)
      return
    }
    chooseTool(duration)
  }

  function chooseAccidental(tool: 'sharp' | 'flat' | 'natural') {
    if (selectedEventLocation?.event.type === 'note' && activeTool === 'select') {
      const note = selectedEventLocation.event as StaffNoteEvent
      const next: StaffAccidental = note.accidental === tool ? 'none' : tool
      updateEvent(selectedEventLocation.measure.id, note.id, (event) => ({
        ...(event as StaffNoteEvent),
        accidental: next,
      }))
      setMoveFeedback(next === 'none' ? 'Acidente removido.' : `${STAFF_ACCIDENTAL_LABELS[tool]} aplicado.`)
      return
    }
    chooseTool(tool)
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const inputTarget = event.target as HTMLElement | null
      const inInput = inputTarget?.matches('input, textarea, select, [contenteditable="true"]')

      // Undo/Redo — ativo mesmo dentro de inputs
      if ((event.ctrlKey || event.metaKey) && event.key === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
        return
      }
      if ((event.ctrlKey || event.metaKey) && (event.key === 'y' || (event.key === 'z' && event.shiftKey))) {
        event.preventDefault()
        redo()
        return
      }

      if (inInput) return

      // Escape: fecha o popover primeiro; se já fechado, deseleciona
      if (event.key === 'Escape') {
        if (popoverEventId) {
          setPopoverEventId('')
          return
        }
        if (selectedEventLocation) {
          setSelectedEventId('')
          setMoveFeedback('')
          return
        }
      }

      // Delete/Backspace: remover evento selecionado
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedEventLocation) {
        event.preventDefault()
        removeEvent(selectedEventLocation.measure.id, selectedEventLocation.event.id)
        setMoveFeedback('Evento excluído.')
        return
      }

      // Atalhos numéricos de duração (1–5)
      if (DURATION_KEYS[event.key]) {
        event.preventDefault()
        chooseDuration(DURATION_KEYS[event.key])
        return
      }

      // Navegação entre eventos com ← →
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && activeTool === 'select' && selectedEventId) {
        const allEvents = content.measures.flatMap((m) => m.events)
        const currentIndex = allEvents.findIndex((e) => e.id === selectedEventId)
        if (currentIndex < 0) return
        event.preventDefault()
        const nextIndex = event.key === 'ArrowLeft' ? currentIndex - 1 : currentIndex + 1
        if (nextIndex >= 0 && nextIndex < allEvents.length) {
          setSelectedEventId(allEvents[nextIndex].id)
          setPopoverEventId('')
        }
        return
      }

      // ↑/↓ para alterar pitch da nota selecionada
      if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && activeTool === 'select' && selectedEventLocation?.event.type === 'note') {
        event.preventDefault()
        const note = selectedEventLocation.event as StaffNoteEvent
        const { step, octave } = shiftPitch(note.step, note.octave, event.key === 'ArrowUp' ? 1 : -1)
        updateEvent(selectedEventLocation.measure.id, note.id, (e) => ({ ...(e as StaffNoteEvent), step, octave }))
        setMoveFeedback(`Pitch: ${step}${octave}.`)
        return
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  const ghostLedgerLines = ghost && ghost.eventType === 'note'
    ? Array.from({ length: 12 }, (_, index) => layout.measures[ghost.measureIndex].y + 20 + index * 10)
      .filter((lineY) => (ghost.y < layout.measures[ghost.measureIndex].y + 40 && lineY <= layout.measures[ghost.measureIndex].y + 30 && lineY >= ghost.y - 2) ||
        (ghost.y > layout.measures[ghost.measureIndex].y + 80 && lineY >= layout.measures[ghost.measureIndex].y + 90 && lineY <= ghost.y + 2))
    : []

  return (
    <section className="staff-visual-editor" aria-label="Edição visual da pauta" onClick={() => setPopoverEventId('')}>
      <div className="staff-visual-toolbar" role="toolbar" aria-label="Ferramentas da pauta">
        <div className="staff-tool-group is-mode">
          <span className="staff-tool-group-label">Modo</span>
          <button type="button" aria-pressed={activeTool === 'select'} className={activeTool === 'select' ? 'is-active' : ''} onClick={() => chooseTool('select')} title="Selecionar e mover notas">Selecionar</button>
        </div>
        <div className="staff-tool-group">
          <span className="staff-tool-group-label">Histórico</span>
          <div className="staff-tool-row">
            <button type="button" className="staff-history-tool" onClick={undo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer">↩</button>
            <button type="button" className="staff-history-tool" onClick={redo} title="Refazer (Ctrl+Y)" aria-label="Refazer">↪</button>
          </div>
        </div>
        <div className="staff-tool-group">
          <span className="staff-tool-group-label">Notas</span>
          <div className="staff-tool-row">
            {NOTE_TOOLS.map(({ tool, label, key }) => (
              <button key={tool} type="button" aria-label={label} title={`${label} (${key})`} aria-pressed={activeTool === tool} className={`staff-music-tool${activeTool === tool ? ' is-active' : ''}`} onClick={() => chooseDuration(tool)}>
                <StaffDurationIcon duration={tool} />
              </button>
            ))}
          </div>
        </div>
        <div className="staff-tool-group">
          <span className="staff-tool-group-label">Pausa</span>
          <button type="button" aria-label="Inserir pausa" title={`Pausa de ${STAFF_DURATION_LABELS[lastDuration].toLowerCase()}`} aria-pressed={activeTool === 'rest'} className={`staff-music-tool${activeTool === 'rest' ? ' is-active' : ''}`} onClick={() => chooseTool('rest')}><StaffRestIcon /></button>
        </div>
        <div className="staff-tool-group">
          <span className="staff-tool-group-label">Acidentes</span>
          <div className="staff-tool-row">
            {ACCIDENTAL_TOOLS.map(({ tool, label }) => (
              <button key={tool} type="button" aria-label={label} title={label} aria-pressed={activeTool === tool} className={`staff-music-tool${activeTool === tool ? ' is-active' : ''}`} onClick={() => chooseAccidental(tool as 'sharp' | 'flat' | 'natural')}><span aria-hidden="true">{accidentalSymbol(tool as StaffAccidental)}</span></button>
            ))}
          </div>
        </div>
      </div>

      <p className="staff-tool-hint">
        {selectedEventLocation && activeTool === 'select'
          ? `${selectedEventLocation.event.type === 'note' ? 'Nota' : 'Pausa'} selecionada. ←/→ navega entre eventos${selectedEventLocation.event.type === 'note' ? ', ↑/↓ altera o pitch' : ''}. Teclas 1–5 mudam a duração. Delete exclui. Esc para sair.`
          : activeTool === 'select'
            ? 'Clique em uma nota para selecionar. Arraste para reposicionar. Teclas 1–5 selecionam a duração. Ctrl+Z desfaz.'
            : 'Passe o mouse sobre a pauta para prever a posição e clique para inserir. Teclas 1–5 mudam a duração.'}
      </p>
      <p className="staff-move-feedback" role="status" aria-live="polite">{moveFeedback}</p>
      <div className="staff-visual-canvas" onMouseLeave={() => { if (!dragState) setGhost(null) }}>
        <StaffBlockPresentation
          block={{ ...block, content, settings }}
          playbackAudience="teacher"
          onLayout={setRenderedLayout}
          authoringSurfaceRef={canvasRef}
          onChangeTempoBpm={(nextTempoBpm) => onChange({
            ...block,
            settings: {
              ...settings,
              tempoBpm: clampTempoBpm(nextTempoBpm),
            },
          })}
          authoringOverlay={<div className="staff-authoring-overlay" style={{ height: layout.height }}>
          {layout.measures.map((measureLayout) => (
            <button
              key={`measure-${measureLayout.measureIndex}`}
              type="button"
              className={`staff-measure-click-target${ghost?.measureIndex === measureLayout.measureIndex ? ' is-target' : ''}`}
              style={{ left: measureLayout.x, top: measureLayout.y + 10, width: measureLayout.width, height: 120 }}
              aria-label={`Inserir ou mover evento no compasso ${measureLayout.measureIndex + 1}`}
              onMouseMove={(event) => handlePointerMove(event, measureLayout)}
              onClick={(event) => handleMeasureClick(event, measureLayout)}
              onDragOver={(event) => handleDragOver(event, measureLayout)}
              onDrop={(event) => handleDrop(event, measureLayout)}
            />
          ))}

          {layout.events.map((eventLayout) => {
            const measure = content.measures[eventLayout.measureIndex]
            const staffEvent = measure?.events.find((event) => event.id === eventLayout.eventId)
            if (!measure || !staffEvent) return null
            const selected = selectedEventId === staffEvent.id
            const popoverOpen = popoverEventId === staffEvent.id
            const deleteX = clamp(eventLayout.headX + eventLayout.headWidth / 2 + 15, 14, layout.width - 14)
            const deleteY = clamp(eventLayout.headY - 27, 14, layout.height - 14)
            const popoverX = clamp(eventLayout.headX + 18, 8, Math.max(8, layout.width - 270))
            const popoverY = clamp(eventLayout.headY + 18, 8, Math.max(8, layout.height - 170))
            return (
              <div key={staffEvent.id} className="staff-event-overlay" style={{ left: eventLayout.headX, top: eventLayout.headY }}>
                <button
                  type="button"
                  className={`staff-event-hit${selected ? ' is-selected' : ''}`}
                  style={{ width: eventLayout.hitbox.width, height: eventLayout.hitbox.height }}
                  aria-label={`${staffEvent.type === 'note' ? `${STAFF_STEP_LABELS[staffEvent.step]} ${staffEvent.octave}` : 'Pausa'}, ${STAFF_DURATION_LABELS[staffEvent.duration]}`}
                  onPointerDown={(event) => beginPointerDrag(event, staffEvent, measure)}
                  onPointerMove={continuePointerDrag}
                  onPointerUp={finishPointerDrag}
                  onPointerCancel={() => { pointerDragRef.current = null; setDragState(null); setGhost(null) }}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move'
                    setDragState({ eventId: staffEvent.id, sourceMeasureId: measure.id })
                    setSelectedEventId(staffEvent.id)
                    setPopoverEventId('')
                    setMoveFeedback('')
                  }}
                  onDragEnd={() => { setDragState(null); setGhost(null) }}
                  onClick={(event) => {
                    event.stopPropagation()
                    if (suppressClickRef.current) return
                    setSelectedEventId(staffEvent.id)
                    // Primeiro clique: apenas seleciona (sem popover)
                    // Segundo clique na nota já selecionada: abre/fecha o popover
                    setPopoverEventId(selected ? (popoverOpen ? '' : staffEvent.id) : '')
                  }}
                />
                <button
                  type="button"
                  className="staff-hover-remove"
                  style={{ left: deleteX - eventLayout.headX, top: deleteY - eventLayout.headY }}
                  aria-label={`Excluir ${staffEvent.type === 'note' ? 'nota' : 'pausa'}`}
                  onClick={(event) => { event.stopPropagation(); removeEvent(measure.id, staffEvent.id) }}
                >×</button>
                {popoverOpen ? (
                  <div className="staff-event-popover" style={{ left: popoverX - eventLayout.headX, top: popoverY - eventLayout.headY }} role="dialog" aria-label="Editar evento" onClick={(event) => event.stopPropagation()}>
                    <label>Duração
                      <select value={staffEvent.duration} onChange={(event) => updateEvent(measure.id, staffEvent.id, (current) => ({ ...current, duration: event.target.value as StaffDuration }))}>
                        {STAFF_DURATIONS.map((duration) => <option key={duration} value={duration}>{STAFF_DURATION_LABELS[duration]}</option>)}
                      </select>
                    </label>
                    {staffEvent.type === 'note' ? <label>Acidente
                      <select value={staffEvent.accidental} onChange={(event) => updateEvent(measure.id, staffEvent.id, (current) => ({ ...current, accidental: event.target.value as StaffAccidental } as StaffNoteEvent))}>
                        {(['none', 'sharp', 'flat', 'natural'] as StaffAccidental[]).map((accidental) => <option key={accidental} value={accidental}>{STAFF_ACCIDENTAL_LABELS[accidental]}</option>)}
                      </select>
                    </label> : null}
                    <div className="staff-popover-actions">
                      <button type="button" onClick={() => duplicateEvent(measure.id, staffEvent.id)}>Duplicar</button>
                      <button type="button" className="is-danger" onClick={() => removeEvent(measure.id, staffEvent.id)}>Excluir</button>
                    </div>
                  </div>
                ) : null}
              </div>
            )
          })}

          {ghost ? (
            <div className={`staff-note-ghost${ghost.valid ? '' : ' is-invalid'}`} style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
              {ghostLedgerLines.map((lineY) => <span key={lineY} className="staff-ghost-ledger" style={{ top: lineY - ghost.y }} />)}
              {ghost.eventType === 'rest' ? (
                <span className="staff-ghost-rest">{restSymbol(ghost.duration)}</span>
              ) : (
                <>
                  {ghost.accidental !== 'none' ? <span className="staff-ghost-accidental">{accidentalSymbol(ghost.accidental)}</span> : null}
                  <span className={`staff-ghost-notehead is-${ghost.duration}`} />
                  {ghost.duration !== 'whole' ? <span className="staff-ghost-stem" /> : null}
                  {ghost.duration === 'eighth' || ghost.duration === 'sixteenth' ? <span className={`staff-ghost-flag is-${ghost.duration}`} /> : null}
                </>
              )}
            </div>
          ) : null}

          {cursorPosition && activeTool !== 'select' && (() => {
            const ml = layout.measures[cursorPosition.measureIndex]
            return ml ? (
              <div
                className="staff-insertion-cursor"
                style={{ left: cursorPosition.x, top: ml.y + 10, height: 120 }}
                aria-hidden="true"
              />
            ) : null
          })()}
          </div>}
        />
      </div>
    </section>
  )
}
