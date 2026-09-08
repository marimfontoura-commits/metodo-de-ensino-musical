import { useDraggable } from '@dnd-kit/core'
import type { BlockType } from '../../models/book'
import { BLOCK_REGISTRY } from '../blocks/registry'
import { IconButton, Tooltip } from '../ui'
import { getLibraryDragId } from './editorDnd'
import '../../styles/editor.css'

interface SidePanelProps {
  onAddBlock: (type: BlockType) => void
}

interface DraggablePaletteItemProps {
  item: (typeof BLOCK_REGISTRY)[number]
  onAddBlock: (type: BlockType) => void
}

function DraggablePaletteItem({ item, onAddBlock }: DraggablePaletteItemProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: getLibraryDragId(item.id),
    data: { kind: 'library-block', blockType: item.id },
  })

  return (
    <li
      ref={setNodeRef}
      className="palette-item"
      data-dragging={isDragging}
    >
      <span
        className="palette-label palette-drag-handle"
        aria-label={`${item.name}. Arraste para inserir no livro.`}
        {...attributes}
        {...listeners}
      >
        <strong aria-hidden="true">{item.icon}</strong>
        <span>{item.name}</span>
      </span>
      <Tooltip content={`Adicionar ${item.name}`}>
        <IconButton type="button" label={`Adicionar ${item.name}`} onClick={() => onAddBlock(item.id)}>
          <span className="palette-add-icon" aria-hidden="true">+</span>
        </IconButton>
      </Tooltip>
    </li>
  )
}

export function SidePanel({ onAddBlock }: SidePanelProps) {
  const groups = [
    { title: 'Conteúdo', blockIds: ['heading', 'text', 'image'] },
    { title: 'Atividades', blockIds: ['quiz'] },
    { title: 'Música', blockIds: ['piano', 'staff'] },
  ]

  return (
    <aside className="side-panel" aria-label="Biblioteca de blocos">
      <div className="panel-heading">
        <span className="panel-eyebrow">Estrutura</span>
        <h2 className="panel-title">Biblioteca</h2>
        <p className="panel-helper">Arraste para posicionar ou use + para adicionar ao final.</p>
      </div>

      <div className="palette-groups">
        {groups.map((group) => {
          const items = BLOCK_REGISTRY.filter((item) => group.blockIds.includes(item.id))
          if (items.length === 0) return null

          return (
            <section key={group.title} className="palette-group" aria-labelledby={`palette-${group.title}`}>
              <h3 id={`palette-${group.title}`} className="palette-group-title">{group.title}</h3>
              <ul className="palette-list">
                {items.map((item) => (
                  <DraggablePaletteItem key={item.id} item={item} onAddBlock={onAddBlock} />
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </aside>
  )
}
