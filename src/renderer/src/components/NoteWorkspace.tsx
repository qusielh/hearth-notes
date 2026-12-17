import { memo, useEffect, useRef, useState, type RefObject } from 'react'
import { EditorContent } from '@tiptap/react'
import { AppWindow, FolderOpen, Info, MoreHorizontal, Pin, Trash2 } from 'lucide-react'
import { displayTitle } from '@shared/note-utils'
import type { Note } from '@shared/types'
import { useNoteSurface } from '../hooks/useNoteSurface'
import { useNow } from '../hooks/useNow'
import { errorMessage } from '../lib/errors'
import { relativeTime } from '../lib/time'
import { AppearancePopover } from '../editor/AppearancePopover'
import { Toolbar } from '../editor/Toolbar'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Menu, type MenuAction } from '../ui/Menu'
import { SaveStatusText } from '../ui/SaveStatus'
import { useToast } from '../ui/Toast'

interface NoteWorkspaceProps {
  note: Note
  /** Lets the library flush or discard this draft before floating/deleting. */
  saveRef?: RefObject<(() => Promise<boolean>) | null>
  discardRef?: RefObject<(() => void) | null>
  autoFocusTitle?: boolean
  onAutoFocusDone?: () => void
  onAbout: () => void
  /** Prewarms the floating window when the Float note button is hovered or focused. */
  onFloatIntent?: (id: string) => void
}

/**
 * The library's editor pane for the selected note. Keyed by note id by its
 * parent and memoized so library-level re-renders do not reconcile the editor.
 */
function NoteWorkspaceView({
  note,
  saveRef,
  discardRef,
  autoFocusTitle = false,
  onAutoFocusDone,
  onAbout,
  onFloatIntent
}: NoteWorkspaceProps): React.JSX.Element {
  const { draft, editor, images, wordCount, imageCount } = useNoteSurface(note)
  const { toast } = useToast()
  const now = useNow()
  const titleRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [floatingBusy, setFloatingBusy] = useState(false)

  useEffect(() => {
    if (saveRef) {
      saveRef.current = draft.saveNow
    }
    if (discardRef) {
      discardRef.current = draft.discard
    }
    return () => {
      if (saveRef && saveRef.current === draft.saveNow) {
        saveRef.current = null
      }
      if (discardRef && discardRef.current === draft.discard) {
        discardRef.current = null
      }
    }
  }, [saveRef, discardRef, draft.saveNow, draft.discard])

  useEffect(
    () =>
      window.hearth.onFlushRequest(async () => {
        await draft.saveNow()
      }),
    [draft.saveNow]
  )

  useEffect(() => {
    if (autoFocusTitle) {
      titleRef.current?.focus()
      titleRef.current?.select()
      onAutoFocusDone?.()
    }
  }, [autoFocusTitle, onAutoFocusDone])

  const openDataFolder = (): void => {
    void window.hearth.openDataFolder().catch((error: unknown) => {
      toast({
        tone: 'error',
        title: 'Could not open the data folder',
        description: errorMessage(error, 'Open the folder from its path in About instead.')
      })
    })
  }

  const handleFloat = async (): Promise<void> => {
    setFloatingBusy(true)
    try {
      const saved = await draft.saveNow()
      if (!saved) {
        toast({
          tone: 'error',
          title: 'This note has unsaved changes',
          description: 'Hearth could not save it, so it was not floated. Retry the save first.'
        })
        return
      }
      await window.hearth.openNoteWindow(note.id)
    } catch (error) {
      toast({
        tone: 'error',
        title: 'This note could not be floated',
        description: errorMessage(error, 'Try dragging the note card out of the window instead.')
      })
    } finally {
      setFloatingBusy(false)
    }
  }

  const handleDelete = async (): Promise<void> => {
    setDeleting(true)
    setDeleteError(null)
    const title = displayTitle(draft.title)
    try {
      draft.discard()
      await window.hearth.deleteNote(note.id)
      setConfirmOpen(false)
      toast({
        tone: 'success',
        title: 'Note deleted',
        description: `“${title}” and its images were removed from this PC.`
      })
    } catch (error) {
      setDeleteError(errorMessage(error, 'The note could not be deleted. Nothing was changed.'))
    } finally {
      setDeleting(false)
    }
  }

  const moreActions: MenuAction[] = [
    { id: 'about', label: 'About Hearth', icon: <Info size={15} />, onSelect: onAbout },
    { id: 'data', label: 'Open data folder', icon: <FolderOpen size={15} />, onSelect: openDataFolder },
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

  return (
    <section className="workspace" data-tone={draft.color} aria-label="Note workspace">
      <header className="ws-header">
        <input
          ref={titleRef}
          className="ws-title"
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
            <SaveStatusText status={draft.status} onRetry={() => void draft.retry()} />
            <span className="meta-sep" aria-hidden="true">
              ·
            </span>
            <span>
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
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
            <button
              type="button"
              className="ws-action-btn"
              aria-pressed={draft.pinned}
              aria-label={draft.pinned ? 'Unpin note' : 'Pin note'}
              title={draft.pinned ? 'Unpin note' : 'Pin note'}
              onClick={() => draft.setPinned(!draft.pinned)}
            >
              <Pin size={15} aria-hidden="true" />
              <span>{draft.pinned ? 'Pinned' : 'Pin'}</span>
            </button>
            <AppearancePopover
              tone={draft.color}
              outline={draft.outline}
              onTone={draft.setTone}
              onOutline={draft.setOutline}
            />
            <button
              type="button"
              className="ws-action-btn"
              onClick={() => void handleFloat()}
              onPointerEnter={() => onFloatIntent?.(note.id)}
              onFocus={() => onFloatIntent?.(note.id)}
              disabled={floatingBusy}
              title="Open this note in its own window"
            >
              <AppWindow size={15} aria-hidden="true" />
              <span>{floatingBusy ? 'Floating…' : 'Float note'}</span>
            </button>
            <button
              ref={menuRef}
              type="button"
              className="icon-btn"
              aria-label="More note actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title="More"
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
        </div>
      </header>

      <div className="ws-toolbar-wrap">
        <Toolbar editor={editor} onPickImage={images.openPicker} insertingImages={images.busy} />
      </div>

      <div className="ws-scroll">
        <div
          className="ws-well outlined"
          data-tone={draft.color}
          data-outline={draft.outline}
        >
          <EditorContent
            editor={editor}
            className="ws-editor"
            onPasteCapture={images.handlePasteCapture}
            onDropCapture={images.handleDropCapture}
            onDragOver={images.handleDragOver}
          />
        </div>
      </div>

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
        <strong>“{displayTitle(draft.title)}”</strong> will be removed from this PC, along with any images
        attached to it. This cannot be undone.
      </ConfirmDialog>
    </section>
  )
}

export const NoteWorkspace = memo(NoteWorkspaceView)
