import { getStaffInteractiveResourceReadiness } from './interactiveResponse'
import { StaffExpectedAnswerEditor } from './StaffExpectedAnswerEditor'
import {
  normalizeStaffContent,
  normalizeStaffSettings,
  type StaffBlockData,
  type StaffBlockSettings,
  type StaffTimeSignatureNumerator,
} from './types'
import '../../../styles/blocks.css'

interface StaffBlockPropertiesProps {
  block: StaffBlockData
  onChange: (next: StaffBlockData) => void
}

export function StaffBlockProperties({ block, onChange }: StaffBlockPropertiesProps) {
  const content = normalizeStaffContent(block.content)
  const settings = normalizeStaffSettings(block.settings)
  const readiness = getStaffInteractiveResourceReadiness(block)

  function updateSettings(patch: Partial<StaffBlockSettings>) {
    onChange({ ...block, settings: { ...settings, ...patch } })
  }

  function toggleInteraction(enabled: boolean) {
    updateSettings(enabled
      ? { learnerInteraction: 'interactive-response', interactionMode: 'mark-beats' }
      : { learnerInteraction: 'disabled', interactionMode: 'static' })
  }

  return (
    <div className="block-content staff-properties">
      <details className="staff-settings-section" open>
        <summary>Configurações da pauta</summary>
        <div className="staff-settings-section-content">
          <label className="field-label" htmlFor={`staff-clef-${block.id}`}>Clave</label>
          <input id={`staff-clef-${block.id}`} className="text-input" value="Clave de sol" disabled />

          <label className="field-label" htmlFor={`staff-time-${block.id}`}>Fórmula de compasso</label>
          <select
            id={`staff-time-${block.id}`}
            className="select-input"
            value={content.timeSignature.numerator}
            onChange={(event) => onChange({
              ...block,
              content: {
                ...content,
                timeSignature: {
                  numerator: Number(event.target.value) as StaffTimeSignatureNumerator,
                  denominator: 4,
                },
              },
            })}
          >
            <option value={2}>2/4</option>
            <option value={3}>3/4</option>
            <option value={4}>4/4</option>
          </select>
          <p className="field-help">A fórmula é aplicada a toda a Pauta.</p>

          <label className="field-label" htmlFor={`staff-tempo-${block.id}`}>Tempo</label>
          <div className="staff-tempo-field">
            <input
              id={`staff-tempo-${block.id}`}
              className="text-input"
              type="number"
              min={30}
              max={240}
              value={settings.tempoBpm}
              onChange={(event) => updateSettings({ tempoBpm: Number(event.target.value) })}
            />
            <span className="staff-tempo-suffix">BPM</span>
          </div>
          <p className="field-help">A semínima é usada como unidade de tempo da reprodução.</p>

          <label className="field-label" htmlFor={`staff-learner-playback-${block.id}`}>
            <input
              id={`staff-learner-playback-${block.id}`}
              type="checkbox"
              checked={settings.playbackEnabledForLearner}
              onChange={(event) => updateSettings({ playbackEnabledForLearner: event.target.checked })}
            />{' '}
            Permitir que a aluna ouça a pauta no modo Visualizar
          </label>
        </div>
      </details>

      <details className="staff-settings-section">
        <summary>
          <span>Atividade interativa</span>
          <span className={`staff-settings-status${settings.learnerInteraction === 'interactive-response' ? ' is-active' : ''}`}>
            {settings.learnerInteraction === 'interactive-response' ? 'Ativada' : 'Desativada'}
          </span>
        </summary>
        <fieldset className="piano-interaction-settings staff-settings-section-content">
          <legend className="visually-hidden">Atividade interativa</legend>
        <label className="field-label" htmlFor={`staff-allows-interaction-${block.id}`}>
          <input
            id={`staff-allows-interaction-${block.id}`}
            type="checkbox"
            checked={settings.learnerInteraction === 'interactive-response'}
            onChange={(event) => toggleInteraction(event.target.checked)}
          />{' '}
          Ativar atividade interativa
        </label>
        <p className="field-help">Quando desativada, a Pauta permanece estática no modo Visualizar.</p>

        {settings.learnerInteraction === 'interactive-response' ? (
          <div className="piano-interaction-expanded">
            <label className="field-label" htmlFor={`staff-interaction-mode-${block.id}`}>Tipo de interação</label>
            <select id={`staff-interaction-mode-${block.id}`} className="select-input" value="mark-beats" disabled>
              <option value="mark-beats">Marcar tempos</option>
            </select>

            <label className="field-label" htmlFor={`staff-show-counter-${block.id}`}>
              <input
                id={`staff-show-counter-${block.id}`}
                type="checkbox"
                checked={settings.showMarkerCounter}
                onChange={(event) => updateSettings({ showMarkerCounter: event.target.checked })}
              />{' '}
              Mostrar contador de divisões
            </label>

            <label className="field-label" htmlFor={`staff-required-count-${block.id}`}>Quantidade exigida</label>
            <input
              id={`staff-required-count-${block.id}`}
              className="text-input"
              type="number"
              min={1}
              placeholder="Usar quantidade do gabarito"
              value={settings.requiredMarkerCount ?? ''}
              onChange={(event) => updateSettings({
                requiredMarkerCount: event.target.value === '' ? undefined : Number(event.target.value),
              })}
            />

            <label className="field-label" htmlFor={`staff-count-rule-${block.id}`}>Regra da quantidade</label>
            <select
              id={`staff-count-rule-${block.id}`}
              className="select-input"
              value={settings.markerCountRule}
              onChange={(event) => updateSettings({ markerCountRule: event.target.value === 'minimum' ? 'minimum' : 'exact' })}
            >
              <option value="exact">Exatamente</option>
              <option value="minimum">No mínimo</option>
            </select>

            <StaffExpectedAnswerEditor
              block={block}
              settings={settings}
              onSave={(expectedBeatMarkers, fillRequiredCount) => updateSettings({
                expectedBeatMarkers,
                ...(fillRequiredCount ? { requiredMarkerCount: expectedBeatMarkers.length || undefined } : {}),
              })}
            />

            {!readiness.isReady ? (
              <div className="staff-readiness-issues" role="status">
                <strong>Revise a configuração:</strong>
                <ul>{readiness.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
              </div>
            ) : null}
          </div>
        ) : null}
        </fieldset>
      </details>
    </div>
  )
}
