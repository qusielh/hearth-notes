import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent
} from 'react'
import {
  AppWindow,
  GripVertical,
  Info,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  TriangleAlert,
  X
} from 'lucide-react'
import { displayTitle, sortNotes } from '@shared/note-utils'
import type { Note, NoteSummary, Unsubscribe } from '@shared/types'
import { AboutDialog } from './AboutDialog'
import { HearthMark, MugScene } from './HearthMark'
import { NoteCard } from './NoteCard'
import { NoteWorkspace } from './NoteWorkspace'
import { errorMessage } from '../lib/errors'
import { useNow } from '../hooks/useNow'
import { useWindowDropGuard } from '../hooks/useWindowDropGuard'
import { useToast } from '../ui/Toast'

const NOTE_DRAG_TYPE = 'application/x-hearth-note'

type Phase = 'loading' | 'error' | 'ready'
type ShelfFilter = 'all' | 'pinned'

function pointerOutside(event: DragEvent): boolean {
  return (
    event.clientX <= 0 ||
    event.clientY <= 0 ||
    event.clientX >= window.innerWidth ||
    event.clientY >= window.innerHeight
  )
}

/**
 * The library window: a shelf of note cards beside one editor workspace.
 *
 * Invariants:
 * - Switching notes flushes the current draft first; a failed save blocks the
 *   switch so keystrokes are never dropped on unmount.
 * - A floating note shows a placeholder here instead of a second editor.
 * - Dragging a card out of the window asks main to float it (main checks the real
 *   cursor position); dropping back inside does nothing.
 */
export function LibraryWindow(): React.JSX.Element {
  const { toast } = useToast()
  const now = useNow()
  useWindowDropGuard()

  const [phase, setPhase] = useState<Phase>('loading')
  const [bootError, setBootError] = useState<string | null>(null)
  const [bootAttempt, setBootAttempt] = useState(0)
  const [notes, setNotes] = useState<NoteSummary[]>([])
  const [floatingIds, setFloatingIds] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loadedNote, setLoadedNote] = useState<Note | null>(null)
  const [noteLoading, setNoteLoading] = useState(false)
  const [noteError, setNoteError] = useState<string | null>(null)
  const [noteReloadKey, setNoteReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ShelfFilter>('all')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOutside, setDragOutside] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [focusTitleId, setFocusTitleId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const notesRef = useRef<NoteSummary[]>([])
  const floatingRef = useRef<string[]>([])
  const selectedRef = useRef<string | null>(null)
  const saveRef = useRef<(() => Promise<boolean>) | null>(null)
  const discardRef = useRef<(() => void) | null>(null)
  const dragNoteIdRef = useRef<string | null>(null)
  const returnedNotesRef = useRef<Map<string, Note>>(new Map())
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const creatingRef = useRef(false)

  const selectNote = useCallback((id: string | null, persist = true): void => {
    selectedRef.current = id
    setSelectedId(id)
    setNoteError(null)
    if (persist) {
      void window.hearth.setSelectedNote(id).catch(() => undefined)
    }
  }, [])

  const applyFloating = useCallback((ids: string[]): void => {
    floatingRef.current = ids
    setFloatingIds(ids)
    // A handed-over note that is still listed as floating did not actually
    // return (its window refused to close after a failed save). Drop the copy
    // so the next successful return loads the freshest saved note instead.
    for (const id of ids) {
      if (returnedNotesRef.current.delete(id)) {
        setLoadedNote((current) => (current?.id === id ? null : current))
      }
    }
  }, [])

  const applyNotes = useCallback(
    (incoming: NoteSummary[]): void => {
      const sorted = sortNotes(incoming)
      const previous = notesRef.current
      notesRef.current = sorted
      setNotes(sorted)
      // Drop cached merge-back copies of notes that no longer exist.
      if (returnedNotesRef.current.size > 0) {
        const liveIds = new Set(sorted.map((note) => note.id))
        for (const id of [...returnedNotesRef.current.keys()]) {
          if (!liveIds.has(id)) {
            returnedNotesRef.current.delete(id)
          }
        }
      }
      const current = selectedRef.current
      if (current && !sorted.some((note) => note.id === current)) {
        // The selected note was deleted: pick whichever neighbour slid into its
        // place so the workspace never lands on an empty pane while notes remain.
        const oldIndex = previous.findIndex((note) => note.id === current)
        const fallback = sorted[Math.min(Math.max(oldIndex, 0), sorted.length - 1)] ?? null
        selectNote(fallback ? fallback.id : null)
      } else if (current === null && sorted.length > 0 && previous.length === 0) {
        selectNote(sorted[0].id)
      }
    },
    [selectNote]
  )

  const requestSelect = useCallback(
    async (id: string, persist = true): Promise<void> => {
      if (!notesRef.current.some((note) => note.id === id)) {
        return
      }
      const current = selectedRef.current
      if (current === id) {
        setNoteReloadKey((key) => key + 1)
        return
      }
      if (current && saveRef.current) {
        const ok = await saveRef.current()
        if (!ok) {
          toast({
            tone: 'error',
            title: 'This note still has unsaved changes',
            description: 'Retry the save before switching notes, so nothing is lost.'
          })
          return
        }
      }
      selectNote(id, persist)
    },
    [selectNote, toast]
  )
  const requestSelectRef = useRef(requestSelect)
  requestSelectRef.current = requestSelect

  // Bootstrap and subscriptions. Subscriptions attach only once the first
  // snapshot is in hand, so an early broadcast can never be overwritten by it.
  useEffect(() => {
    let cancelled = false
    const unsubs: Unsubscribe[] = []
    setPhase('loading')
    setBootError(null)

    window.hearth
      .bootstrap()
      .then((data) => {
        if (cancelled) {
          return
        }
        const sorted = sortNotes(data.notes)
        notesRef.current = sorted
        setNotes(sorted)
        floatingRef.current = data.floatingNoteIds
        setFloatingIds(data.floatingNoteIds)
        setNotice(data.notice ?? null)
        const preferred = data.settings.lastSelectedNoteId
        const initial =
          preferred && sorted.some((note) => note.id === preferred)
            ? preferred
            : (sorted[0]?.id ?? null)
        selectedRef.current = initial
        setSelectedId(initial)

        unsubs.push(window.hearth.onNotesChanged(applyNotes))
        unsubs.push(window.hearth.onFloatingChanged(applyFloating))
        unsubs.push(
          window.hearth.onLibrarySelectNote((id) => {
            setQuery('')
            setFilter('all')
            void requestSelectRef.current(id, false)
          })
        )
        // Main hands over the freshly saved note just before a floating window
        // closes. Cache it so the load effect can skip an IPC round trip, and
        // when it is the note on screen paint it immediately so the commit that
        // clears the floating flag shows the workspace, not a placeholder frame.
        unsubs.push(
          window.hearth.onNoteReturned((returned) => {
            returnedNotesRef.current.set(returned.id, returned)
            if (returned.id === selectedRef.current) {
              setLoadedNote(returned)
              setNoteLoading(false)
              setNoteError(null)
            }
          })
        )
        setPhase('ready')
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return
        }
        setBootError(errorMessage(error, 'Hearth could not open your notebook.'))
        setPhase('error')
      })

    return () => {
      cancelled = true
      for (const unsubscribe of unsubs) {
        unsubscribe()
      }
    }
  }, [bootAttempt, applyNotes, applyFloating])

  // Load the selected note's full content. While the note floats elsewhere, the
  // library keeps no editor for it and this effect stays parked.
  const selectedIsFloating = selectedId !== null && floatingIds.includes(selectedId)

  useEffect(() => {
    if (phase !== 'ready') {
      return
    }
    if (!selectedId || selectedIsFloating) {
      // Drop the editor so returning a floating note always re-reads what that
      // window saved instead of showing the pre-float document.
      setLoadedNote(null)
      setNoteLoading(false)
      setNoteError(null)
      return
    }
    const cached = returnedNotesRef.current.get(selectedId)
    if (cached) {
      returnedNotesRef.current.delete(selectedId)
      setLoadedNote(cached)
      setNoteLoading(false)
      setNoteError(null)
      return
    }
    let cancelled = false
    setNoteLoading(true)
    setNoteError(null)
    window.hearth
      .getNote(selectedId)
      .then((note) => {
        if (cancelled) {
          return
        }
        const fresher = returnedNotesRef.current.get(selectedId)
        if (fresher) {
          returnedNotesRef.current.delete(selectedId)
          setLoadedNote(fresher)
        } else {
          setLoadedNote(note)
        }
        setNoteLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return
        }
        setNoteLoading(false)
        setNoteError(errorMessage(error, 'This note could not be opened.'))
      })
    return () => {
      cancelled = true
    }
  }, [phase, selectedId, selectedIsFloating, noteReloadKey])

  // Keep the selected card visible in the shelf.
  useEffect(() => {
    if (phase !== 'ready' || !selectedId) {
      return
    }
    const card = listRef.current?.querySelector<HTMLElement>(`[data-note-id="${selectedId}"]`)
    card?.scrollIntoView({ block: 'nearest' })
  }, [phase, selectedId, filter, query, notes])

  const chooseNote = useCallback(
    (id: string): void => {
      void requestSelect(id)
    },
    [requestSelect]
  )

  const createNote = useCallback(async (): Promise<void> => {
    if (creatingRef.current) {
      return
    }
    creatingRef.current = true
    try {
      if (selectedRef.current && saveRef.current) {
        const ok = await saveRef.current()
        if (!ok) {
          toast({
            tone: 'error',
            title: 'This note still has unsaved changes',
            description: 'Retry the save before starting a new note, so nothing is lost.'
          })
          return
        }
      }
      setQuery('')
      setFilter('all')
      const summary = await window.hearth.createNote()
      // The broadcast may not have arrived yet; merging keeps the card instant.
      const merged = sortNotes([...notesRef.current.filter((note) => note.id !== summary.id), summary])
      notesRef.current = merged
      setNotes(merged)
      setFocusTitleId(summary.id)
      selectNote(summary.id)
    } catch (error) {
      toast({
        tone: 'error',
        title: 'A new note could not be created',
        description: errorMessage(error, 'Check that the data folder is writable, then try again.')
      })
    } finally {
      creatingRef.current = false
    }
  }, [selectNote, toast])

  const createNoteRef = useRef(createNote)
  createNoteRef.current = createNote

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'n') {
        event.preventDefault()
        void createNoteRef.current()
      } else if (key === 'f') {
        event.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const openDataFolder = useCallback((): void => {
    void window.hearth.openDataFolder().catch((error: unknown) => {
      toast({
        tone: 'error',
        title: 'Could not open the data folder',
        description: errorMessage(error, 'Open the folder from its path in About instead.')
      })
    })
  }, [toast])

  const focusFloating = useCallback(
    async (id: string): Promise<void> => {
      try {
        await window.hearth.focusNoteWindow(id)
      } catch (error) {
        toast({
          tone: 'error',
          title: 'That floating window could not be focused',
          description: errorMessage(error, 'Open it again from the tray or the note card.')
        })
      }
    },
    [toast]
  )

  // Hover, focus, or the start of a drag prewarms a hidden note window so the
  // window shell is already loaded when the user actually floats the note.
  const prewarmNote = useCallback((id: string): void => {
    if (floatingRef.current.includes(id)) {
      return
    }
    void window.hearth.prewarmNoteWindow(id).catch(() => undefined)
  }, [])

  const cancelPrewarm = useCallback((id: string): void => {
    void window.hearth.cancelPrewarmedWindow(id).catch(() => undefined)
  }, [])

  const floatNote = useCallback(
    async (id: string): Promise<void> => {
      if (floatingRef.current.includes(id)) {
        await focusFloating(id)
        return
      }
      try {
        if (id === selectedRef.current && saveRef.current) {
          const ok = await saveRef.current()
          if (!ok) {
            cancelPrewarm(id)
            toast({
              tone: 'error',
              title: 'This note still has unsaved changes',
              description: 'Retry the save before floating it, so its window opens with your latest words.'
            })
            return
          }
        }
        await window.hearth.openNoteWindow(id)
      } catch (error) {
        cancelPrewarm(id)
        toast({
          tone: 'error',
          title: 'This note could not be floated',
          description: errorMessage(error, 'Try again in a moment.')
        })
      }
    },
    [cancelPrewarm, focusFloating, toast]
  )

  const bringBack = useCallback(
    async (id: string): Promise<void> => {
      try {
        await window.hearth.returnToLibrary(id)
      } catch (error) {
        toast({
          tone: 'error',
          title: 'This note is still floating',
          description: errorMessage(error, 'Save or retry in the floating window, then bring it back again.')
        })
      }
    },
    [toast]
  )

  const handleAutoFocusDone = useCallback((): void => {
    setFocusTitleId(null)
  }, [])

  const openAbout = useCallback((): void => {
    setAboutOpen(true)
  }, [])

  // --- Shelf drag-out -------------------------------------------------------

  const handleCardDragStart = useCallback(
    (event: DragEvent<HTMLDivElement>, id: string): void => {
      event.dataTransfer.effectAllowed = 'move'
      // Only the private type is set: dropping on another app should do nothing
      // rather than paste a note id as text.
      event.dataTransfer.setData(NOTE_DRAG_TYPE, id)
      dragNoteIdRef.current = id
      setDraggingId(id)
      setDragOutside(false)
      prewarmNote(id)
    },
    [prewarmNote]
  )

  const handleCardDragEnd = useCallback(
    async (_event: DragEvent<HTMLDivElement>, id: string): Promise<void> => {
      if (dragNoteIdRef.current !== id) {
        return
      }
      dragNoteIdRef.current = null
      setDraggingId(null)
      setDragOutside(false)
      const wasFloating = floatingRef.current.includes(id)
      try {
        if (!wasFloating && id === selectedRef.current && saveRef.current) {
          const ok = await saveRef.current()
          if (!ok) {
            cancelPrewarm(id)
            toast({
              tone: 'error',
              title: 'This note still has unsaved changes',
              description: 'It was not floated, so your latest words stay here. Retry the save first.'
            })
            return
          }
        }
        const detached = await window.hearth.detachFromDrag(id)
        if (!detached) {
          // Dropped back inside Hearth or the save was refused: drop the
          // prewarmed shell right away instead of waiting for its expiry.
          cancelPrewarm(id)
        }
        if (detached) {
          toast({
            tone: 'info',
            title: wasFloating ? 'Focused its floating window' : 'Note floated',
            description: wasFloating
              ? 'That note was already open in its own window.'
              : 'It now lives in its own window. Bring it back from the note pane whenever you like.'
          })
        }
      } catch (error) {
        cancelPrewarm(id)
        toast({
          tone: 'error',
          title: 'This note could not be floated',
          description: errorMessage(error, 'The note is still in your library.')
        })
      }
    },
    [cancelPrewarm, toast]
  )

  const handleRootDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!dragNoteIdRef.current) {
      return
    }
    if (event.dataTransfer.types.includes(NOTE_DRAG_TYPE)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      setDragOutside(pointerOutside(event))
    }
  }

  const handleRootDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    if (!dragNoteIdRef.current) {
      return
    }
    const next = event.relatedTarget as Node | null
    if (!next || !rootRef.current?.contains(next)) {
      setDragOutside(true)
    }
  }

  const handleRootDrop = (event: DragEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented) {
      return
    }
    if (event.dataTransfer.types.includes(NOTE_DRAG_TYPE)) {
      // Dropped back inside Hearth: stay put, the drag is cancelled.
      event.preventDefault()
      setDragOutside(false)
      return
    }
    if (event.dataTransfer.files.length > 0) {
      event.preventDefault()
      toast({
        tone: 'info',
        title: 'Drop images onto the editor',
        description: 'Images can only be added inside the writing area of a note.'
      })
    }
  }

  // Stable callback identities keep memoized shelf cards from re-rendering
  // when unrelated library state changes.
  const floatNoteRef = useRef(floatNote)
  floatNoteRef.current = floatNote
  const handleCardFloat = useCallback((id: string): void => {
    void floatNoteRef.current(id)
  }, [])
  const dragEndRef = useRef(handleCardDragEnd)
  dragEndRef.current = handleCardDragEnd
  const handleCardDragEndEvent = useCallback((event: DragEvent<HTMLDivElement>, id: string): void => {
    void dragEndRef.current(event, id)
  }, [])

  // --- Derived shelf data -----------------------------------------------------

  const pinnedCount = useMemo(() => notes.filter((note) => note.pinned).length, [notes])
  // Filtering runs against the deferred query so keystrokes in the search box
  // stay immediate even on a large shelf.
  const deferredQuery = useDeferredValue(query)
  const trimmedQuery = deferredQuery.trim().toLowerCase()
  const filtered = useMemo(() => {
    return notes.filter((note) => {
      if (filter === 'pinned' && !note.pinned) {
        return false
      }
      if (!trimmedQuery) {
        return true
      }
      return (
        displayTitle(note.title).toLowerCase().includes(trimmedQuery) ||
        note.plainText.toLowerCase().includes(trimmedQuery)
      )
    })
  }, [notes, filter, trimmedQuery])

  const selectedSummary = selectedId
    ? (notes.find((note) => note.id === selectedId) ?? null)
    : null
  const selectedTitle = displayTitle(selectedSummary?.title ?? '')
  const hasActiveSearch = trimmedQuery.length > 0 || filter !== 'all'

  // --- Boot screens -------------------------------------------------------------

  if (phase === 'loading') {
    return (
      <div className="app-root library-root">
        <div className="boot-screen" role="status">
          <HearthMark size={54} />
          <h1>Loading Hearth</h1>
          <p>Reading your notes and images from this PC.</p>
        </div>
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="app-root library-root">
        <div className="boot-screen" role="alert">
          <HearthMark size={54} />
          <h1>Hearth could not open your notebook</h1>
          <p>{bootError}</p>
          <div className="boot-actions">
            <button type="button" className="btn btn-primary" onClick={() => setBootAttempt((n) => n + 1)}>
              <RotateCcw size={15} aria-hidden="true" />
              Try again
            </button>
            <button type="button" className="btn" onClick={openDataFolder}>
              Open data folder
            </button>
          </div>
        </div>
      </div>
    )
  }

  // --- Ready ---------------------------------------------------------------------

  return (
    <div
      className="app-root library-root"
      ref={rootRef}
      onDragOver={handleRootDragOver}
      onDragLeave={handleRootDragLeave}
      onDrop={handleRootDrop}
      data-dragging={draggingId ? 'true' : undefined}
    >
      <header className="lib-topbar drag">
        <div className="brand">
          <HearthMark size={30} />
          <div className="brand-text">
            <span className="brand-name">Hearth</span>
          </div>
        </div>

        <label className="search-box no-drag">
          <Search size={15} className="search-icon" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className="search-input"
            placeholder="Search notes and text"
            aria-label="Search notes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.preventDefault()
                event.stopPropagation()
                setQuery('')
              }
            }}
            spellCheck={false}
            autoComplete="off"
          />
          {query ? (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => {
                setQuery('')
                searchRef.current?.focus()
              }}
            >
              <X size={14} />
            </button>
          ) : (
            <kbd className="kbd search-kbd">Ctrl F</kbd>
          )}
        </label>

        <button
          type="button"
          className="btn btn-primary new-note-btn no-drag"
          onClick={() => void createNote()}
        >
          <Plus size={16} aria-hidden="true" />
          <span>New note</span>
          <kbd className="kbd kbd-on-accent">Ctrl N</kbd>
        </button>
      </header>

      {notice ? (
        <div className="recovery-banner" role="status">
          <TriangleAlert size={16} aria-hidden="true" />
          <p>{notice}</p>
          <button type="button" className="link-btn" onClick={openDataFolder}>
            Open data folder
          </button>
          <button
            type="button"
            className="icon-btn banner-close"
            aria-label="Dismiss recovery notice"
            onClick={() => setNotice(null)}
          >
            <X size={15} />
          </button>
        </div>
      ) : null}

      <div className="lib-body">
        <aside className="lib-sidebar" aria-label="Note shelf">
          <div className="shelf-controls">
            <div className="filter-chips" role="group" aria-label="Filter notes">
              <button
                type="button"
                className={`filter-chip${filter === 'all' ? ' is-active' : ''}`}
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All
                <span className="chip-count">{notes.length}</span>
              </button>
              <button
                type="button"
                className={`filter-chip${filter === 'pinned' ? ' is-active' : ''}`}
                aria-pressed={filter === 'pinned'}
                onClick={() => setFilter('pinned')}
              >
                Pinned
                <span className="chip-count">{pinnedCount}</span>
              </button>
            </div>
          </div>

          <div className="shelf-scroll" ref={listRef}>
            {filtered.length > 0 ? (
              <div className="shelf-list" role="list" aria-label="Notes">
                {filtered.map((note) => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    selected={note.id === selectedId}
                    floating={floatingIds.includes(note.id)}
                    dragging={draggingId === note.id}
                    now={now}
                    onSelect={chooseNote}
                    onFloat={handleCardFloat}
                    onDragStart={handleCardDragStart}
                    onDragEnd={handleCardDragEndEvent}
                    onFloatIntent={prewarmNote}
                  />
                ))}
              </div>
            ) : notes.length === 0 ? (
              <div className="shelf-empty">
                <p className="shelf-empty-title">No notes yet</p>
                <p>Create a note to get started.</p>
              </div>
            ) : (
              <div className="shelf-empty">
                <p className="shelf-empty-title">
                  {trimmedQuery ? 'Nothing matches' : 'Nothing pinned yet'}
                </p>
                <p>
                  {trimmedQuery
                    ? `No notes contain “${deferredQuery.trim()}”.`
                    : 'Pin a note from its workspace to keep it at the top of the shelf.'}
                </p>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setQuery('')
                    setFilter('all')
                  }}
                >
                  Show all notes
                </button>
              </div>
            )}
          </div>

          <footer className="shelf-foot">
            <span className="shelf-hint">
              <GripVertical size={13} aria-hidden="true" />
              Drag a card out to float it
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="About Hearth"
              title="About Hearth"
              onClick={() => setAboutOpen(true)}
            >
              <Info size={16} />
            </button>
          </footer>
        </aside>

        <main className="lib-main">
          {notes.length === 0 ? (
            <div className="empty-nook">
              <MugScene className="empty-mug" />
              <h2>No notes yet</h2>
              <p>
                Write lists, plans, and notes in the editor. Add images, links, colours, outlines,
                and highlights, then float a note into its own window when you want it beside other
                work.
              </p>
              <div className="empty-actions">
                <button type="button" className="btn btn-primary" onClick={() => void createNote()}>
                  <Plus size={16} aria-hidden="true" />
                  Write your first note
                </button>
                <button type="button" className="btn btn-ghost" onClick={openAbout}>
                  <Info size={15} aria-hidden="true" />
                  About Hearth
                </button>
              </div>
            </div>
          ) : !selectedId ? (
            <div className="placeholder-card">
              <span className="placeholder-icon" aria-hidden="true">
                <MugScene className="placeholder-mug" />
              </span>
              <h2>Pick a note from the shelf</h2>
              <p>Choose a card on the left to read and edit it here, or start a new note.</p>
              <div className="placeholder-actions">
                <button type="button" className="btn btn-primary" onClick={() => void createNote()}>
                  <Plus size={16} aria-hidden="true" />
                  New note
                </button>
              </div>
            </div>
          ) : selectedIsFloating ? (
            <div className="placeholder-card floating-placeholder" data-tone={selectedSummary?.color ?? 'mist'}>
              <span className="placeholder-icon" aria-hidden="true">
                <AppWindow size={24} />
              </span>
              <h2>“{selectedTitle}” is floating</h2>
              <p>
                This note is open in its own window, so the library is not editing it. Bring it
                back whenever you would like to work on it here again.
              </p>
              <div className="placeholder-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void focusFloating(selectedId)}
                >
                  <AppWindow size={15} aria-hidden="true" />
                  Focus note window
                </button>
                <button type="button" className="btn" onClick={() => void bringBack(selectedId)}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Bring back to library
                </button>
              </div>
            </div>
          ) : noteError ? (
            <div className="placeholder-card" role="alert">
              <span className="placeholder-icon error" aria-hidden="true">
                <TriangleAlert size={24} />
              </span>
              <h2>This note could not be opened</h2>
              <p>{noteError}</p>
              <div className="placeholder-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setNoteReloadKey((key) => key + 1)}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Try again
                </button>
              </div>
            </div>
          ) : loadedNote && loadedNote.id === selectedId ? (
            <NoteWorkspace
              key={loadedNote.id}
              note={loadedNote}
              saveRef={saveRef}
              discardRef={discardRef}
              autoFocusTitle={focusTitleId === loadedNote.id}
              onAutoFocusDone={handleAutoFocusDone}
              onAbout={openAbout}
              onFloatIntent={prewarmNote}
            />
          ) : (
            <div className="placeholder-card" role="status">
              <LoaderCircle size={24} className="spin" aria-hidden="true" />
              <p>{noteLoading ? 'Opening note…' : 'Preparing note…'}</p>
            </div>
          )}
        </main>
      </div>

      {draggingId ? (
        <div className={`drag-hint${dragOutside ? ' is-outside' : ''}`} role="status">
          <AppWindow size={15} aria-hidden="true" />
          <span>{dragOutside ? 'Release to float this note' : 'Drop outside Hearth to float this note'}</span>
        </div>
      ) : null}

      {hasActiveSearch && notes.length > 0 && filtered.length === 0 ? (
        <span className="sr-only" role="status">
          No notes match the current search.
        </span>
      ) : null}

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  )
}
