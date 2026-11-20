import type { CSSProperties } from 'react'
import type { BookTag } from '../../../models/book'
import { normalizeHeadingSettings, type HeadingBlockData } from './types'
import { HeadingBlockPresentation } from './HeadingBlockPresentation'
import '../../../styles/blocks.css'

interface HeadingBlockViewProps {
  block: HeadingBlockData
  bookTags?: BookTag[]
}

export function HeadingBlockView({ block, bookTags = [] }: HeadingBlockViewProps) {
  const settings = normalizeHeadingSettings(block.settings)
  const tag = settings.level === 1 ? bookTags.find((candidate) => candidate.id === settings.tagId) : undefined
  const style = tag ? { '--section-accent': tag.color } as CSSProperties : undefined

  return (
    <header
      id={`heading-${block.id}`}
      className={`reader-heading reader-heading--level-${settings.level}${tag ? ' has-editorial-tag' : ''}`}
      data-heading-id={block.id}
      data-tag-id={tag?.id}
      style={style}
    >
      {tag ? <span className="reader-heading-tag"><span aria-hidden="true" />{tag.name}</span> : null}
      <HeadingBlockPresentation settings={settings}>
        {block.content.text || 'Titulo sem texto'}
      </HeadingBlockPresentation>
    </header>
  )
}
