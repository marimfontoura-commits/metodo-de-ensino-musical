import type { BookTag } from '../models/book'

export const DEFAULT_BOOK_TAG_COLOR = '#286b9e'

export function normalizeBookTagColor(value: unknown): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : DEFAULT_BOOK_TAG_COLOR
}

export function normalizeBookTags(value: unknown): BookTag[] {
  if (!Array.isArray(value)) return []

  const ids = new Set<string>()
  return value.flatMap((candidate) => {
    const raw = candidate as Partial<BookTag>
    const id = typeof raw.id === 'string' ? raw.id.trim() : ''
    if (!id || ids.has(id)) return []

    ids.add(id)
    return [{
      id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Tag sem nome',
      color: normalizeBookTagColor(raw.color),
    }]
  })
}
