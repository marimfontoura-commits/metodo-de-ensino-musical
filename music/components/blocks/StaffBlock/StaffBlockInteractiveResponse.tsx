import { useEffect, useMemo, useState } from 'react'
import type { InteractiveResponseComponentProps, InteractiveResponseController } from '../types'
import { StaffBeatMarkerSelector } from './StaffBeatMarkerSelector'
import {
  evaluateStaffInteractiveResponse,
  getStaffInteractiveResponseStatus,
} from './interactiveResponse'
import {
  normalizeStaffSettings,
  type StaffBlockData,
  type StaffLearnerAnswer,
} from './types'

const EMPTY_ANSWER: StaffLearnerAnswer = { markers: [] }

export function StaffBlockInteractiveResponse({
  block,
  locked,
  onControllerReady,
  onStatusChange,
}: InteractiveResponseComponentProps) {
  const staffBlock = block as StaffBlockData
  const settings = useMemo(() => normalizeStaffSettings(block.settings), [block.settings])
  const [answer, setAnswer] = useState<StaffLearnerAnswer>(EMPTY_ANSWER)
  const status = useMemo(() => getStaffInteractiveResponseStatus(settings, answer), [answer, settings])
  const required = settings.requiredMarkerCount ?? settings.expectedBeatMarkers.length
  const instruction = settings.markerCountRule === 'minimum'
    ? `Marque pelo menos ${required} ${required === 1 ? 'divisão' : 'divisões'} de tempo.`
    : `Marque exatamente ${required} ${required === 1 ? 'divisão' : 'divisões'} de tempo.`
  const controller = useMemo<InteractiveResponseController>(() => ({
    hasResponse: () => status.hasResponse,
    getStatus: () => status,
    evaluate: () => evaluateStaffInteractiveResponse(settings, answer),
    reset: () => setAnswer({ markers: [] }),
  }), [answer, settings, status])

  useEffect(() => {
    onControllerReady(controller)
    onStatusChange(status)
    return () => onControllerReady(null)
  }, [controller, onControllerReady, onStatusChange, status])

  return (
    <section className="staff-interactive-response" aria-label="Resposta interativa na Pauta">
      <p className="staff-marker-instruction">{instruction}</p>
      <StaffBeatMarkerSelector
        block={staffBlock}
        markers={answer.markers}
        onChange={(markers) => setAnswer({ markers })}
        disabled={locked}
      />
      {settings.showMarkerCounter ? (
        <p className="staff-marker-counter" role="status" aria-live="polite">
          Divisões marcadas: {answer.markers.length} de {required}.
        </p>
      ) : null}
    </section>
  )
}
