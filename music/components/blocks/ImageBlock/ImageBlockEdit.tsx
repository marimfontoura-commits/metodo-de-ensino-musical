import { useState } from 'react'
import type { ImageBlockData } from './types'
import { ImageBlockMedia } from './ImageBlockMedia'

export function ImageBlockEdit({ block, onChange }: { block: ImageBlockData; onChange: (next: ImageBlockData) => void }) {
  const [error, setError] = useState('')
  const content = block.content
  const update = (data: Partial<ImageBlockData['content']>) => onChange({
    ...block, content: { ...content, sourceType: 'url', ...data },
  })
  const embedded = content.url?.startsWith('data:')
  return <div className="block-content">
    <label>Link HTTPS da imagem
      <input type="url" value={embedded ? '' : content.url ?? ''} onChange={event => update({ url: event.target.value })} />
    </label>
    <label>Carregar imagem (até 1 MB)
      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
        const file = event.currentTarget.files?.[0]
        if (!file) return
        event.currentTarget.value = ''
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1_000_000) {
          setError('Escolha uma imagem PNG, JPEG ou WebP de até 1 MB.')
          return
        }
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof reader.result === 'string') update({ url: reader.result })
          setError('')
        }
        reader.onerror = () => setError('Não foi possível carregar a imagem.')
        reader.readAsDataURL(file)
      }} />
    </label>
    <label>Texto alternativo
      <input value={content.alt ?? ''} onChange={event => update({ alt: event.target.value })} />
    </label>
    {error && <p role="alert">{error}</p>}
    <ImageBlockMedia block={block} emptyMessage="Selecione uma imagem." />
  </div>
}
