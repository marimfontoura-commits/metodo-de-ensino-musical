import { useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
} from '@dnd-kit/core'
import './App.css'
import { TopBar, SidePanel, BookCanvas, BookReader, PropertiesInspector } from './components/editor'
import type { BlockType, Book, BookBlock, EditorMode } from './models/book'
import { createInitialBook, createNewBlock } from './services/bookFactory'
import {
  attachBlockToQuizSlot,
  cloneBlock,
  insertBlock,
  insertBlockAtRootIndex,
  moveAttachedBlockToRoot,
  moveBlockDown,
  moveBlockUp,
  removeBlock,
  reorderBlocks,
  updateBlock,
} from './services/bookMutations'
import type { QuizDropTarget } from './components/blocks/QuizBlock/quizAttachmentDnd'
import { loadBook, migrateLegacyQuizImages, saveBook } from './services/bookStorageService'
import { createBlockByType, createInteractiveResponseBlockByType } from './components/blocks/registry'
import { getBlockDefinition } from './components/blocks/registry'
import type { QuizAttachmentTarget } from './components/blocks/types'
import { Badge } from './components/ui'
import { isLibraryDragData } from './components/editor/editorDnd'

const editorCollisionDetection: CollisionDetection = (args) =>
  isLibraryDragData(args.active.data.current) ? pointerWithin(args) : closestCenter(args)

function App() {
  const [book, setBook] = useState<Book>(() => migrateLegacyQuizImages(loadBook() ?? createInitialBook()))
  const [mode, setMode] = useState<EditorMode>('edit')
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null)
  const [draggedLibraryType, setDraggedLibraryType] = useState<BlockType | null>(null)
  const editorDndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  useEffect(() => {
    saveBook(book)
  }, [book])

  const selectedIndex = useMemo(
    () => book.blocks.findIndex((block) => block.id === selectedBlockId),
    [book.blocks, selectedBlockId],
  )

  const selectedBlock = useMemo(
    () => book.blocks.find((block) => block.id === selectedBlockId) ?? null,
    [book.blocks, selectedBlockId],
  )

  function handleAddBlock(type: BlockType) {
    const nextBlock = createNewBlock(type)
    setBook((current) => insertBlock(current, nextBlock))
    setSelectedBlockId(nextBlock.id)
  }

  function handleInsertLibraryBlock(type: BlockType, rootIndex: number) {
    const nextBlock = createNewBlock(type)
    setBook((current) => insertBlockAtRootIndex(current, nextBlock, rootIndex))
    setSelectedBlockId(nextBlock.id)
  }

  function handleUpdateBlock(blockId: string, nextBlock: BookBlock) {
    setBook((current) => updateBlock(current, blockId, nextBlock))
  }

  function handleDuplicateBlock(blockId: string) {
    setBook((current) => cloneBlock(current, blockId))
  }

  function handleDeleteBlock(blockId: string) {
    setBook((current) => removeBlock(current, blockId))
    setSelectedBlockId((current) => (current === blockId ? null : current))
  }

  function handleMoveBlockUp(blockId: string) {
    setBook((current) => moveBlockUp(current, blockId))
  }

  function handleMoveBlockDown(blockId: string) {
    setBook((current) => moveBlockDown(current, blockId))
  }

  function handleReorderBlocks(activeId: string, overId: string) {
    setBook((current) => reorderBlocks(current, activeId, overId))
  }

  function handleAttachBlockToQuizSlot(blockId: string, target: QuizDropTarget) {
    setBook((current) => attachBlockToQuizSlot(current, blockId, target))
  }

  function handleMoveAttachedBlockToRoot(blockId: string, overRootBlockId?: string) {
    setBook((current) => moveAttachedBlockToRoot(current, blockId, overRootBlockId))
  }

  function handleCreateQuizAttachment(type: string, target: QuizAttachmentTarget): BookBlock | null {
    const nextBlock = target.kind === 'response'
      ? createInteractiveResponseBlockByType(type)
      : createBlockByType(type)
    setBook((current) => attachBlockToQuizSlot(insertBlock(current, nextBlock), nextBlock.id, target))
    return nextBlock
  }

  function handleMoveQuizAttachmentToRoot(blockId: string, quizBlockId: string) {
    setBook((current) => moveAttachedBlockToRoot(current, blockId, undefined, quizBlockId))
  }

  return (
    <div className="editor-shell">
      <TopBar bookTitle={book.title} mode={mode} onSetMode={setMode} />

      {mode === 'edit' ? (
        <DndContext
          sensors={editorDndSensors}
          collisionDetection={editorCollisionDetection}
          autoScroll={{ threshold: { x: 0.08, y: 0.08 }, acceleration: 6, interval: 10 }}
          onDragStart={({ active }) => {
            const data = active.data.current
            setDraggedLibraryType(isLibraryDragData(data) ? data.blockType : null)
          }}
          onDragEnd={() => setDraggedLibraryType(null)}
          onDragCancel={() => setDraggedLibraryType(null)}
        >
          <div className="editor-layout edit-mode-with-inspector">
          <SidePanel onAddBlock={handleAddBlock} />

          <section className="editor-content">
            <div className="book-meta">
              <Badge tone={selectedIndex >= 0 ? 'info' : undefined}>
                {selectedIndex >= 0
                  ? `Bloco selecionado: ${selectedIndex + 1}`
                  : 'Nenhum bloco selecionado'}
              </Badge>
            </div>

            <BookCanvas
              book={book}
              mode="edit"
              selectedBlockId={selectedBlockId}
              onSelectBlock={setSelectedBlockId}
              onClearSelection={() => setSelectedBlockId(null)}
              onUpdateBlock={handleUpdateBlock}
              onUpdateTitle={(nextTitle) =>
                setBook((current) => ({
                  ...current,
                  title: nextTitle,
                }))
              }
              onDuplicateBlock={handleDuplicateBlock}
              onDeleteBlock={handleDeleteBlock}
              onMoveBlockUp={handleMoveBlockUp}
              onMoveBlockDown={handleMoveBlockDown}
              onReorderBlocks={handleReorderBlocks}
              onAttachBlockToQuizSlot={handleAttachBlockToQuizSlot}
              onMoveAttachedBlockToRoot={handleMoveAttachedBlockToRoot}
              onCreateQuizAttachment={handleCreateQuizAttachment}
              onMoveQuizAttachmentToRoot={handleMoveQuizAttachmentToRoot}
              onInsertLibraryBlock={handleInsertLibraryBlock}
            />
          </section>

          <PropertiesInspector
            selectedBlock={selectedBlock}
            onChangeBlock={handleUpdateBlock}
            allBlocks={book.blocks}
            bookTags={book.tags}
            onChangeBookTags={(tags) => setBook((current) => ({ ...current, tags }))}
          />
          </div>
          <DragOverlay dropAnimation={null}>
            {draggedLibraryType ? (
              <div className="library-drag-preview">
                <strong aria-hidden="true">{getBlockDefinition(draggedLibraryType)?.icon}</strong>
                <span>{getBlockDefinition(draggedLibraryType)?.name ?? draggedLibraryType}</span>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="reader-layout">
          <BookReader book={book} />
        </div>
      )}
    </div>
  )
}

export default App
