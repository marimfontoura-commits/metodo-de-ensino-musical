import { useState } from 'react'
import { ModalDialog } from '../../editor/ModalDialog'
import { describeStaffBeatMarker } from './beatMarkers'
import { StaffBeatMarkerSelector } from './StaffBeatMarkerSelector'
import type { NormalizedStaffBlockSettings, StaffBeatMarker, StaffBlockData } from './types'

interface StaffExpectedAnswerEditorProps {
  block: StaffBlockData
  settings: NormalizedStaffBlockSettings
  onSave: (markers: StaffBeatMarker[], fillRequiredCount: boolean) => void
}

export function StaffExpectedAnswerEditor({ block, settings, onSave }: StaffExpectedAnswerEditorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [draftMarkers, setDraftMarkers] = useState<StaffBeatMarker[]>([])
  const [fillRequiredCount, setFillRequiredCount] = useState(false)

  function openEditor() {
    setDraftMarkers(settings.expectedBeatMarkers)
    setFillRequiredCount(false)
    setIsOpen(true)
  }

  function closeEditor() {
    setIsOpen(false)
  }

  function saveAnswer() {
    onSave(draftMarkers, fillRequiredCount)
    closeEditor()
  }

  return (
    <section className="staff-expected-answer" aria-label="Resposta correta esperada">
      <h4>Resposta correta esperada</h4>
      <p>{settings.expectedBeatMarkers.length > 0
        ? `${settings.expectedBeatMarkers.length} divisão(ões) definida(s).`
        : 'Nenhuma divisão correta definida.'}</p>
      <button type="button" className="ghost-button" onClick={openEditor}>
        Definir divisões corretas
      </button>

      <ModalDialog isOpen={isOpen} title="Definir divisões corretas" onClose={closeEditor} size="wide">
        <div className="quiz-modal-header">
          <h3 className="quiz-modal-title">Definir divisões corretas</h3>
          <button type="button" className="ghost-button" onClick={closeEditor}>Fechar</button>
        </div>
        <p>Selecione as fronteiras de tempo que formam a resposta correta.</p>
        <StaffBeatMarkerSelector block={block} markers={draftMarkers} onChange={setDraftMarkers} />
        <div className="staff-marker-summary" role="status" aria-live="polite">
          <strong>{draftMarkers.length} divisão(ões) selecionada(s)</strong>
          {draftMarkers.length > 0 ? (
            <ul>{draftMarkers.map((marker) => (
              <li key={`${marker.measureId}:${marker.offsetUnits}`}>{describeStaffBeatMarker(marker, block.content)}</li>
            ))}</ul>
          ) : null}
        </div>
        <label className="field-label">
          <input
            type="checkbox"
            checked={fillRequiredCount}
            onChange={(event) => setFillRequiredCount(event.target.checked)}
          />{' '}
          Preencher a quantidade exigida com {draftMarkers.length}
        </label>
        <div className="piano-expected-answer-modal-actions">
          <button type="button" className="ghost-button" onClick={() => setDraftMarkers([])}>Limpar</button>
          <button type="button" className="ghost-button" onClick={closeEditor}>Cancelar</button>
          <button type="button" className="mode-button" onClick={saveAnswer}>Salvar resposta</button>
        </div>
      </ModalDialog>
    </section>
  )
}
