import { useRef, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { Modal, useModalTitleId } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  busyLabel?: string
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** Destructive confirmation. Cancel holds initial focus; Escape always cancels. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busyLabel,
  busy = false,
  error,
  onConfirm,
  onCancel
}: ConfirmDialogProps): React.JSX.Element {
  const titleId = useModalTitleId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Modal
      open={open}
      onClose={onCancel}
      titleId={titleId}
      className="confirm-dialog"
      initialFocusRef={cancelRef}
    >
      <h2 className="modal-title" id={titleId}>
        {title}
      </h2>
      <div className="modal-copy">{children}</div>
      {error ? (
        <div className="field-error" role="alert">
          <CircleAlert size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="modal-actions">
        <button ref={cancelRef} type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy} autoFocus>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
          {busy ? (busyLabel ?? 'Working…') : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
