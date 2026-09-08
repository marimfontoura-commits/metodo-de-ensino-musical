import type { Book } from '../../models/book'
import { BlockViewRenderer } from '../blocks/registry'
import { getRootBlocks } from '../blocks/quizAttachmentSlots'
import { BookTitleBanner } from './BookTitleBanner'
import '../../styles/editor.css'

interface BookReaderProps {
  book: Book
}

export function BookReader({ book }: BookReaderProps) {
  const rootBlocks = getRootBlocks(book.blocks)

  function getReaderBlockClassName(type: string) {
    if (type === 'quiz') return 'reader-block reader-block--activity'
    if (type === 'piano' || type === 'staff') return 'reader-block reader-block--music'
    if (type === 'image') return 'reader-block reader-block--reading reader-block--image'
    return 'reader-block reader-block--reading'
  }

  return (
    <main className="reader-stage" aria-label="Visualizacao final do livro">
      <article className="reader-book">
        <BookTitleBanner title={book.title} />

        {rootBlocks.length === 0 ? (
          <div className="reader-empty-state">
            <strong>Esta atividade ainda não possui conteúdo.</strong>
            <p>Volte ao modo Editar para começar a construí-la.</p>
          </div>
        ) : null}

        <div className="reader-blocks">
          {rootBlocks.map((block) => (
            <section key={block.id} className={getReaderBlockClassName(block.type)}>
              <BlockViewRenderer block={block} allBlocks={book.blocks} />
            </section>
          ))}
        </div>
      </article>
    </main>
  )
}
