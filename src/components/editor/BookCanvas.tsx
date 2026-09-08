import {
  useDndContext,
  useDndMonitor,
  useDroppable,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import type { Book, BookBlock, BlockType, EditorMode } from '../../models/book'
import type { BlockEditComponentProps } from '../blocks/types'
import { canBlockAttachToQuiz } from '../blocks/registry'
import { QUIZ_BLOCK_TYPE, normalizeQuizContent } from '../blocks/QuizBlock'
import {
  ROOT_DROP_ZONE_ID,
  parseQuizDropTarget,
  type QuizDropTarget,
} from '../blocks/QuizBlock/quizAttachmentDnd'
import { getRootBlocks } from '../blocks/quizAttachmentSlots'
import { SortableBlockItem } from './SortableBlockItem'
import { BookTitleBanner } from './BookTitleBanner'
import { getLibraryInsertId, isLibraryDragData, parseLibraryInsertIndex } from './editorDnd'
import '../../styles/editor.css'

interface BookCanvasProps {
  book: Book
  mode: EditorMode
  selectedBlockId: string | null
  onSelectBlock: (blockId: string) => void
  onClearSelection: () => void
  onUpdateBlock: (blockId: string, block: BookBlock) => void
  onUpdateTitle: (nextTitle: string) => void
  onDuplicateBlock: (blockId: string) => void
  onDeleteBlock: (blockId: string) => void
  onMoveBlockUp: (blockId: string) => void
  onMoveBlockDown: (blockId: string) => void
  onReorderBlocks: (activeId: string, overId: string) => void
  onAttachBlockToQuizSlot: (blockId: string, target: QuizDropTarget) => void
  onMoveAttachedBlockToRoot: (blockId: string, overRootBlockId?: string) => void
  onCreateQuizAttachment: NonNullable<BlockEditComponentProps['onCreateQuizAttachment']>
  onMoveQuizAttachmentToRoot: NonNullable<BlockEditComponentProps['onMoveQuizAttachmentToRoot']>
  onInsertLibraryBlock: (type: BlockType, rootIndex: number) => void
}

interface LibraryInsertZoneProps {
  index: number
  enabled: boolean
  placement?: 'before' | 'after'
  empty?: boolean
}

function LibraryInsertZone({ index, enabled, placement = 'after', empty = false }: LibraryInsertZoneProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: getLibraryInsertId(index, empty ? 'empty' : placement),
    disabled: !enabled,
    data: { kind: 'library-insert-zone', rootIndex: index },
  })

  const classes = [
    'library-insert-zone',
    enabled ? 'is-visible' : '',
    isOver ? 'is-active' : '',
    !empty ? `is-${placement}` : '',
    empty ? 'is-empty' : '',
  ].filter(Boolean).join(' ')

  return (
    <div ref={setNodeRef} className={classes} aria-label={`Inserir bloco na posição ${index + 1}`}>
      <span className="library-insert-indicator"><span>Inserir aqui</span></span>
    </div>
  )
}

export function BookCanvas({
  book,
  mode,
  selectedBlockId,
  onSelectBlock,
  onClearSelection,
  onUpdateBlock,
  onUpdateTitle,
  onDuplicateBlock,
  onDeleteBlock,
  onMoveBlockUp,
  onMoveBlockDown,
  onReorderBlocks,
  onAttachBlockToQuizSlot,
  onMoveAttachedBlockToRoot,
  onCreateQuizAttachment,
  onMoveQuizAttachmentToRoot,
  onInsertLibraryBlock,
}: BookCanvasProps) {
  const rootBlocks = getRootBlocks(book.blocks)
  const { active } = useDndContext()
  const isLibraryDragging = isLibraryDragData(active?.data.current)
  const { setNodeRef: setRootDropRef } = useDroppable({
    id: ROOT_DROP_ZONE_ID,
    data: {
      kind: 'root-drop-zone',
    },
  })

  function getQuizSlotOccupant(target: QuizDropTarget): string | undefined {
    const quizBlock = book.blocks.find((block) => block.id === target.quizBlockId && block.type === QUIZ_BLOCK_TYPE)
    if (!quizBlock) {
      return undefined
    }

    const content = normalizeQuizContent(quizBlock.content)
    if (target.kind === 'question') {
      return content.promptBlockId
    }

    return content.options.find((option) => option.id === target.optionId)?.blockId
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over) {
      return
    }

    const activeId = String(active.id)
    const overId = String(over.id)

    if (isLibraryDragData(active.data.current)) {
      const insertIndex = parseLibraryInsertIndex(overId)
      if (insertIndex !== null) {
        onInsertLibraryBlock(active.data.current.blockType, insertIndex)
      }
      return
    }

    const activeBlock = book.blocks.find((block) => block.id === activeId)
    if (!activeBlock) {
      return
    }

    const overQuizTarget = parseQuizDropTarget(overId)
    if (overQuizTarget) {
      if (!canBlockAttachToQuiz(activeBlock.type)) {
        return
      }

      const occupant = getQuizSlotOccupant(overQuizTarget)
      if (occupant && occupant !== activeId) {
        return
      }

      onAttachBlockToQuizSlot(activeId, overQuizTarget)
      return
    }

    if (overId === ROOT_DROP_ZONE_ID) {
      onMoveAttachedBlockToRoot(activeId)
      return
    }

    if (activeId === overId) {
      return
    }

    const overIsRootBlock = rootBlocks.some((block) => block.id === overId)
    if (!overIsRootBlock) {
      return
    }

    const activeIsRootBlock = rootBlocks.some((block) => block.id === activeId)
    if (activeIsRootBlock) {
      onReorderBlocks(activeId, overId)
      return
    }

    onMoveAttachedBlockToRoot(activeId, overId)
  }

  useDndMonitor({ onDragEnd: handleDragEnd })

  return (
    <main
      className="book-column"
      aria-label="Area do livro"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClearSelection()
        }
      }}
    >
      <BookTitleBanner
        title={book.title}
        editable={mode === 'edit'}
        onChangeTitle={onUpdateTitle}
        onFocusTitle={onClearSelection}
      />
      {rootBlocks.length === 0 ? (
        <div className="empty-state canvas-empty-state">
          <span className="canvas-empty-icon" aria-hidden="true">＋</span>
          <strong>Comece sua atividade</strong>
          <p>Adicione um bloco pela Biblioteca ao lado.</p>
          <LibraryInsertZone index={0} enabled={isLibraryDragging} empty />
        </div>
      ) : null}

      <SortableContext items={rootBlocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
          <div
            className={isLibraryDragging ? 'blocks-list is-library-dragging' : 'blocks-list'}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                onClearSelection()
              }
            }}
          >
            {rootBlocks.map((block, index) => (
              <div key={block.id} className="block-with-insert-zone">
                <LibraryInsertZone index={index} enabled={isLibraryDragging} placement="before" />
                <SortableBlockItem
                  block={block}
                  allBlocks={book.blocks}
                  mode={mode}
                  isSelected={selectedBlockId === block.id}
                  onSelect={() => onSelectBlock(block.id)}
                  onChange={(next) => onUpdateBlock(block.id, next)}
                  onDuplicate={() => onDuplicateBlock(block.id)}
                  onDelete={() => onDeleteBlock(block.id)}
                  onMoveUp={() => onMoveBlockUp(block.id)}
                  onMoveDown={() => onMoveBlockDown(block.id)}
                  onCreateQuizAttachment={onCreateQuizAttachment}
                  onUpdateQuizAttachment={onUpdateBlock}
                  onMoveQuizAttachmentToRoot={onMoveQuizAttachmentToRoot}
                />
                <LibraryInsertZone index={index + 1} enabled={isLibraryDragging} />
              </div>
            ))}

            <div
              ref={setRootDropRef}
              className="root-drop-marker"
              aria-label="Area para soltar bloco na raiz"
            />
          </div>
      </SortableContext>
    </main>
  )
}
