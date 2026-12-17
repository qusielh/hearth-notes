import { useEffect } from 'react'

const NOTE_DRAG_TYPE = 'application/x-hearth-note'

/**
 * Last line of defence for drops that no editor handles: stops Chromium from
 * navigating a window to a dropped file or link. Editor drop handlers run in the
 * capture phase and stop propagation, so drops on the writing area never reach
 * these bubble-phase listeners.
 */
export function useWindowDropGuard(): void {
  useEffect(() => {
    const relevant = (event: DragEvent): boolean => {
      const types = event.dataTransfer?.types
      if (!types) {
        return false
      }
      return types.includes('Files') || types.includes(NOTE_DRAG_TYPE)
    }
    const handleOver = (event: DragEvent): void => {
      if (!event.defaultPrevented && relevant(event)) {
        event.preventDefault()
      }
    }
    const handleDrop = (event: DragEvent): void => {
      if (!event.defaultPrevented && relevant(event)) {
        event.preventDefault()
      }
    }
    window.addEventListener('dragover', handleOver)
    window.addEventListener('drop', handleDrop)
    return () => {
      window.removeEventListener('dragover', handleOver)
      window.removeEventListener('drop', handleDrop)
    }
  }, [])
}
