import type { BookBlock, BookTag } from '../../models/book'
import { BlockPropertiesRenderer, getBlockLabel, hasPropertiesEditor } from '../blocks/registry'
import '../../styles/editor.css'

interface PropertiesInspectorProps {
  selectedBlock: BookBlock | null
  onChangeBlock: (blockId: string, next: BookBlock) => void
  bookTags: BookTag[]
  allBlocks: BookBlock[]
  onChangeBookTags: (tags: BookTag[]) => void
}

export function PropertiesInspector({ selectedBlock, onChangeBlock, bookTags, allBlocks, onChangeBookTags }: PropertiesInspectorProps) {
  if (!selectedBlock) {
    return (
      <aside className="inspector-panel" aria-label="Painel de propriedades">
        <div className="panel-heading">
          <span className="panel-eyebrow">Configuração</span>
          <h2 className="panel-title">Propriedades</h2>
        </div>
        <div className="inspector-empty">
          <span className="inspector-empty-icon" aria-hidden="true">◇</span>
          <strong>Nenhum bloco selecionado</strong>
          <p>Selecione um bloco no canvas para configurar suas propriedades.</p>
        </div>
      </aside>
    )
  }

  const hasProperties = hasPropertiesEditor(selectedBlock.type)

  return (
    <aside className="inspector-panel" aria-label="Painel de propriedades">
      <div className="panel-heading inspector-heading">
        <span className="panel-eyebrow">Configuração</span>
        <h2 className="panel-title">Propriedades</h2>
        <p className="inspector-meta">Bloco: {getBlockLabel(selectedBlock.type)}</p>
      </div>

      {hasProperties ? (
        <div className="inspector-content">
          <BlockPropertiesRenderer
            block={selectedBlock}
            onChange={(next) => onChangeBlock(selectedBlock.id, next)}
            allBlocks={allBlocks}
            bookTags={bookTags}
            onChangeBookTags={onChangeBookTags}
          />
        </div>
      ) : (
        <div className="inspector-empty inspector-empty--compact">
          <strong>Sem configurações adicionais</strong>
          <p>Edite este conteúdo diretamente no canvas.</p>
        </div>
      )}
    </aside>
  )
}
