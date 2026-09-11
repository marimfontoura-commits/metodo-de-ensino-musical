export type BlockType = string

export interface BookBlock {
  id: string
  type: BlockType
  content: unknown
  settings: unknown
}

export interface BookTag {
  id: string
  name: string
  color: string
}

export interface Book {
  id: string
  title: string
  tags: BookTag[]
  blocks: BookBlock[]
}

export type EditorMode = 'edit' | 'preview'
