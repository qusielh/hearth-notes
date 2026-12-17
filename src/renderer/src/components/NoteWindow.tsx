import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EditorContent } from '@tiptap/react'
import {
  AppWindow,
  BookOpen,
  CircleAlert,
  LoaderCircle,
  MoreHorizontal,
  Pin,
  RotateCcw,
  Trash2
} from 'lucide-react'
import { displayTitle } from '@shared/note-utils'
import type { Note } from '@shared/types'
import { OUTLINE_META, TONE_META } from '@shared/tones'
import { HearthMark } from './HearthMark'
import { useNoteSurface } from '../hooks/useNoteSurface'
import { useNow } from '../hooks/useNow'
import { useWindowDropGuard } from '../hooks/useWindowDropGuard'
import { errorMessage } from '../lib/errors'
import { relativeTime } from '../lib/time'
import { AppearancePopover } from '../editor/AppearancePopover'
import { Toolbar } from '../editor/Toolbar'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Menu, type MenuAction } from '../ui/Menu'
import { SaveStatusText } from '../ui/SaveStatus'
import { useToast } from '../ui/Toast'

interface NoteWindowProps {
  noteId: string
  /** True for a hidden prewarm shell; it waits for main to send the fresh note. */
  prewarmed?: boolean
}

/**
 * A floating note window. The window is one note: a normal window loads the
 * note by id from the query string; a prewarmed shell instead waits for main's
 * noteWindowStart, so the note is read only when the window is actually floated
 * and always reflects saves made in the library moments earlier. Either way the
 * window flushes through the shared handshake and closes itself to nothing when
 * the note is deleted (main force-destroys it after the delete IPC).
 */
export function NoteWindow({ noteId, prewarmed = false }: NoteWindowProps): React.JSX.Element {
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading')
  const [note, setNote] = useState<Note | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (phase === 'ready') {
      return
    }
    document.title = 'Hearth'
  }, [phase])

  // Prewarm shell: subscribe first, then tell main delivery is safe. Main
  // queues the note if promotion happens before this subscription runs.
  useEffect(() => {
    if (!prewarmed) {
      return
    }
    let active = true
    const unsubscribe = window.hearth.onNoteWindowStart((loaded) => {
      if (!active) {
        return
      }
      setNote(loaded)
      setError(null)
      setPhase('ready')
    })
    void window.hearth.noteWindowReady().catch(() => undefined)
    return () => {
      active = false
      unsubscribe()
    }
  }, [prewarmed])

  useEffect(() => {
    if (prewarmed) {
      return
    }
    let cancelled = false
    setPhase('loading')
    setError(null)
    window.hearth
      .getNote(noteId)
      .then((loaded) => {
        if (cancelled) {
          return
        }
        setNote(loaded)
        setPhase('ready')
      })
      .catch((reason: unknown) => {
        if (cancelled) {
          return
        }
        setError(errorMessage(reason, 'This note could not be opened. It may have been moved or deleted.'))
        setPhase('error')
      })
    return () => {
      cancelled = true
    }
  }, [noteId, attempt, prewarmed])

  if (prewarmed && phase !== 'ready') {
    // Empty backdrop only: this window is hidden until main promotes it.
    return <div className="app-root fl-boot" data-window="note" />
  }

  if (phase === 'loading') {
    return (
      <div className="app-root fl-window fl-boot" data-window="note">
        <div className="boot-screen" role="status">
          <LoaderCircle size={26} className="spin" aria-hidden="true" />
          <p>Opening note…</p>
        </div>
      </div>
    )
  }

  if (phase === 'error' || !note) {
    return (
      <div className="app-root fl-window fl-error" data-window="note">
        <header className="fl-error-bar drag">
          <HearthMark size={22} />
          <span>Hearth</span>
        </header>
        <div className="fl-error-body" role="alert">
          <span className="placeholder-icon error" aria-hidden="true">
            <CircleAlert size={24} />
          </span>
          <h1>This note could not be opened</h1>
          <p>{error ?? 'The note is no longer in your library.'}</p>
          <div className="placeholder-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                void window.hearth.openLibrary().catch(() => undefined)
              }}
            >
              <BookOpen size={15} aria-hidden="true" />
              Open library
            </button>
            <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
              <RotateCcw size={15} aria-hidden="true" />
              Try again
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                void window.hearth.closeWindow().catch(() => undefined)
              }}
            >
              Close window
            </button>
          </div>
        </div>
      </div>
    )
  }

  return <FloatingNote note={note} />
}

function FloatingNote({ note }: { note: Note }): React.JSX.Element {
  const { draft, editor, images, wordCount, imageCount } = useNoteSurface(note)
  const { toast } = useToast()
  const now = useNow()
  useWindowDropGuard()

  const titleRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [returning, setReturning] = useState(false)
  const [closing, setClosing] = useState(false)
  const draftRef = useRef(draft)
  draftRef.current = draft

  // Main reveals a promoted prewarm window only after this commit, so the
  // first visible frame already shows the note instead of the empty shell.
  // EditorContent mounts its ProseMirror DOM in componentDidMount, which runs
  // before a parent layout effect even while the window is hidden.
  useLayoutEffect(() => {
    void window.hearth.noteWindowReady().catch(() => undefined)
  }, [])

  // Main asks this window to fade out before bringing the note back to the
  // library. A window with unsaved changes stays fully visible so a failed
  // close is never hidden behind an exit animation.
  useEffect(() => {
    let resetTimer: number | null = null
    const unsubscribe = window.hearth.onNoteClosing(() => {
      if (draftRef.current.hasPendingChanges()) {
        return
      }
      setClosing(true)
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer)
      }
      resetTimer = window.setTimeout(() => {
        resetTimer = null
        setClosing(false)
      }, 600)
    })
    return () => {
      unsubscribe()
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer)
      }
    }
  }, [])

  // Main asks this window to flush before closing or quitting.
  useEffect(
    () =>
      window.hearth.onFlushRequest(async () => {
        await draft.saveNow()
      }),
    [draft.saveNow]
  )

  // The native title bar, taskbar preview, and Alt-Tab label follow the note,
  // and the window backdrop follows its tone.
  useEffect(() => {
    document.title = `${displayTitle(draft.title)} — Hearth`
    document.body.dataset.tone = draft.color
    document.body.dataset.window = 'note'
    return () => {
      delete document.body.dataset.tone
      delete document.body.dataset.window
    }
  }, [draft.title, draft.color])

  const saveNowRef = useRef(draft.saveNow)
  saveNowRef.current = draft.saveNow
  const toastRef = useRef(toast)
  toastRef.current = toast

  const openLibrary = useCallback(async (): Promise<void> => {
    try {
      await window.hearth.openLibrary()
    } catch (error) {
      toastRef.current({
        tone: 'error',
        title: 'The library could not be opened',
        description: errorMessage(error, 'Try again in a moment.')
      })
    }
  }, [])

  const handleReturn = useCallback(async (): Promise<void> => {
    if (returning) {
      return
    }
    setReturning(true)
    try {
      const saved = await saveNowRef.current()
      if (!saved) {
        toastRef.current({
          tone: 'error',
          title: 'This note still has unsaved changes',
          description: 'Retry the save before bringing it back to the library.'
        })
        return
      }
      await window.hearth.returnToLibrary(note.id)
    } catch (error) {
      toastRef.current({
        tone: 'error',
        title: 'This note is still floating',
        description: errorMessage(error, 'Save or retry, then try bringing it back again.')
      })
    } finally {
      setReturning(false)
    }
  }, [note.id, returning])

  // Ctrl+W closes after saving; Ctrl+N starts another floating note.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'w') {
        event.preventDefault()
        void (async () => {
          const saved = await saveNowRef.current()
          if (!saved) {
            toastRef.current({
              tone: 'error',
              title: 'This note still has unsaved changes',
              description: 'Retry the save before closing this window.'
            })
            return
          }
          try {
            await window.hearth.closeWindow()
          } catch (error) {
            toastRef.current({
              tone: 'error',
              title: 'This window could not be closed',
              description: errorMessage(error, 'Try again in a moment.')
            })
          }
        })()
      } else if (key === 'n') {
        event.preventDefault()
        void (async () => {
          await saveNowRef.current().catch(() => false)
          try {
            await window.hearth.createFloatingNote()
          } catch (error) {
            toastRef.current({
              tone: 'error',
              title: 'A new floating note could not be opened',
              description: errorMessage(error, 'Try again in a moment.')
            })
          }
        })()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleDelete = async (): Promise<void> => {
    setDeleting(true)
    setDeleteError(null)
    try {
      draft.discard()
      await window.hearth.deleteNote(note.id)
      setConfirmOpen(false)
    } catch (error) {
      setDeleteError(errorMessage(error, 'The note could not be deleted. Nothing was changed.'))
    } finally {
      setDeleting(false)
    }
  }

  const moreActions: MenuAction[] = [
    {
      id: 'library',
      label: 'Open Hearth',
      icon: <BookOpen size={15} />,
      onSelect: () => {
        void openLibrary()
      }
    },
    {
      id: 'return',
      label: 'Bring note back to library',
      icon: <AppWindow size={15} />,
      disabled: returning,
      onSelect: () => {
        void handleReturn()
      }
    },
    {
      id: 'delete',
      label: 'Delete note',
      icon: <Trash2 size={15} />,
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        setDeleteError(null)
        setConfirmOpen(true)
      }
    }
  ]

  const tone = TONE_META[draft.color]
  const outline = OUTLINE_META[draft.outline]

  return (
    <div
      className={`app-root fl-window${closing ? ' is-closing' : ''}`}
      data-tone={draft.color}
      data-outline={draft.outline}
    >
      <header className="fl-titlebar drag">
        <div className="fl-titlebar-brand">
          <HearthMark size={22} />
          <span className="fl-titlebar-label">Floating note</span>
        </div>
        <div className="fl-titlebar-actions no-drag">
          <button
            type="button"
            className="icon-btn fl-pin"
            aria-pressed={draft.alwaysOnTop}
            aria-label="Always on top"
            title={draft.alwaysOnTop ? 'Always on top: on' : 'Always on top: off'}
            onClick={() => draft.setAlwaysOnTop(!draft.alwaysOnTop)}
          >
            <Pin size={15} aria-hidden="true" />
          </button>
          <button
            ref={menuRef}
            type="button"
            className="icon-btn"
            aria-label="Note actions"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title="More actions"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal size={18} />
          </button>
          <Menu
            open={menuOpen}
            anchorRef={menuRef}
            onClose={() => setMenuOpen(false)}
            actions={moreActions}
            label="Note actions"
            align="end"
          />
        </div>
      </header>

      <div className="fl-head">
        <input
          ref={titleRef}
          className="ws-title fl-title"
          value={draft.title}
          onChange={(event) => draft.setTitle(event.target.value)}
          placeholder="Untitled note"
          aria-label="Note title"
          maxLength={200}
          spellCheck
          autoComplete="off"
          dir="auto"
        />
        <div className="ws-meta-row">
          <div className="ws-meta">
            <span className="tone-dot" data-tone={draft.color} aria-hidden="true" />
            <span>Edited {relativeTime(draft.updatedAt, now)}</span>
            <span className="meta-sep" aria-hidden="true">
              ·
            </span>
            <span className="fl-tone-label">
              {tone.label} · {outline.label}
            </span>
            {imageCount > 0 ? (
              <>
                <span className="meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>
                  {imageCount} {imageCount === 1 ? 'image' : 'images'}
                </span>
              </>
            ) : null}
          </div>
          <div className="ws-actions">
            <AppearancePopover
              tone={draft.color}
              outline={draft.outline}
              onTone={draft.setTone}
              onOutline={draft.setOutline}
            />
          </div>
        </div>
      </div>

      <div className="ws-toolbar-wrap fl-toolbar-wrap">
        <Toolbar editor={editor} onPickImage={images.openPicker} insertingImages={images.busy} />
      </div>

      <div className="fl-scroll">
        <div className="ws-well outlined fl-well" data-tone={draft.color} data-outline={draft.outline}>
          <EditorContent
            editor={editor}
            className="ws-editor fl-editor"
            onPasteCapture={images.handlePasteCapture}
            onDropCapture={images.handleDropCapture}
            onDragOver={images.handleDragOver}
          />
        </div>
      </div>

      <footer className="fl-footbar">
        <SaveStatusText status={draft.status} onRetry={() => void draft.retry()} />
        <span className="meta-sep" aria-hidden="true">
          ·
        </span>
        <span>
          {wordCount} {wordCount === 1 ? 'word' : 'words'}
        </span>
        <span className="spacer" />
        <button
          type="button"
          className="btn btn-sm btn-ghost fl-open-library"
          onClick={() => void openLibrary()}
        >
          <BookOpen size={15} aria-hidden="true" />
          Open library
        </button>
      </footer>

      <input
        ref={images.fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={images.handleFileInputChange}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this note?"
        confirmLabel="Delete note"
        busyLabel="Deleting…"
        busy={deleting}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleting) {
            setConfirmOpen(false)
          }
        }}
      >
        <strong>“{displayTitle(draft.title)}”</strong> will be removed from this PC, along with any
        images attached to it. This cannot be undone.
      </ConfirmDialog>
    </div>
  )
}
