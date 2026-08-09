import { useMemo } from 'react'
import { formatStaffDurationUnits } from './rhythm'
import { getStaffBeatMarkerPoints } from './beatMarkers'
import {
  getStaffBeatMarkerKey,
  normalizeStaffContent,
  type StaffBeatMarker,
  type StaffBlockData,
} from './types'
import { StaffBlockPresentation } from './StaffBlockPresentation'

interface StaffBeatMarkerSelectorProps {
  block: StaffBlockData
  markers: StaffBeatMarker[]
  onChange: (markers: StaffBeatMarker[]) => void
  disabled?: boolean
}

export function StaffBeatMarkerSelector({ block, markers, onChange, disabled = false }: StaffBeatMarkerSelectorProps) {
  const content = useMemo(() => normalizeStaffContent(block.content), [block.content])
  const points = useMemo(() => getStaffBeatMarkerPoints(content), [content])
  const selectedKeys = useMemo(() => new Set(markers.map(getStaffBeatMarkerKey)), [markers])

  function toggleMarker(marker: StaffBeatMarker) {
    const key = getStaffBeatMarkerKey(marker)
    onChange(selectedKeys.has(key)
      ? markers.filter((candidate) => getStaffBeatMarkerKey(candidate) !== key)
      : [...markers, marker])
  }

  return (
    <div className="staff-marker-selector">
      <StaffBlockPresentation block={block} />
      {content.measures.map((measure, measureIndex) => {
        const measurePoints = points.filter((point) => point.measureId === measure.id)
        return (
          <div key={measure.id} className="staff-marker-measure" aria-label={`Divisões disponíveis no compasso ${measureIndex + 1}`}>
            <span className="staff-marker-measure-label">Compasso {measureIndex + 1}</span>
            <div className="staff-marker-track">
              {measurePoints.map((point) => {
                const selected = selectedKeys.has(getStaffBeatMarkerKey(point))
                const action = selected ? 'Remover' : 'Adicionar'
                const beat = formatStaffDurationUnits(point.offsetUnits)
                return (
                  <button
                    key={getStaffBeatMarkerKey(point)}
                    type="button"
                    className={`staff-marker-point${selected ? ' is-selected' : ''}`}
                    style={{ left: `${(point.offsetUnits / point.measureUnits) * 100}%` }}
                    aria-pressed={selected}
                    aria-label={`${action} divisão no compasso ${measureIndex + 1}, após ${beat} tempo(s).`}
                    title={`Após ${beat} tempo(s)`}
                    disabled={disabled}
                    onClick={() => toggleMarker(point)}
                  >
                    <span aria-hidden="true">{selected ? '●' : '+'}</span>
                  </button>
                )
              })}
            </div>
            {measurePoints.length === 0 ? <p className="field-help">Adicione eventos para criar fronteiras de marcação.</p> : null}
          </div>
        )
      })}
    </div>
  )
}
