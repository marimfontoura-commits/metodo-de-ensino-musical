/**
 * audioEngine.ts — Motor de áudio musical compartilhado (Web Audio API, sem bibliotecas externas)
 *
 * Responsabilidades:
 *  - Gerenciar um único AudioContext singleton (lazy, criado apenas após gesto do usuário)
 *  - Converter pitch (semitom / noteId / Staff) → frequência Hz
 *  - Tocar uma nota com envelope curto ataque/release para evitar clicks digitais
 *
 * Preparado para playback sequencial da Pauta (próxima sprint):
 *  - `staffPitchToNoteId` converte o modelo de pitch da Pauta para o formato de noteId
 *  - `playFrequency` pode ser agendado com `AudioContext.currentTime` para sequências
 */

import { noteIdToSemitoneIndex, semitoneIndexToNoteId } from '../../../music/notes'

// ─── Singleton AudioContext ────────────────────────────────────────────────────

let _context: AudioContext | null = null

const NATURAL_STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

const ACCIDENTAL_TO_OFFSET: Record<string, number> = {
  none: 0,
  natural: 0,
  sharp: 1,
  flat: -1,
  'double-sharp': 2,
  'double-flat': -2,
}

export interface ActiveAudioVoice {
  stop: () => void
}

export interface ScheduledAudioEvent {
  id: string
  offsetMs: number
  durationMs: number
  noteId?: string
}

export interface ScheduledPlaybackCallbacks {
  onEventStart?: (event: ScheduledAudioEvent) => void
  onEventEnd?: (event: ScheduledAudioEvent) => void
  onComplete?: () => void
  onStop?: () => void
}

export interface ScheduledPlaybackHandle {
  stop: () => void
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  // Suporte a browsers antigos via webkitAudioContext
  const Ctor =
    (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!_context) _context = new Ctor()
  // Retoma se suspenso (política de autoplay do navegador)
  if (_context.state === 'suspended') _context.resume().catch(() => {})
  return _context
}

// ─── Conversão pitch → frequência ─────────────────────────────────────────────

/** A4 = 440 Hz; índice de semitom: oitava × 12 + classe (A=9) → 4×12+9 = 57 */
const A4_SEMITONE_INDEX = 57
const A4_HZ = 440

export function semitoneToFrequency(semitoneIndex: number): number {
  return A4_HZ * 2 ** ((semitoneIndex - A4_SEMITONE_INDEX) / 12)
}

export function noteIdToFrequency(noteId: string): number | undefined {
  const semitone = noteIdToSemitoneIndex(noteId)
  return typeof semitone === 'number' ? semitoneToFrequency(semitone) : undefined
}

/**
 * Converte pitch do modelo da Pauta para noteId compatível com `playNoteById`.
 * step: 'C'–'B' | octave: número | accidental: 'none'|'sharp'|'flat'|'natural'|...
 * Preparado para uso no playback sequencial da Pauta (próxima sprint).
 */
export function staffPitchToNoteId(step: string, octave: number, accidental: string): string {
  const stepSemitone = NATURAL_STEP_TO_SEMITONE[step] ?? NATURAL_STEP_TO_SEMITONE.C
  const accidentalOffset = ACCIDENTAL_TO_OFFSET[accidental] ?? 0
  const semitoneIndex = octave * 12 + stepSemitone + accidentalOffset
  return semitoneIndexToNoteId(semitoneIndex)
}

// ─── Playback ─────────────────────────────────────────────────────────────────

/**
 * Toca uma frequência com envelope ataque/release curto.
 * Usa dois osciladores (triangle + sine oitava) para timbre mais piano-like.
 * Pode receber `startTime` para agendamento futuro (playback sequencial).
 */
export function playFrequency(frequency: number, startTime?: number, durationSeconds?: number): ActiveAudioVoice | null {
  const ctx = getAudioContext()
  if (!ctx) return null

  const t = startTime ?? ctx.currentTime
  const attack = 0.01   // s — elimina click digital de onset
  const total = Math.max(durationSeconds ?? 0.64, 0.08)
  const release = Math.min(0.18, Math.max(0.03, total * 0.28))
  const hold = Math.max(0, total - attack - release)
  const off = t + attack + hold + release

  // Envelope de amplitude
  const env = ctx.createGain()
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(0.4, t + attack)
  env.gain.setValueAtTime(0.3, t + attack + hold)
  env.gain.linearRampToValueAtTime(0, off)
  env.connect(ctx.destination)

  // Oscilador 1: triangle — fundamental quente
  const osc1 = ctx.createOscillator()
  osc1.type = 'triangle'
  osc1.frequency.value = frequency
  const g1 = ctx.createGain()
  g1.gain.value = 0.72
  osc1.connect(g1)
  g1.connect(env)
  osc1.start(t)
  osc1.stop(off)

  // Oscilador 2: sine — oitava superior, adiciona brilho suave
  const osc2 = ctx.createOscillator()
  osc2.type = 'sine'
  osc2.frequency.value = frequency * 2
  const g2 = ctx.createGain()
  g2.gain.value = 0.28
  osc2.connect(g2)
  g2.connect(env)
  osc2.start(t)
  osc2.stop(off)

  return {
    stop: () => {
      const now = ctx.currentTime
      try {
        env.gain.cancelScheduledValues(now)
        env.gain.setValueAtTime(env.gain.value, now)
        env.gain.linearRampToValueAtTime(0, now + 0.02)
        osc1.stop(now + 0.02)
        osc2.stop(now + 0.02)
      } catch {
        // Osciladores podem já estar encerrados no momento do cancelamento.
      }
    },
  }
}

/** Toca uma nota pelo noteId (ex: "C4", "C#4", "Bb3"). */
export function playNoteById(noteId: string): void {
  const frequency = noteIdToFrequency(noteId)
  if (typeof frequency === 'number') {
    playFrequency(frequency)
  }
}

export function startScheduledPlayback(
  events: ScheduledAudioEvent[],
  callbacks: ScheduledPlaybackCallbacks = {},
): ScheduledPlaybackHandle {
  const ctx = getAudioContext()
  if (!ctx || events.length === 0) {
    return { stop: () => callbacks.onStop?.() }
  }

  const timers = new Set<number>()
  const activeVoices = new Map<string, ActiveAudioVoice>()
  let stopped = false

  function clearTimer(timerId: number) {
    window.clearTimeout(timerId)
    timers.delete(timerId)
  }

  const finishTimer = window.setTimeout(() => {
    if (stopped) {
      return
    }
    stopped = true
    timers.delete(finishTimer)
    callbacks.onComplete?.()
  }, Math.max(...events.map((event) => event.offsetMs + event.durationMs), 0) + 20)
  timers.add(finishTimer)

  for (const event of events) {
    const startTimer = window.setTimeout(() => {
      if (stopped) {
        return
      }

      callbacks.onEventStart?.(event)
      const frequency = event.noteId ? noteIdToFrequency(event.noteId) : undefined
      if (typeof frequency === 'number') {
        const voice = playFrequency(frequency, ctx.currentTime, event.durationMs / 1000)
        if (voice) {
          activeVoices.set(event.id, voice)
        }
      }

      const endTimer = window.setTimeout(() => {
        activeVoices.delete(event.id)
        callbacks.onEventEnd?.(event)
        clearTimer(endTimer)
      }, event.durationMs)
      timers.add(endTimer)
      clearTimer(startTimer)
    }, event.offsetMs)
    timers.add(startTimer)
  }

  return {
    stop: () => {
      if (stopped) {
        return
      }
      stopped = true
      for (const timerId of Array.from(timers)) {
        window.clearTimeout(timerId)
      }
      timers.clear()
      for (const voice of activeVoices.values()) {
        voice.stop()
      }
      activeVoices.clear()
      callbacks.onStop?.()
    },
  }
}
