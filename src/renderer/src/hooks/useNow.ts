import { useEffect, useState } from 'react'

/** Ticking timestamp for relative "edited" labels; one shared timer per window. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let timer: number | null = null
    const start = (): void => {
      if (timer !== null) {
        return
      }
      timer = window.setInterval(() => setNow(Date.now()), intervalMs)
    }
    const stop = (): void => {
      if (timer !== null) {
        window.clearInterval(timer)
        timer = null
      }
    }
    // Hidden windows (tray-resident library, prewarm shells) pause the clock
    // and refresh once when they become visible again.
    const handleVisibility = (): void => {
      if (document.hidden) {
        stop()
      } else {
        setNow(Date.now())
        start()
      }
    }
    if (!document.hidden) {
      start()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [intervalMs])
  return now
}
