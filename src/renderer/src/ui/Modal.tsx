import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'

interface ModalProps {
  open: boolean
  onClose: () => void
  titleId?: string
  children: ReactNode
  className?: string
  /** Control that should hold focus once the dialog opens. */
  initialFocusRef?: RefObject<HTMLElement | null>
}

/**
 * Native <dialog> wrapper: top-layer rendering, Escape handling, focus trapping,
 * and focus restoration all come from the platform instead of a hand-written modal.
 */
export function Modal({
  open,
  onClose,
  titleId,
  children,
  className = '',
  initialFocusRef
}: ModalProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fallbackTitleId = useId()
  const labelledBy = titleId ?? fallbackTitleId

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
      // React applies autoFocus while the dialog is still closed, where the
      // browser ignores it, and showModal() then picks the first control in
      // DOM order. Hand focus to the control the caller explicitly chose.
      initialFocusRef?.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open, initialFocusRef])

  return (
    <dialog
      ref={dialogRef}
      className={`modal ${className}`.trim()}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={() => {
        // A programmatic close after `open` went false must not call back twice.
        if (open) {
          onClose()
        }
      }}
      onMouseDown={(event) => {
        // The dialog itself has no padding, so a direct hit is the backdrop.
        if (event.target === dialogRef.current) {
          onClose()
        }
      }}
    >
      {open ? <div className="modal-body">{children}</div> : null}
    </dialog>
  )
}

export { useId as useModalTitleId }
