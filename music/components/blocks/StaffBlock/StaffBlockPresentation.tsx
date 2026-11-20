import { useCallback, useMemo, useState, type ReactNode, type Ref } from 'react'
import { describeStaff, normalizeStaffContent, normalizeStaffSettings, type StaffBlockData } from './types'
import { StaffNotationRenderer } from './StaffNotationRenderer'
import type { StaffRenderedLayout } from './staffLayout'
import { useStaffPlayback } from './playback'
import '../../../styles/blocks.css'

interface StaffBlockPresentationProps {
  block: StaffBlockData
  onLayout?: (layout: StaffRenderedLayout) => void
  playbackAudience?: 'none' | 'teacher' | 'learner'
  onChangeTempoBpm?: (nextTempoBpm: number) => void
  authoringOverlay?: ReactNode
  authoringSurfaceRef?: Ref<HTMLDivElement>
}

export function StaffBlockPresentation({
  block,
  onLayout,
  playbackAudience = 'none',
  onChangeTempoBpm,
  authoringOverlay,
  authoringSurfaceRef,
}: StaffBlockPresentationProps) {
  const content = useMemo(() => normalizeStaffContent(block.content), [block.content])
  const settings = useMemo(() => normalizeStaffSettings(block.settings), [block.settings])
  const description = useMemo(() => describeStaff(content), [content])
  const [renderedLayout, setRenderedLayout] = useState<StaffRenderedLayout | null>(null)
  const playbackEnabled = playbackAudience === 'teacher'
    ? true
    : playbackAudience === 'learner'
      ? settings.playbackEnabledForLearner
      : false
  const { activeEventId, canPlay, isPlaying, play, stop, tempoBpm } = useStaffPlayback({ block, enabled: playbackEnabled })

  const handleLayout = useCallback((layout: StaffRenderedLayout) => {
    setRenderedLayout(layout)
    onLayout?.(layout)
  }, [onLayout])

  const activeEventLayout = renderedLayout?.events.find((event) => event.eventId === activeEventId)

  return (
    <figure className="staff-block" aria-label={description}>
      {playbackAudience !== 'none' && playbackEnabled ? (
        <div className="staff-playback-bar">
          <div className="staff-playback-actions">
            <button type="button" className="ghost-button" onClick={isPlaying ? stop : play} disabled={!canPlay}>
              {isPlaying ? '■ Parar' : '▶ Ouvir'}
            </button>
          </div>
          {playbackAudience === 'teacher' ? (
            <label className="staff-playback-tempo" htmlFor={`staff-playback-tempo-${block.id}`}>
              <span>Tempo</span>
              <input
                id={`staff-playback-tempo-${block.id}`}
                className="text-input"
                type="number"
                min={30}
                max={240}
                value={tempoBpm}
                onChange={(event) => onChangeTempoBpm?.(Number(event.target.value))}
              />
              <span>BPM</span>
            </label>
          ) : null}
        </div>
      ) : null}
      <div className="staff-presentation-stage">
        <StaffNotationRenderer
          content={content}
          description={description}
          onLayout={handleLayout}
          authoringOverlay={authoringOverlay}
          authoringSurfaceRef={authoringSurfaceRef}
        />
        {activeEventLayout ? (
          <div className="staff-playback-overlay" aria-hidden="true">
            <span
              className="staff-playback-highlight"
              style={{
                left: activeEventLayout.hitbox.x,
                top: activeEventLayout.hitbox.y,
                width: activeEventLayout.hitbox.width,
                height: activeEventLayout.hitbox.height,
              }}
            />
          </div>
        ) : null}
      </div>
      <figcaption className="visually-hidden">{description}</figcaption>
    </figure>
  )
}
