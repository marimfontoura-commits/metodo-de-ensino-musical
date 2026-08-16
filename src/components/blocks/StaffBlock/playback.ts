import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { staffPitchToNoteId, useMusicAudio, type ScheduledAudioEvent, type ScheduledPlaybackHandle } from '../music'
import { normalizeStaffContent, normalizeStaffSettings, type StaffBlockData, type StaffBlockContent, type StaffDuration } from './types'

const DURATION_TO_BEATS: Record<StaffDuration, number> = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  sixteenth: 0.25,
}

export interface StaffPlaybackEvent extends ScheduledAudioEvent {
  eventId: string
  measureId: string
}

export function clampTempoBpm(value: number): number {
  if (!Number.isFinite(value)) {
    return 90
  }

  return Math.max(30, Math.min(240, Math.round(value)))
}

export function staffDurationToMilliseconds(duration: StaffDuration, tempoBpm: number): number {
  const quarterMs = 60000 / clampTempoBpm(tempoBpm)
  return DURATION_TO_BEATS[duration] * quarterMs
}

export function createStaffPlaybackSequence(contentValue: StaffBlockContent, tempoBpm: number): StaffPlaybackEvent[] {
  const content = normalizeStaffContent(contentValue)
  const events: StaffPlaybackEvent[] = []
  let offsetMs = 0

  for (const measure of content.measures) {
    for (const event of measure.events) {
      const durationMs = staffDurationToMilliseconds(event.duration, tempoBpm)
      if (event.type === 'note') {
        events.push({
          id: event.id,
          eventId: event.id,
          measureId: measure.id,
          noteId: staffPitchToNoteId(event.step, event.octave, event.accidental),
          offsetMs,
          durationMs,
        })
      } else {
        events.push({
          id: event.id,
          eventId: event.id,
          measureId: measure.id,
          offsetMs,
          durationMs,
        })
      }

      offsetMs += durationMs
    }
  }

  return events
}

interface UseStaffPlaybackOptions {
  block: StaffBlockData
  enabled: boolean
}

export function useStaffPlayback({ block, enabled }: UseStaffPlaybackOptions) {
  const content = useMemo(() => normalizeStaffContent(block.content), [block.content])
  const settings = useMemo(() => normalizeStaffSettings(block.settings), [block.settings])
  const tempoBpm = settings.tempoBpm
  const sequence = useMemo(() => createStaffPlaybackSequence(content, tempoBpm), [content, tempoBpm])
  const sequenceKey = useMemo(
    () => sequence.map((event) => `${event.id}:${event.noteId ?? 'rest'}:${event.offsetMs}:${event.durationMs}`).join('|'),
    [sequence],
  )
  const { startPlayback } = useMusicAudio(enabled)
  const handleRef = useRef<ScheduledPlaybackHandle | null>(null)
  const previousSequenceKeyRef = useRef(sequenceKey)
  const [isPlaying, setIsPlaying] = useState(false)
  const [activeEventId, setActiveEventId] = useState('')

  const stop = useCallback(() => {
    handleRef.current?.stop()
    handleRef.current = null
    setIsPlaying(false)
    setActiveEventId('')
  }, [])

  const play = useCallback(() => {
    if (!enabled) {
      return
    }

    stop()
    if (sequence.length === 0) {
      return
    }

    setIsPlaying(true)
    handleRef.current = startPlayback(sequence, {
      onEventStart: (event) => setActiveEventId(event.noteId ? event.id : ''),
      onEventEnd: (event) => {
        setActiveEventId((current) => current === event.id ? '' : current)
      },
      onComplete: () => {
        handleRef.current = null
        setIsPlaying(false)
        setActiveEventId('')
      },
      onStop: () => {
        handleRef.current = null
        setIsPlaying(false)
        setActiveEventId('')
      },
    })
  }, [enabled, sequence, startPlayback, stop])

  useEffect(() => stop, [stop])

  useEffect(() => {
    if (!enabled && handleRef.current) {
      handleRef.current.stop()
      handleRef.current = null
    }
  }, [enabled])

  useEffect(() => {
    if (previousSequenceKeyRef.current !== sequenceKey && handleRef.current) {
      handleRef.current.stop()
      handleRef.current = null
    }
    previousSequenceKeyRef.current = sequenceKey
  }, [sequenceKey])

  return {
    activeEventId,
    canPlay: enabled && sequence.length > 0,
    isPlaying,
    play,
    stop,
    tempoBpm,
  }
}