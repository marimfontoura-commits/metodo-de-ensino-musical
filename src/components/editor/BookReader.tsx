import type { CSSProperties } from 'react'
import type { Book } from '../../models/book'
import { BlockViewRenderer } from '../blocks/registry'
import { getRootBlocks } from '../blocks/quizAttachmentSlots'
import { HEADING_BLOCK_TYPE, normalizeHeadingSettings } from '../blocks/HeadingBlock'
import { BookTitleBanner } from './BookTitleBanner'
import { PedagogicalKicker } from './PedagogicalKicker'
import { getPedagogicalRole } from './pedagogicalRoles'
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
          {rootBlocks.map((block, blockIndex) => {
            const sectionHeading = [...rootBlocks.slice(0, blockIndex + 1)].reverse().find(
              (candidate) => candidate.type === HEADING_BLOCK_TYPE
                && normalizeHeadingSettings(candidate.settings).level === 1,
            )
            const sectionTagId = sectionHeading
              ? normalizeHeadingSettings(sectionHeading.settings).tagId
              : undefined
            const sectionAccent = book.tags.find((tag) => tag.id === sectionTagId)?.color

            const pedagogicalRole = getPedagogicalRole(block)
            const style = sectionAccent ? { '--section-accent': sectionAccent } as CSSProperties : undefined

            return (
              <section
                key={block.id}
                className={getReaderBlockClassName(block.type)}
                data-pedagogical-role={pedagogicalRole ?? undefined}
                style={style}
              >
                {pedagogicalRole ? <PedagogicalKicker role={pedagogicalRole} /> : null}
                <BlockViewRenderer block={block} allBlocks={book.blocks} bookTags={book.tags} />
              </section>
            )
          })}
        </div>
      </article>
    </main>
  )
}
