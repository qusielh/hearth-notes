import { useCallback, useEffect, useRef, useState } from 'react'
import { clampTitle } from '@shared/note-utils'
import type { Note, NoteColor, NoteOutline, NoteSummary, NoteUpdate } from '@shared/types'

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error'

export interface NoteDraft {
  title: string
  color: NoteColor
  outline: NoteOutline
  pinned: boolean
  alwaysOnTop: boolean
  status: SaveStatus
  updatedAt: string
  setTitle: (next: string) => void
  queueContent: (html: string, plainText: string) => void
  setTone: (color: NoteColor) => void
  setOutline: (outline: NoteOutline) => void
  setPinned: (pinned: boolean) => void
  setAlwaysOnTop: (value: boolean) => void
  saveNow: () => Promise<boolean>
  retry: () => Promise<boolean>
  discard: () => void
  hasPendingChanges: () => boolean
}

export interface UseNoteDraftOptions {
  onSaved?: (summary: NoteSummary) => void
  onError?: (error: unknown) => void
  /** Typing settles for this long before a write; appearance changes save immediately. */
  debounceMs?: number
  /**
   * Runs before any drain or pending check. Lets the caller hand over deferred
   * work (such as editor serialization) that has not reached the patch queue.
   */
  beforeFlush?: () => void
  /** True while the caller holds edits that have not been queued as a patch yet. */
  hasDeferredChanges?: () => boolean
  /** Runs at the start of discard(), so deferred work can be dropped with the queue. */
  onDiscard?: () => void
}

/**
 * Serialises every edit of one note through a single update queue.
 *
 * Invariants:
 * - Only one notes:update call is in flight; later edits merge into the next patch.
 * - "Saved" is shown only after main confirms the JSON write.
 * - A failed patch is restored, so Retry or the next edit resends it.
 * - saveNow() resolves only when the queue is caught up, which makes it safe to use
 *   in the window close/flush handshake.
 */
export function useNoteDraft(note: Note, options: UseNoteDraftOptions = {}): NoteDraft {
  const debounceMs = options.debounceMs ?? 450
  const noteIdRef = useRef(note.id)
  const pendingRef = useRef<NoteUpdate>({})
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef<Promise<boolean> | null>(null)
  const statusRef = useRef<SaveStatus>('saved')
  const mountedRef = useRef(true)
  const onSavedRef = useRef(options.onSaved)
  const onErrorRef = useRef(options.onError)
  onSavedRef.current = options.onSaved
  onErrorRef.current = options.onError
  const beforeFlushRef = useRef(options.beforeFlush)
  const hasDeferredRef = useRef(options.hasDeferredChanges)
  const onDiscardRef = useRef(options.onDiscard)
  beforeFlushRef.current = options.beforeFlush
  hasDeferredRef.current = options.hasDeferredChanges
  onDiscardRef.current = options.onDiscard

  const [title, setTitleState] = useState(note.title)
  const [color, setColorState] = useState<NoteColor>(note.color)
  const [outline, setOutlineState] = useState<NoteOutline>(note.outline)
  const [pinned, setPinnedState] = useState(note.pinned)
  const [alwaysOnTop, setAlwaysOnTopState] = useState(note.alwaysOnTop)
  const [status, setStatusState] = useState<SaveStatus>('saved')
  const [updatedAt, setUpdatedAt] = useState(note.updatedAt)

  const updateStatus = useCallback((next: SaveStatus) => {
    statusRef.current = next
    setStatusState(next)
  }, [])

  const hasPendingChanges = useCallback((): boolean => {
    return (
      Boolean(hasDeferredRef.current?.()) ||
      Object.keys(pendingRef.current).length > 0 ||
      inFlightRef.current !== null ||
      statusRef.current === 'error'
    )
  }, [])
  const hasPendingRef = useRef(hasPendingChanges)
  hasPendingRef.current = hasPendingChanges

  async function drain(): Promise<boolean> {
    if (inFlightRef.current) {
      const ok = await inFlightRef.current
      if (!ok) {
        return false
      }
      if (Object.keys(pendingRef.current).length === 0) {
        return true
      }
      return drain()
    }
    if (Object.keys(pendingRef.current).length === 0) {
      return true
    }

    const patch = pendingRef.current
    pendingRef.current = {}
    updateStatus('saving')

    const request = window.hearth
      .updateNote(noteIdRef.current, patch)
      .then((summary) => {
        inFlightRef.current = null
        if (mountedRef.current) {
          setUpdatedAt(summary.updatedAt)
          onSavedRef.current?.(summary)
        }
        if (Object.keys(pendingRef.current).length === 0) {
          updateStatus('saved')
        }
        return true
      })
      .catch((error: unknown) => {
        inFlightRef.current = null
        // Newer edits win over the failed patch, but nothing is dropped.
        pendingRef.current = { ...patch, ...pendingRef.current }
        updateStatus('error')
        if (mountedRef.current) {
          onErrorRef.current?.(error)
        }
        return false
      })

    inFlightRef.current = request
    const ok = await request
    if (!ok) {
      return false
    }
    if (Object.keys(pendingRef.current).length > 0) {
      // Drain edits that landed during the write before callers see success.
      return drain()
    }
    return true
  }

  function schedule(patch: NoteUpdate, immediate: boolean): void {
    pendingRef.current = { ...pendingRef.current, ...patch }
    updateStatus('dirty')
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (immediate) {
      void drain()
    } else {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void drain()
      }, debounceMs)
    }
  }

  const saveNow = useCallback(async (): Promise<boolean> => {
    beforeFlushRef.current?.()
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    return drain()
    // drain closes over refs only; the identity churn is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const retry = useCallback(async (): Promise<boolean> => {
    return saveNow()
  }, [saveNow])

  const discard = useCallback(() => {
    onDiscardRef.current?.()
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    pendingRef.current = {}
    if (!inFlightRef.current) {
      updateStatus('saved')
    }
  }, [updateStatus])

  const setTitle = useCallback(
    (next: string) => {
      const clamped = clampTitle(next)
      setTitleState(clamped)
      schedule({ title: clamped }, false)
    },
    // schedule reads refs and stable setters only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debounceMs]
  )

  const queueContent = useCallback(
    (html: string, plainText: string) => {
      schedule({ content: html, plainText }, false)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debounceMs]
  )

  // Plain setters (not state-updater side effects) so React StrictMode cannot
  // double-queue an appearance write while replaying an updater.
  const setTone = (next: NoteColor): void => {
    if (next === color) {
      return
    }
    setColorState(next)
    schedule({ color: next }, true)
  }

  const setOutline = (next: NoteOutline): void => {
    if (next === outline) {
      return
    }
    setOutlineState(next)
    schedule({ outline: next }, true)
  }

  const setPinned = (next: boolean): void => {
    if (next === pinned) {
      return
    }
    setPinnedState(next)
    schedule({ pinned: next }, true)
  }

  const setAlwaysOnTop = (next: boolean): void => {
    if (next === alwaysOnTop) {
      return
    }
    setAlwaysOnTopState(next)
    schedule({ alwaysOnTop: next }, true)
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Hiding or leaving the app should not wait for the typing debounce.
  useEffect(() => {
    const flush = (): void => {
      beforeFlushRef.current?.()
      if (hasPendingRef.current()) {
        void drain()
      }
    }
    const handleVisibility = (): void => {
      if (document.visibilityState === 'hidden') {
        flush()
      }
    }
    window.addEventListener('blur', flush)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('blur', flush)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
    // drain only reads refs; this effect is intentionally mount-scoped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A close or quit handshake can block on beforeunload when the last write failed,
  // so a note window never disappears silently with unsaved changes.
  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (hasPendingRef.current()) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [])

  // Leaving the note (switch, float, close) must not strand the last keystrokes.
  useEffect(() => {
    return () => {
      beforeFlushRef.current?.()
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (Object.keys(pendingRef.current).length > 0 || inFlightRef.current) {
        void drain()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    title,
    color,
    outline,
    pinned,
    alwaysOnTop,
    status,
    updatedAt,
    setTitle,
    queueContent,
    setTone,
    setOutline,
    setPinned,
    setAlwaysOnTop,
    saveNow,
    retry,
    discard,
    hasPendingChanges
  }
}
