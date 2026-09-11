import { useState } from 'react'
import type { BookBlock, BookTag } from '../../../models/book'
import { Button, SelectField, TextField } from '../../ui'
import { ModalDialog } from '../../editor/ModalDialog'
import { createId } from '../../../services/idService'
import { DEFAULT_BOOK_TAG_COLOR, normalizeBookTagColor } from '../../../services/bookTags'
import {
  normalizeHeadingAlignment,
  normalizeHeadingLevel,
  normalizeHeadingSettings,
  type HeadingBlockData,
} from './types'
import '../../../styles/blocks.css'

interface HeadingBlockPropertiesProps {
  block: HeadingBlockData
  onChange: (next: HeadingBlockData) => void
  allBlocks?: BookBlock[]
  bookTags?: BookTag[]
  onChangeBookTags?: (tags: BookTag[]) => void
}

export function HeadingBlockProperties({
  block,
  onChange,
  allBlocks = [],
  bookTags = [],
  onChangeBookTags,
}: HeadingBlockPropertiesProps) {
  const settings = normalizeHeadingSettings(block.settings)
  const [isManagingTags, setIsManagingTags] = useState(false)
  const [editingTagId, setEditingTagId] = useState<string | null>(null)
  const [tagName, setTagName] = useState('')
  const [tagColor, setTagColor] = useState(DEFAULT_BOOK_TAG_COLOR)

  function startNewTag() {
    setEditingTagId(null)
    setTagName('')
    setTagColor(DEFAULT_BOOK_TAG_COLOR)
  }

  function startEditingTag(tag: BookTag) {
    setEditingTagId(tag.id)
    setTagName(tag.name)
    setTagColor(tag.color)
  }

  function saveTag() {
    const name = tagName.trim()
    if (!name || !onChangeBookTags) return

    const color = normalizeBookTagColor(tagColor)
    if (editingTagId) {
      onChangeBookTags(bookTags.map((tag) => tag.id === editingTagId ? { ...tag, name, color } : tag))
    } else {
      onChangeBookTags([...bookTags, { id: createId('tag'), name, color }])
    }
    startNewTag()
  }

  function tagIsInUse(tagId: string) {
    return allBlocks.some((candidate) => candidate.type === 'heading' && normalizeHeadingSettings(candidate.settings).tagId === tagId)
  }

  return (
    <div className="block-content">
      <label className="field-label" htmlFor={`heading-level-${block.id}`}>
        Hierarquia
      </label>
      <select
        id={`heading-level-${block.id}`}
        className="select-input"
        value={settings.level}
        onChange={(event) =>
          onChange({
            ...block,
            settings: {
              ...settings,
              level: normalizeHeadingLevel(Number(event.target.value)),
            },
          })
        }
      >
        <option value={1}>Seção</option>
        <option value={2}>Subseção</option>
        <option value={3}>Subtópico</option>
      </select>

      {settings.level === 1 ? (
        <div className="heading-tag-settings">
          <SelectField
            id={`heading-tag-${block.id}`}
            label="Tag"
            value={settings.tagId ?? ''}
            onChange={(event) => onChange({
              ...block,
              settings: { ...settings, tagId: event.target.value || undefined },
            })}
          >
            <option value="">Sem tag</option>
            {bookTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </SelectField>
          <Button type="button" variant="ghost" compact onClick={() => { startNewTag(); setIsManagingTags(true) }}>
            Gerenciar tags
          </Button>
        </div>
      ) : null}

      <label className="field-label" htmlFor={`heading-align-${block.id}`}>
        Alinhamento
      </label>
      <select
        id={`heading-align-${block.id}`}
        className="select-input"
        value={settings.alignment}
        onChange={(event) =>
          onChange({
            ...block,
            settings: {
              ...settings,
              alignment: normalizeHeadingAlignment(event.target.value),
            },
          })
        }
      >
        <option value="left">Esquerda</option>
        <option value="center">Centro</option>
        <option value="right">Direita</option>
      </select>

      <label className="field-label" htmlFor={`heading-bold-${block.id}`}>
        <input
          id={`heading-bold-${block.id}`}
          type="checkbox"
          checked={settings.bold}
          onChange={(event) =>
            onChange({
              ...block,
              settings: {
                ...settings,
                bold: event.target.checked,
              },
            })
          }
        />{' '}
        Negrito
      </label>

      <label className="field-label" htmlFor={`heading-italic-${block.id}`}>
        <input
          id={`heading-italic-${block.id}`}
          type="checkbox"
          checked={settings.italic}
          onChange={(event) =>
            onChange({
              ...block,
              settings: {
                ...settings,
                italic: event.target.checked,
              },
            })
          }
        />{' '}
        Italico
      </label>

      <ModalDialog isOpen={isManagingTags} title="Tags do livro" onClose={() => setIsManagingTags(false)}>
        <div className="book-tags-dialog">
          <div className="quiz-modal-header">
            <h3 className="quiz-modal-title">Tags do livro</h3>
            <Button type="button" variant="ghost" compact onClick={() => setIsManagingTags(false)}>Fechar</Button>
          </div>

          {bookTags.length ? (
            <ul className="book-tags-list">
              {bookTags.map((tag) => {
                const inUse = tagIsInUse(tag.id)
                return (
                  <li key={tag.id}>
                    <span className="book-tag-summary"><span style={{ backgroundColor: tag.color }} aria-hidden="true" />{tag.name}</span>
                    <div>
                      <Button type="button" variant="ghost" compact onClick={() => startEditingTag(tag)}>Editar</Button>
                      <Button
                        type="button"
                        variant="danger"
                        compact
                        disabled={inUse || !onChangeBookTags}
                        title={inUse ? 'Remova esta tag das seções antes de excluí-la.' : undefined}
                        onClick={() => onChangeBookTags?.(bookTags.filter((candidate) => candidate.id !== tag.id))}
                      >
                        Excluir
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : <p className="field-help">Nenhuma tag criada ainda.</p>}

          <div className="book-tag-form">
            <h4>{editingTagId ? 'Editar tag' : 'Nova tag'}</h4>
            <TextField id={`book-tag-name-${block.id}`} label="Nome" value={tagName} onChange={(event) => setTagName(event.target.value)} />
            <label className="ui-field-group" htmlFor={`book-tag-color-${block.id}`}>
              <span className="ui-label">Cor de destaque</span>
              <input id={`book-tag-color-${block.id}`} className="book-tag-color-input" type="color" value={tagColor} onChange={(event) => setTagColor(event.target.value)} />
            </label>
            <div className="book-tag-form-actions">
              {editingTagId ? <Button type="button" variant="ghost" onClick={startNewTag}>Cancelar edição</Button> : null}
              <Button type="button" variant="primary" disabled={!tagName.trim() || !onChangeBookTags} onClick={saveTag}>
                {editingTagId ? 'Salvar alterações' : 'Criar tag'}
              </Button>
            </div>
          </div>
        </div>
      </ModalDialog>
    </div>
  )
}
