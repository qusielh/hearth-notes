import { memo, type DragEvent } from 'react'
import { AppWindow, GripVertical, Images, Pin } from 'lucide-react'
import { displayTitle, makeExcerpt } from '@shared/note-utils'
import type { NoteSummary } from '@shared/types'
import { relativeTime } from '../lib/time'

interface NoteCardProps {
  note: NoteSummary
  selected: boolean
  floating: boolean
  dragging: boolean
  now: number
  onSelect: (id: string) => void
  onFloat: (id: string) => void
  onDragStart: (event: DragEvent<HTMLDivElement>, id: string) => void
  onDragEnd: (event: DragEvent<HTMLDivElement>, id: string) => void
  /** Prewarms the floating window when the Float button is hovered or focused. */
  onFloatIntent?: (id: string) => void
}

/**
 * A shelf card: a full-card select button, a drag grip that appears on hover, and
 * a separate Float button (a sibling, never nested inside the select button).
 * Memoized because the library re-renders for search, drag state, and the clock
 * without any of those changing most cards.
 */
function NoteCardView({
  note,
  selected,
  floating,
  dragging,
  now,
  onSelect,
  onFloat,
  onDragStart,
  onDragEnd,
  onFloatIntent
}: NoteCardProps): React.JSX.Element {
  const title = displayTitle(note.title)
  return (
    <div
      className={`note-card outlined${selected ? ' is-selected' : ''}${dragging ? ' is-dragging' : ''}${floating ? ' is-floating' : ''}`}
      data-tone={note.color}
      data-outline={note.outline}
      data-note-id={note.id}
      role="listitem"
      draggable
      onDragStart={(event) => onDragStart(event, note.id)}
      onDragEnd={(event) => onDragEnd(event, note.id)}
    >
      <button
        type="button"
        className="card-select"
        aria-pressed={selected}
        aria-label={`Open ${title}`}
        onClick={() => onSelect(note.id)}
      >
        <span className="card-title" dir="auto">
          {title}
        </span>
        <span className="card-excerpt" dir="auto">
          {makeExcerpt(note.plainText, 150)}
        </span>
        <span className="card-meta">
          <span className="card-time">{relativeTime(note.updatedAt, now)}</span>
          {note.pinned ? (
            <span className="card-badge" title="Pinned">
              <Pin size={12} aria-hidden="true" />
              <span className="sr-only">Pinned</span>
            </span>
          ) : null}
          {note.hasImages ? (
            <span className="card-badge" title="Has images">
              <Images size={12} aria-hidden="true" />
              <span className="sr-only">Has images</span>
            </span>
          ) : null}
          {floating ? <span className="card-floating-label">Floating</span> : null}
        </span>
      </button>
      <span className="card-grip" aria-hidden="true">
        <GripVertical size={14} />
      </span>
      <button
        type="button"
        className="card-float"
        aria-label={floating ? `Focus floating window for ${title}` : `Float ${title}`}
        title={floating ? 'Focus the floating window' : 'Float note'}
        draggable={false}
        onMouseDown={(event) => event.stopPropagation()}
        onPointerEnter={() => onFloatIntent?.(note.id)}
        onFocus={() => onFloatIntent?.(note.id)}
        onClick={(event) => {
          event.stopPropagation()
          onFloat(note.id)
        }}
      >
        <AppWindow size={14} aria-hidden="true" />
      </button>
    </div>
  )
}

export const NoteCard = memo(NoteCardView, (previous, next) => {
  return (
    previous.note === next.note &&
    previous.selected === next.selected &&
    previous.floating === next.floating &&
    previous.dragging === next.dragging &&
    previous.now === next.now &&
    previous.onSelect === next.onSelect &&
    previous.onFloat === next.onFloat &&
    previous.onDragStart === next.onDragStart &&
    previous.onDragEnd === next.onDragEnd &&
    previous.onFloatIntent === next.onFloatIntent
  )
})
