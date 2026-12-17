import { Check, CircleAlert, LoaderCircle, PenLine } from 'lucide-react'
import type { SaveStatus } from '../hooks/useNoteDraft'

interface SaveStatusProps {
  status: SaveStatus
  onRetry: () => void
  className?: string
}

const LABELS: Record<SaveStatus, string> = {
  saved: 'Saved',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  error: "Couldn't save"
}

/** Live save state; the word "Saved" only appears after main confirms the disk write. */
export function SaveStatusText({ status, onRetry, className = '' }: SaveStatusProps): React.JSX.Element {
  return (
    <span className={`save-status save-status-${status} ${className}`.trim()} role="status" aria-live="polite">
      {status === 'saved' ? <Check size={13} aria-hidden="true" /> : null}
      {status === 'saving' ? <LoaderCircle size={13} className="spin" aria-hidden="true" /> : null}
      {status === 'dirty' ? <PenLine size={13} aria-hidden="true" /> : null}
      {status === 'error' ? <CircleAlert size={13} aria-hidden="true" /> : null}
      <span>{LABELS[status]}</span>
      {status === 'error' ? (
        <button type="button" className="save-retry" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </span>
  )
}
