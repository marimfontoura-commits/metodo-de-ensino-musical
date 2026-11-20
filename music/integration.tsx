import { createRoot } from 'react-dom/client'
import { DndContext } from '@dnd-kit/core'
import {
  BlockInlineEditRenderer, BlockPropertiesRenderer, BlockViewRenderer,
  createBlockByType, createInteractiveResponseBlockByType,
} from './components/blocks/registry'
import { attachBlockToQuizSlot } from './services/bookMutations'
import { detachBlockFromAllQuizSlots, getQuizAttachedBlockIds } from './components/blocks/quizAttachmentSlots'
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

export function mountMusic(host: HTMLElement, lessonBlock: LessonBlock, onDetach?: (block: LessonBlock) => void) {
  host.classList.add('music-block')
  if (!onDetach) host.classList.add('reader-book')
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
        const detached = lessonBlock.music.filter(item => item.id !== block.id && !attachedIds.has(item.id))
        lessonBlock.music = lessonBlock.music.filter(item => item.id === block.id || attachedIds.has(item.id))
        for (const item of detached) emitDetached(item)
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
    const detach = (id: string) => {
      const current = lessonBlock.music ?? []
      const item = current.find(candidate => candidate.id === id)
      if (!item || item.id === block.id) return
      lessonBlock.music = detachBlockFromAllQuizSlots(current, id).filter(candidate => candidate.id !== id)
      emitDetached(item)
      paint()
    }
    const editProps = {
      block, allBlocks, onChange: update,
      onCreateQuizAttachment: createAttachment,
      onUpdateQuizAttachment: (id: string, next: BookBlock) => update({ ...next, id }),
      onMoveQuizAttachmentToRoot: detach,
    }
    root.render(onDetach ? (
      <DndContext>
        {block.type !== 'image' && <BlockInlineEditRenderer {...editProps} />}
        <details className="music-settings" open={block.type === 'image' || undefined}>
          <summary>Configurações do bloco</summary>
          <BlockPropertiesRenderer {...editProps} />
        </details>
      </DndContext>
    ) : <BlockViewRenderer block={block} allBlocks={allBlocks} />)
  }

  function emitDetached(item: BookBlock) {
    const type = Object.keys(types).find(label => types[label] === item.type)
    if (type) onDetach?.({ type, body: '', music: [item] })
  }

  paint()
}
