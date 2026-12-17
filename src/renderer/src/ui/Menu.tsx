import { Fragment, useEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { Popover } from './Popover'

export interface MenuAction {
  id: string
  label: string
  icon?: ReactNode
  hint?: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Present for radio-style menus such as block style; omit for plain actions. */
  checked?: boolean
  separatorBefore?: boolean
}

interface MenuProps {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  actions: MenuAction[]
  label: string
  align?: 'start' | 'end'
  heading?: string
}

/** Accessible menu popover with arrow-key movement between items. */
export function Menu({
  open,
  anchorRef,
  onClose,
  actions,
  label,
  align = 'end',
  heading
}: MenuProps): React.JSX.Element {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    const frame = window.requestAnimationFrame(() => {
      const first = listRef.current?.querySelector<HTMLButtonElement>(
        '[role^="menuitem"]:not(:disabled)'
      )
      first?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const items = [
      ...(listRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role^="menuitem"]:not(:disabled)'
      ) ?? [])
    ]
    if (items.length === 0) {
      return
    }
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(index + 1) % items.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(index - 1 + items.length) % items.length]?.focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      items[0]?.focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1]?.focus()
    }
  }

  return (
    <Popover open={open} anchorRef={anchorRef} onClose={onClose} label={label} align={align}>
      <div ref={listRef} className="menu" role="menu" aria-label={label} onKeyDown={handleKeyDown}>
        {heading ? (
          <div className="menu-heading" aria-hidden="true">
            {heading}
          </div>
        ) : null}
        {actions.map((action) => (
          <Fragment key={action.id}>
            {action.separatorBefore ? <div className="menu-sep" role="separator" /> : null}
            <button
              type="button"
              role={action.checked !== undefined ? 'menuitemradio' : 'menuitem'}
              aria-checked={action.checked}
              className={`menu-item${action.danger ? ' danger' : ''}`}
              disabled={action.disabled}
              onClick={() => {
                onClose()
                action.onSelect()
              }}
            >
              {action.icon ? (
                <span className="menu-item-icon" aria-hidden="true">
                  {action.icon}
                </span>
              ) : null}
              <span className="menu-item-text">{action.label}</span>
              {action.hint ? <span className="menu-item-hint">{action.hint}</span> : null}
            </button>
          </Fragment>
        ))}
      </div>
    </Popover>
  )
}
