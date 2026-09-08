import { CSS } from '@dnd-kit/utilities'
import { useSortable } from '@dnd-kit/sortable'
import type { BookBlock, EditorMode } from '../../models/book'
import type { BlockEditComponentProps } from '../blocks/types'
import {
  BlockInlineEditRenderer,
  BlockViewRenderer,
  canBlockAttachToQuiz,
  getBlockLabel,
  hasInlineEditing,
} from '../blocks/registry'
import { IconButton, Tooltip } from '../ui'
import { EditorIcon } from './EditorIcon'
import '../../styles/editor.css'

interface SortableBlockItemProps {
  block: BookBlock
  allBlocks: BookBlock[]
  isSelected: boolean
  mode: EditorMode
  onSelect: () => void
  onChange: (next: BookBlock) => void
  onDuplicate: () => void
  onDelete: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onCreateQuizAttachment?: BlockEditComponentProps['onCreateQuizAttachment']
  onUpdateQuizAttachment?: BlockEditComponentProps['onUpdateQuizAttachment']
  onMoveQuizAttachmentToRoot?: BlockEditComponentProps['onMoveQuizAttachmentToRoot']
}

export function SortableBlockItem({
  block,
  allBlocks,
  isSelected,
  mode,
  onSelect,
  onChange,
  onDuplicate,
  onDelete,
  onMoveUp,
  onMoveDown,
  onCreateQuizAttachment,
  onUpdateQuizAttachment,
  onMoveQuizAttachmentToRoot,
}: SortableBlockItemProps) {
  const canAttachToQuiz = canBlockAttachToQuiz(block.type)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    disabled: mode === 'preview',
    data: {
      kind: 'block',
      blockId: block.id,
      canAttachToQuiz,
      source: 'root',
    },
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const canEditBlock = mode === 'edit' && isSelected
  const showInlineEditor = canEditBlock && hasInlineEditing(block.type)

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={isSelected ? 'book-block selected' : 'book-block'}
      onClick={() => onSelect()}
      data-dragging={isDragging}
      tabIndex={0}
      aria-label={`${getBlockLabel(block.type)}. Bloco editável.`}
    >
      {mode === 'edit' ? (
        <div className="block-toolbar">
          <span className="block-tag">{getBlockLabel(block.type)}</span>
          <div className="block-actions">
            <Tooltip content="Mover para cima">
              <IconButton type="button" onClick={onMoveUp} label="Mover para cima"><EditorIcon name="arrowUp" /></IconButton>
            </Tooltip>
            <Tooltip content="Mover para baixo">
              <IconButton type="button" onClick={onMoveDown} label="Mover para baixo"><EditorIcon name="arrowDown" /></IconButton>
            </Tooltip>
            <Tooltip content="Duplicar bloco">
              <IconButton type="button" onClick={onDuplicate} label="Duplicar bloco"><EditorIcon name="duplicate" /></IconButton>
            </Tooltip>
            <Tooltip content="Excluir bloco">
              <IconButton type="button" className="block-delete-action" onClick={onDelete} label="Excluir bloco"><EditorIcon name="delete" /></IconButton>
            </Tooltip>
            <Tooltip content="Arrastar para reordenar">
              <IconButton
                type="button"
                className="drag-handle"
                label="Arrastar para reordenar"
                {...attributes}
                {...listeners}
              >
                <EditorIcon name="drag" />
              </IconButton>
            </Tooltip>
          </div>
        </div>
      ) : null}

      <div className="block-main-content">
        {showInlineEditor ? (
          <BlockInlineEditRenderer
            block={block}
            onChange={onChange}
            allBlocks={allBlocks}
            onCreateQuizAttachment={onCreateQuizAttachment}
            onUpdateQuizAttachment={onUpdateQuizAttachment}
            onMoveQuizAttachmentToRoot={onMoveQuizAttachmentToRoot}
          />
        ) : (
          <BlockViewRenderer block={block} allBlocks={allBlocks} />
        )}
      </div>
    </article>
  )
}
