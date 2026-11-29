import { createRoot } from 'react-dom/client'
import { DndContext } from '@dnd-kit/core'
import {
  BlockInlineEditRenderer, BlockPropertiesRenderer, BlockViewRenderer,
  createBlockByType, createInteractiveResponseBlockByType,
} from './components/blocks/registry'
import { attachBlockToQuizSlot } from './services/bookMutations'
import { getQuizAttachedBlockIds } from './components/blocks/quizAttachmentSlots'
import type { BookBlock } from './models/book'
import type { QuizAttachmentTarget } from './components/blocks/types'
import { musicTypes as types, isMusicType } from '../music-types.mjs'
export { isMusicType }
import './styles/ui.css'
import './styles/tokens.css'

interface LessonBlock {
  type: string
  body: string
  music?: BookBlock[]
}

export function newLessonBlock(type: string): LessonBlock {
  return { type, body: '', ...(isMusicType(type) ? { music: [createBlockByType(types[type])] } : {}) }
}

const roots = new Map<HTMLElement, ReturnType<typeof createRoot>>()
new MutationObserver(() => {
  for (const [host, root] of roots) {
    if (!host.isConnected) {
      root.unmount()
      roots.delete(host)
    }
  }
}).observe(document.body, { childList: true, subtree: true })

export function mountMusic(host: HTMLElement, lessonBlock: LessonBlock, editable = false) {
  host.classList.add('music-block')
  if (!editable) host.classList.add('reader-book')
  const root = createRoot(host)
  roots.set(host, root)

  function paint() {
    const allBlocks = lessonBlock.music ?? []
    const block = allBlocks[0]
    if (!block) return
    const update = (next: BookBlock) => {
      lessonBlock.music = (lessonBlock.music ?? []).map(item => item.id === next.id ? next : item)
      if (next.id === block.id) {
        const attachedIds = getQuizAttachedBlockIds(lessonBlock.music)
        lessonBlock.music = lessonBlock.music.filter(item => item.id === block.id || attachedIds.has(item.id))
      }
      paint()
    }
    const createAttachment = (type: string, target: QuizAttachmentTarget) => {
      const next = target.kind === 'response' ? createInteractiveResponseBlockByType(type) : createBlockByType(type)
      const book = { id: block.id, title: '', tags: [], blocks: [...(lessonBlock.music ?? []), next] }
      const updated = attachBlockToQuizSlot(book, next.id, target)
      if (!getQuizAttachedBlockIds(updated.blocks).has(next.id)) return null
      lessonBlock.music = updated.blocks
      paint()
      return next
    }
    const editProps = {
      block, allBlocks, onChange: update,
      onCreateQuizAttachment: createAttachment,
      onUpdateQuizAttachment: (id: string, next: BookBlock) => update({ ...next, id }),
    }
    root.render(editable ? (
      <DndContext>
        {block.type !== 'image' && <BlockInlineEditRenderer {...editProps} />}
        <details className="music-settings" open={block.type === 'image' || undefined}>
          <summary>Configurações do bloco</summary>
          <BlockPropertiesRenderer {...editProps} />
        </details>
      </DndContext>
    ) : <BlockViewRenderer block={block} allBlocks={allBlocks} />)
  }

  paint()
}

import { Accidental, Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura'
import { PianoKeyboard } from './components/blocks/PianoBlock/PianoKeyboard'
import { generatePianoKeyboard } from './music/piano'
import { playFrequency, semitoneToFrequency } from './components/blocks/music/audioEngine'
import { useState } from 'react'

export function playChord(notes: number[]) {
  for (const note of notes) playFrequency(semitoneToFrequency(note), undefined, .75)
}

export function drawChordStaff(host: HTMLDivElement, notes: string[]) {
  host.replaceChildren()
  const renderer = new Renderer(host, Renderer.Backends.SVG)
  const height=235
  renderer.resize(275, height)
  host.querySelector('svg')?.setAttribute('viewBox', `0 0 275 ${height}`)
  const context = renderer.getContext()
  const stave = new Stave(8, 60, 255)
  stave.addClef('treble').setContext(context).draw()
  const placement = {bottomLine:stave.getYForLine(4), step:(stave.getYForLine(4)-stave.getYForLine(3))/2}
  if (!notes.length) return placement
  const chord = new StaveNote({ clef:'treble',duration:'w',
    keys:notes.map(note=>note[0].toLowerCase()+'/'+note.at(-1)) })
  notes.forEach((note,index)=>{
    const accidental=note.slice(1,-1)
    if (accidental) chord.addModifier(new Accidental(accidental),index)
  })
  const voice=new Voice({numBeats:4,beatValue:4}).addTickables([chord])
  new Formatter().joinVoices([voice]).format([voice],140)
  voice.draw(context,stave)
  return placement
}

function ChordKeyboard({start,notes,onChange,audio,initial}: {
  start: string; notes: number[]; onChange?: (notes:string[])=>void; audio: boolean; initial:string[]
}) {
  const offset=(note:string)=> {
    const keys=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
    return Number(note.at(-1))*12+keys.indexOf(note.slice(0,-1))
  }
  const [selected,setSelected]=useState<string[]>(initial)
  const [octave,setOctave]=useState(Number(start.at(-1)))
  const model=onChange ? generatePianoKeyboard('C4',1) : generatePianoKeyboard(start,3)
  const keys=onChange ? model.keys.map(key=>({...key,noteId:key.noteId.slice(0,-1)+octave})) : model.keys
  const highlights=new Set(keys.filter(key=>notes.includes(offset(key.noteId))).map(key=>key.noteId))
  return <>
    {onChange ? <label className="chord-keyboard-octave">Oitava
      <select value={octave} onChange={event=>setOctave(Number(event.target.value))}>
        {[2,3,4,5,6].map(value=><option key={value} value={value}>{value}</option>)}
      </select>
    </label> : null}
    <div className={onChange?'chord-keyboard-keys':'chord-keyboard-keys chord-keyboard-stimulus'}>
      <PianoKeyboard keys={keys} totalWhites={model.totalWhites}
        showNoteNames={Boolean(onChange)} highlightedNoteIds={highlights} learnerSelectedNoteIds={onChange?new Set(selected):undefined}
        interactive={Boolean(onChange)||audio} onPress={note=>{
          if (audio) playChord([offset(note)])
          if (!onChange) return
          if (!selected.includes(note) && selected.length>=8) return
          const next=selected.includes(note)?selected.filter(value=>value!==note):[...selected,note]
          setSelected(next)
          onChange(next)
        }} />
    </div>
    {onChange ? <p aria-live="polite">Notas selecionadas: {selected.length?selected.join(', '):'nenhuma'}</p> : null}
    {onChange && audio ? <button type="button" disabled={!selected.length} onClick={()=>playChord(selected.map(offset))}>Ouvir acorde selecionado</button> : null}
  </>
}

export function mountChordKeyboard(host: HTMLElement,start: string,notes: number[],audio: boolean,onChange?: (notes:string[])=>void,initial:string[]=[]) {
  const root=createRoot(host)
  roots.set(host,root)
  root.render(<ChordKeyboard start={start} notes={notes} audio={audio} onChange={onChange} initial={initial}/>)
}
