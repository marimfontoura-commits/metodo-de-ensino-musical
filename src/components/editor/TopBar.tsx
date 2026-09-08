import type { EditorMode } from '../../models/book'
import { Button } from '../ui'
import '../../styles/editor.css'

interface TopBarProps {
  bookTitle: string
  mode: EditorMode
  onSetMode: (mode: EditorMode) => void
}

export function TopBar({ bookTitle, mode, onSetMode }: TopBarProps) {
  if (mode === 'preview') {
    return (
      <header className="top-bar reader-top-bar">
        <div className="top-bar-context">
          <span className="top-bar-eyebrow">Visualização da aluna</span>
          <span className="project-name">{bookTitle?.trim() || 'Livro sem título'}</span>
        </div>
        <Button type="button" variant="secondary" compact onClick={() => onSetMode('edit')}>
          Voltar ao editor
        </Button>
      </header>
    )
  }

  return (
    <header className="top-bar">
      <div className="top-bar-context">
        <span className="top-bar-eyebrow">Editor de atividades</span>
        <span className="project-name">{bookTitle?.trim() || 'Livro sem título'}</span>
      </div>
      <div className="mode-switcher" aria-label="Modo de trabalho">
        <span className="mode-label">Modo</span>
        <div className="mode-actions">
        <Button
          type="button"
          variant="primary"
          compact
          className="mode-button"
          aria-pressed="true"
          onClick={() => onSetMode('edit')}
        >
          Editar
        </Button>
        <Button
          type="button"
          variant="secondary"
          compact
          className="mode-button"
          aria-pressed="false"
          onClick={() => onSetMode('preview')}
        >
          Visualizar
        </Button>
        </div>
      </div>
    </header>
  )
}
