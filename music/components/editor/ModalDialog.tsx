import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { dismissOnBackdrop } from '../../../dialogs.mjs'

interface ModalDialogProps {
  isOpen: boolean
  title: string
  onClose: () => void
  children: ReactNode
  size?: 'default' | 'wide'
}

export function ModalDialog({ isOpen, title, onClose, children, size = 'default' }: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!isOpen || !dialog) return
    const stopListening = dismissOnBackdrop(dialog)
    dialog.showModal()
    return () => {
      stopListening()
      if (dialog.open) dialog.close()
    }
  }, [isOpen])

  if (!isOpen) return null

  return createPortal(
    <dialog
      className={`dismissible-dialog music-dialog${size === 'wide' ? ' music-dialog-wide' : ''}`}
      aria-label={title}
      ref={dialogRef}
      onClose={event => { if (event.target === event.currentTarget && !event.currentTarget.open) onClose() }}
      onClick={event => event.stopPropagation()}
    >
      <div className="dialog-toolbar">
        <h3>{title}</h3>
        <button type="button" onClick={() => dialogRef.current?.close()}>Fechar</button>
      </div>
      <div className="dialog-content">{children}</div>
    </dialog>,
    document.body,
  )
}
