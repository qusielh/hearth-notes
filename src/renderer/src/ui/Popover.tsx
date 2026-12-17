import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react'
import { createPortal } from 'react-dom'

export type PopoverCloseReason = 'escape' | 'outside' | 'action'

interface PopoverProps {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  onClose: (reason: PopoverCloseReason) => void
  children: ReactNode
  label?: string
  align?: 'start' | 'end'
  className?: string
}

/**
 * A fixed-position popover portalled to <body> so editor and toolbar overflow can
 * never clip it. Escape restores focus to the trigger; outside clicks do not steal
 * focus from wherever the user just clicked.
 */
export function Popover({
  open,
  anchorRef,
  onClose,
  children,
  label,
  align = 'start',
  className = ''
}: PopoverProps): React.JSX.Element | null {
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const place = useCallback(() => {
    const anchor = anchorRef.current
    const panel = panelRef.current
    if (!anchor || !panel) {
      return
    }
    const rect = anchor.getBoundingClientRect()
    const width = panel.offsetWidth
    const height = panel.offsetHeight
    const margin = 8
    let left = align === 'end' ? rect.right - width : rect.left
    left = Math.min(Math.max(left, margin), Math.max(margin, window.innerWidth - width - margin))
    let top = rect.bottom + 6
    if (top + height > window.innerHeight - margin) {
      const above = rect.top - height - 6
      top = above >= margin ? above : Math.max(margin, window.innerHeight - height - margin)
    }
    setPosition({ top: Math.round(top), left: Math.round(left) })
  }, [align, anchorRef])

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null)
      return
    }
    place()
  }, [open, place])

  useEffect(() => {
    if (!open) {
      return
    }
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as Node
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) {
        return
      }
      onCloseRef.current('outside')
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current('escape')
      anchorRef.current?.focus()
    }
    const handleReflow = (): void => place()
    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('resize', handleReflow)
    window.addEventListener('scroll', handleReflow, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('resize', handleReflow)
      window.removeEventListener('scroll', handleReflow, true)
    }
  }, [open, place, anchorRef])

  if (!open) {
    return null
  }

  return createPortal(
    <div
      ref={panelRef}
      className={`popover ${className}`.trim()}
      role="dialog"
      aria-label={label}
      style={{
        top: position?.top ?? -9999,
        left: position?.left ?? -9999,
        visibility: position ? 'visible' : 'hidden'
      }}
    >
      {children}
    </div>,
    document.body
  )
}
