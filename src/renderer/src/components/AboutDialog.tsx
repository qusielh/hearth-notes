import { useEffect, useRef, useState } from 'react'
import { FolderOpen } from 'lucide-react'
import type { AppInfo } from '@shared/types'
import { Modal, useModalTitleId } from '../ui/Modal'
import { HearthMark } from './HearthMark'
import { errorMessage } from '../lib/errors'

interface AboutDialogProps {
  open: boolean
  onClose: () => void
}

/** Shows the product identity, version, and the exact folder that holds the notebook. */
export function AboutDialog({ open, onClose }: AboutDialogProps): React.JSX.Element {
  const titleId = useModalTitleId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    let cancelled = false
    setError(null)
    window.hearth
      .getAppInfo()
      .then((result) => {
        if (!cancelled) {
          setInfo(result)
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(errorMessage(reason, 'Hearth could not read its app details.'))
        }
      })
    return () => {
      cancelled = true
    }
  }, [open])

  return (
    <Modal open={open} onClose={onClose} titleId={titleId} className="about-dialog" initialFocusRef={closeRef}>
      <div className="about-head">
        <HearthMark size={58} />
        <div>
          <h2 className="modal-title" id={titleId}>
            Hearth
          </h2>
          <div className="about-version">
            {info ? `Version ${info.version}` : error ? 'Version unavailable' : 'Loading version…'}
          </div>
        </div>
      </div>
      <p className="modal-copy">
        A local-first notebook for Windows. Notes and images are stored in one folder on this PC;
        Hearth has no account, no telemetry, and makes no network calls for note content.
      </p>
      {info ? (
        <div className="about-path">
          <div className="field-label">Data folder</div>
          <code className="about-path-value selectable">{info.dataPath}</code>
        </div>
      ) : null}
      {error ? (
        <div className="field-error" role="alert">
          {error}
        </div>
      ) : null}
      <div className="modal-actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            void window.hearth.openDataFolder().catch((reason: unknown) => {
              setError(errorMessage(reason, 'Windows could not open the data folder.'))
            })
          }}
        >
          <FolderOpen size={15} aria-hidden="true" />
          Open data folder
        </button>
        <span className="spacer" />
        <button ref={closeRef} type="button" className="btn btn-primary" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
    </Modal>
  )
}
