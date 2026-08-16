import { useRef, useEffect } from 'react'
import '../../styles/editor.css'

interface BookTitleBannerProps {
  title: string
  editable?: boolean
  onChangeTitle?: (nextTitle: string) => void
  onFocusTitle?: () => void
}

export function BookTitleBanner({
  title,
  editable = false,
  onChangeTitle,
  onFocusTitle,
}: BookTitleBannerProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Sincroniza o conteúdo do DOM apenas quando o modo editable é ativado,
  // evitando que o React reescreva o innerHTML a cada tecla (o que resetaria o cursor).
  useEffect(() => {
    if (editable && titleRef.current) {
      titleRef.current.textContent = title
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable])

  return (
    <header className="book-title-banner">
      <h1
        ref={titleRef}
        className="book-title"
        contentEditable={editable}
        suppressContentEditableWarning={editable}
        role={editable ? 'textbox' : undefined}
        aria-label="Titulo do livro"
        onInput={(event) => {
          if (!editable || !onChangeTitle) {
            return
          }

          onChangeTitle(event.currentTarget.textContent ?? '')
        }}
        onKeyDown={(event) => {
          if (editable && event.key === 'Enter') {
            event.preventDefault()
          }
        }}
        onFocus={() => {
          if (editable) {
            onFocusTitle?.()
          }
        }}
      >
        {!editable ? title : undefined}
      </h1>
    </header>
  )
}