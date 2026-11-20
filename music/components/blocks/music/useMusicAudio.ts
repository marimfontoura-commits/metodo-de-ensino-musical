import { useCallback } from 'react'
import { playNoteById, startScheduledPlayback, type ScheduledAudioEvent, type ScheduledPlaybackCallbacks, type ScheduledPlaybackHandle } from './audioEngine'

/**
 * Hook React para tocar notas musicais.
 * O AudioContext é criado (lazy) na primeira chamada a `playNote`,
 * respeitando a política de autoplay do navegador.
 *
 * @param enabled — quando false, `playNote` é no-op (ex.: Piano estático no Reader)
 */
export function useMusicAudio(enabled: boolean): {
  playNote: (noteId: string) => void
  startPlayback: (events: ScheduledAudioEvent[], callbacks?: ScheduledPlaybackCallbacks) => ScheduledPlaybackHandle | null
} {
  const playNote = useCallback(
    (noteId: string) => {
      if (!enabled) return
      playNoteById(noteId)
    },
    [enabled],
  )

  const startPlayback = useCallback(
    (events: ScheduledAudioEvent[], callbacks?: ScheduledPlaybackCallbacks) => {
      if (!enabled) {
        return null
      }
      return startScheduledPlayback(events, callbacks)
    },
    [enabled],
  )

  return { playNote, startPlayback }
}
