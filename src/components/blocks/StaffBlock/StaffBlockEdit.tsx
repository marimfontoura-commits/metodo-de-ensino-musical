import { useState } from 'react'
import { createId } from '../../../services/idService'
import {
  STAFF_ACCIDENTALS,
  STAFF_ACCIDENTAL_LABELS,
  STAFF_DURATIONS,
  STAFF_DURATION_LABELS,
  STAFF_STEPS,
  STAFF_STEP_LABELS,
  capitalizeStaffLabel,
  normalizeStaffContent,
  summarizeStaffEvent,
  type StaffBlockData,
  type StaffEvent,
  type StaffMeasure,
  type StaffNoteEvent,
  type StaffRestEvent,
} from './types'
import { getStaffMeasureRhythmStatus } from './rhythm'
import { duplicateStaffEvent, duplicateStaffMeasure } from './mutations'
import { StaffVisualEditor } from './StaffVisualEditor'
import '../../../styles/blocks.css'

interface StaffBlockEditProps {
  block: StaffBlockData
  onChange: (next: StaffBlockData) => void
}

export function StaffBlockEdit({ block, onChange }: StaffBlockEditProps) {
  const content = normalizeStaffContent(block.content)
  const [expandedMeasureId, setExpandedMeasureId] = useState(content.measures[0].id)
  const [expandedEventId, setExpandedEventId] = useState('')

  function updateMeasures(measures: StaffMeasure[]) {
    onChange({ ...block, content: { ...content, measures } })
  }

  function updateMeasure(measureId: string, updater: (measure: StaffMeasure) => StaffMeasure) {
    updateMeasures(content.measures.map((measure) => measure.id === measureId ? updater(measure) : measure))
  }

  function addMeasure() {
    const measure: StaffMeasure = { id: createId('measure'), events: [] }
    updateMeasures([...content.measures, measure])
    setExpandedMeasureId(measure.id)
    setExpandedEventId('')
  }

  function duplicateMeasure(measureId: string) {
    const index = content.measures.findIndex((measure) => measure.id === measureId)
    if (index < 0) return

    const duplicate = duplicateStaffMeasure(content.measures[index])
    const measures = [...content.measures]
    measures.splice(index + 1, 0, duplicate)
    updateMeasures(measures)
    setExpandedMeasureId(duplicate.id)
    setExpandedEventId('')
  }

  function moveMeasure(measureId: string, direction: -1 | 1) {
    const index = content.measures.findIndex((measure) => measure.id === measureId)
    const target = index + direction
    if (index < 0 || target < 0 || target >= content.measures.length) return

    const measures = [...content.measures]
    const [measure] = measures.splice(index, 1)
    measures.splice(target, 0, measure)
    updateMeasures(measures)
  }

  function removeMeasure(measureId: string) {
    if (content.measures.length <= 1) return
    updateMeasures(content.measures.filter((measure) => measure.id !== measureId))
    setExpandedMeasureId(content.measures.find((measure) => measure.id !== measureId)?.id ?? '')
    setExpandedEventId('')
  }

  function addNote(measureId: string) {
    const event: StaffNoteEvent = {
      id: createId('staff-note'),
      type: 'note',
      step: 'C',
      octave: 4,
      accidental: 'none',
      duration: 'quarter',
    }
    updateMeasure(measureId, (measure) => ({ ...measure, events: [...measure.events, event] }))
    setExpandedEventId(event.id)
  }

  function addRest(measureId: string) {
    const event: StaffRestEvent = { id: createId('staff-rest'), type: 'rest', duration: 'quarter' }
    updateMeasure(measureId, (measure) => ({ ...measure, events: [...measure.events, event] }))
    setExpandedEventId(event.id)
  }

  function updateEvent(measureId: string, eventId: string, nextEvent: StaffEvent) {
    updateMeasure(measureId, (measure) => ({
      ...measure,
      events: measure.events.map((event) => event.id === eventId ? nextEvent : event),
    }))
  }

  function duplicateEvent(measureId: string, eventId: string) {
    updateMeasure(measureId, (measure) => {
      const index = measure.events.findIndex((event) => event.id === eventId)
      if (index < 0) return measure
      const duplicate = duplicateStaffEvent(measure.events[index])
      const events = [...measure.events]
      events.splice(index + 1, 0, duplicate)
      setExpandedEventId(duplicate.id)
      return { ...measure, events }
    })
  }

  function removeEvent(measureId: string, eventId: string) {
    updateMeasure(measureId, (measure) => ({
      ...measure,
      events: measure.events.filter((event) => event.id !== eventId),
    }))
    setExpandedEventId((current) => current === eventId ? '' : current)
  }

  function moveEvent(measureId: string, eventId: string, direction: -1 | 1) {
    updateMeasure(measureId, (measure) => {
      const index = measure.events.findIndex((event) => event.id === eventId)
      const target = index + direction
      if (index < 0 || target < 0 || target >= measure.events.length) return measure
      const events = [...measure.events]
      const [event] = events.splice(index, 1)
      events.splice(target, 0, event)
      return { ...measure, events }
    })
  }

  return (
    <section className="staff-editor" aria-label="Editor da pauta">
      <StaffVisualEditor block={{ ...block, content }} onChange={onChange} />

      <details className="staff-advanced-data">
        <summary>Dados avançados</summary>
        <p className="field-help">Edite compassos e eventos diretamente para ajustes específicos.</p>
        <div className="staff-editor-actions">
          <button type="button" className="ghost-button" onClick={addMeasure}>+ Adicionar compasso</button>
        </div>

        <div className="staff-measure-list">
        {content.measures.map((measure, measureIndex) => {
          const expanded = expandedMeasureId === measure.id
          const rhythm = getStaffMeasureRhythmStatus(measure, content.timeSignature.numerator)
          const eventCount = `${measure.events.length} ${measure.events.length === 1 ? 'evento' : 'eventos'}`

          return (
            <section key={measure.id} className="staff-measure-card" aria-labelledby={`staff-measure-title-${measure.id}`}>
              <div className="staff-measure-summary">
                <div>
                  <h3 id={`staff-measure-title-${measure.id}`}>Compasso {measureIndex + 1}</h3>
                  <span>{eventCount}</span>
                  <strong className={`staff-rhythm-status is-${rhythm.state}`}>{rhythm.message}</strong>
                </div>
                <button
                  type="button"
                  className="ghost-button"
                  aria-expanded={expanded}
                  aria-controls={`staff-measure-content-${measure.id}`}
                  onClick={() => {
                    setExpandedMeasureId(expanded ? '' : measure.id)
                    setExpandedEventId('')
                  }}
                >
                  {expanded ? 'Recolher' : 'Editar compasso'}
                </button>
              </div>

              {expanded ? (
                <div id={`staff-measure-content-${measure.id}`} className="staff-measure-content">
                  <div className="staff-measure-actions">
                    <button type="button" className="ghost-button" onClick={() => addNote(measure.id)}>+ Adicionar nota</button>
                    <button type="button" className="ghost-button" onClick={() => addRest(measure.id)}>+ Adicionar pausa</button>
                    <button type="button" className="ghost-button" onClick={() => duplicateMeasure(measure.id)}>Duplicar compasso</button>
                    <button type="button" className="ghost-button" disabled={measureIndex === 0} onClick={() => moveMeasure(measure.id, -1)}>Mover compasso para cima</button>
                    <button type="button" className="ghost-button" disabled={measureIndex === content.measures.length - 1} onClick={() => moveMeasure(measure.id, 1)}>Mover compasso para baixo</button>
                    <button type="button" className="ghost-button staff-delete-button" disabled={content.measures.length === 1} onClick={() => removeMeasure(measure.id)}>Excluir compasso</button>
                  </div>

                  {content.measures.length === 1 ? (
                    <p className="field-help">A pauta deve manter pelo menos um compasso.</p>
                  ) : null}

                  {measure.events.length === 0 ? (
                    <p className="field-help">O compasso está vazio. Adicione uma nota ou uma pausa.</p>
                  ) : (
                    <div className="staff-event-list">
                      {measure.events.map((event, eventIndex) => {
                        const eventExpanded = expandedEventId === event.id
                        return (
                          <article key={event.id} className="staff-event-card">
                            <div className="staff-event-summary">
                              <div>
                                <span className="staff-event-position">Evento {eventIndex + 1}</span>
                                <strong>{summarizeStaffEvent(event)}</strong>
                              </div>
                              <button
                                type="button"
                                className="ghost-button"
                                aria-expanded={eventExpanded}
                                onClick={() => setExpandedEventId(eventExpanded ? '' : event.id)}
                              >
                                {eventExpanded ? 'Recolher' : 'Editar'}
                              </button>
                            </div>

                            {eventExpanded ? (
                              <div className="staff-event-fields">
                                {event.type === 'note' ? (
                                  <>
                                    <label className="field-label" htmlFor={`staff-step-${event.id}`}>Nota</label>
                                    <select id={`staff-step-${event.id}`} className="select-input" value={event.step} onChange={(change) => updateEvent(measure.id, event.id, { ...event, step: change.target.value as StaffNoteEvent['step'] })}>
                                      {STAFF_STEPS.map((step) => <option key={step} value={step}>{STAFF_STEP_LABELS[step]}</option>)}
                                    </select>

                                    <label className="field-label" htmlFor={`staff-octave-${event.id}`}>Oitava</label>
                                    <select id={`staff-octave-${event.id}`} className="select-input" value={event.octave} onChange={(change) => updateEvent(measure.id, event.id, { ...event, octave: Number(change.target.value) })}>
                                      {[3, 4, 5, 6].map((octave) => <option key={octave} value={octave}>{octave}</option>)}
                                    </select>

                                    <label className="field-label" htmlFor={`staff-accidental-${event.id}`}>Acidente</label>
                                    <select id={`staff-accidental-${event.id}`} className="select-input" value={event.accidental} onChange={(change) => updateEvent(measure.id, event.id, { ...event, accidental: change.target.value as StaffNoteEvent['accidental'] })}>
                                      {STAFF_ACCIDENTALS.map((accidental) => <option key={accidental} value={accidental}>{capitalizeStaffLabel(STAFF_ACCIDENTAL_LABELS[accidental])}</option>)}
                                    </select>
                                  </>
                                ) : null}

                                <label className="field-label" htmlFor={`staff-duration-${event.id}`}>Duração</label>
                                <select id={`staff-duration-${event.id}`} className="select-input" value={event.duration} onChange={(change) => updateEvent(measure.id, event.id, { ...event, duration: change.target.value as StaffEvent['duration'] })}>
                                  {STAFF_DURATIONS.map((duration) => <option key={duration} value={duration}>{STAFF_DURATION_LABELS[duration]}</option>)}
                                </select>

                                <div className="staff-event-actions">
                                  <button type="button" className="ghost-button" onClick={() => duplicateEvent(measure.id, event.id)}>Duplicar evento</button>
                                  <button type="button" className="ghost-button" disabled={eventIndex === 0} onClick={() => moveEvent(measure.id, event.id, -1)}>Mover para cima</button>
                                  <button type="button" className="ghost-button" disabled={eventIndex === measure.events.length - 1} onClick={() => moveEvent(measure.id, event.id, 1)}>Mover para baixo</button>
                                  <button type="button" className="ghost-button staff-delete-button" onClick={() => removeEvent(measure.id, event.id)}>Excluir evento</button>
                                </div>
                              </div>
                            ) : null}
                          </article>
                        )
                      })}
                    </div>
                  )}
                </div>
              ) : null}
            </section>
          )
        })}
        </div>
      </details>
    </section>
  )
}
