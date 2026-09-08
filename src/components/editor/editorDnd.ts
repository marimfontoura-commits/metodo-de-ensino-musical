import type { BlockType } from '../../models/book'

export const LIBRARY_DRAG_PREFIX = 'library-block:'
export const LIBRARY_INSERT_PREFIX = 'library-insert:'

export interface LibraryDragData {
  kind: 'library-block'
  blockType: BlockType
}

export function getLibraryDragId(type: BlockType) {
  return `${LIBRARY_DRAG_PREFIX}${type}`
}

export function getLibraryInsertId(index: number, placement: 'before' | 'after' | 'empty' = 'after') {
  return `${LIBRARY_INSERT_PREFIX}${index}:${placement}`
}

export function parseLibraryInsertIndex(id: string): number | null {
  if (!id.startsWith(LIBRARY_INSERT_PREFIX)) return null
  const index = Number(id.slice(LIBRARY_INSERT_PREFIX.length).split(':')[0])
  return Number.isInteger(index) && index >= 0 ? index : null
}

export function isLibraryDragData(value: unknown): value is LibraryDragData {
  if (!value || typeof value !== 'object') return false
  const data = value as Partial<LibraryDragData>
  return data.kind === 'library-block' && typeof data.blockType === 'string'
}
