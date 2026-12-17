import { useEffect, useId, useRef, useState } from 'react'
import { CircleAlert, ExternalLink, Link2, Trash2 } from 'lucide-react'
import { normalizeLinkUrl } from '@shared/url'
import { Modal, useModalTitleId } from '../ui/Modal'

interface LinkDialogProps {
  open: boolean
  mode: 'insert' | 'edit'
  initialUrl: string
  hasSelection: boolean
  onCancel: () => void
  onSubmit: (url: string, label: string) => void
  onRemove?: () => void
  onOpen?: (url: string) => void
}

/**
 * Link entry with inline validation. The label field only appears when inserting
 * at a bare cursor; selected text is linked as-is, and existing links are edited
 * by extending the link mark to the whole range.
 */
export function LinkDialog({
  open,
  mode,
  initialUrl,
  hasSelection,
  onCancel,
  onSubmit,
  onRemove,
  onOpen
}: LinkDialogProps): React.JSX.Element {
  const titleId = useModalTitleId()
  const errorId = useId()
  const urlRef = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState(initialUrl)
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    setUrl(initialUrl)
    setLabel('')
    setError(null)
    const frame = window.requestAnimationFrame(() => {
      urlRef.current?.focus()
      urlRef.current?.select()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, initialUrl])

  const validate = (): string | null => {
    const result = normalizeLinkUrl(url)
    if (!result.ok) {
      setError(result.error)
      return null
    }
    setError(null)
    return result.url
  }

  const showLabelField = mode === 'insert' && !hasSelection

  return (
    <Modal open={open} onClose={onCancel} titleId={titleId} className="link-dialog">
      <h2 className="modal-title" id={titleId}>
        {mode === 'edit' ? 'Edit link' : 'Add a link'}
      </h2>
      <p className="modal-copy">
        {mode === 'edit'
          ? 'Change where this link points. Hearth opens links in your default browser.'
          : hasSelection
            ? 'The selected text becomes the link. Hearth opens it in your default browser.'
            : 'Paste a web address. It will open in your default browser, outside Hearth.'}
      </p>
      <form
        className="link-form"
        onSubmit={(event) => {
          event.preventDefault()
          const normalized = validate()
          if (normalized) {
            onSubmit(normalized, label.trim())
          }
        }}
      >
        <div className="field">
          <label className="field-label" htmlFor="hearth-link-url">
            Web address
          </label>
          <input
            id="hearth-link-url"
            ref={urlRef}
            className="text-input"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value)
              if (error) {
                setError(null)
              }
            }}
            placeholder="https://example.com"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            spellCheck={false}
            autoComplete="off"
          />
          {error ? (
            <div className="field-error" id={errorId} role="alert">
              <CircleAlert size={15} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : (
            <div className="field-hint">http, https, and mailto links are allowed.</div>
          )}
        </div>

        {showLabelField ? (
          <div className="field">
            <label className="field-label" htmlFor="hearth-link-label">
              Link text <span className="optional">(optional)</span>
            </label>
            <input
              id="hearth-link-label"
              className="text-input"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Leave empty to show the address"
              autoComplete="off"
            />
          </div>
        ) : null}

        <div className="modal-actions">
          {mode === 'edit' && onRemove ? (
            <button type="button" className="btn btn-ghost link-remove" onClick={onRemove}>
              <Trash2 size={15} aria-hidden="true" />
              Remove link
            </button>
          ) : null}
          {mode === 'edit' && onOpen ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                const normalized = validate()
                if (normalized) {
                  onOpen(normalized)
                }
              }}
            >
              <ExternalLink size={15} aria-hidden="true" />
              Open
            </button>
          ) : null}
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <Link2 size={15} aria-hidden="true" />
            {mode === 'edit' ? 'Save link' : 'Add link'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
