import type { Note, NoteSummary, WindowBounds } from './types'

export const DEFAULT_TITLE = 'Untitled note'
export const MAX_TITLE_LENGTH = 200
export const MAX_PLAIN_TEXT_LENGTH = 40_000
export const MAX_CONTENT_LENGTH = 20 * 1024 * 1024

export function displayTitle(title: string): string {
  return title.trim() || DEFAULT_TITLE
}

/** Keeps titles single-line and bounded without fighting the user's trailing spaces while typing. */
export function clampTitle(title: string): string {
  return title.replace(/[\r\n\t]+/g, ' ').slice(0, MAX_TITLE_LENGTH)
}

export function clampPlainText(text: string): string {
  return text.slice(0, MAX_PLAIN_TEXT_LENGTH)
}

export function clampContent(html: string): string {
  const trimmed = html.length > MAX_CONTENT_LENGTH ? html.slice(0, MAX_CONTENT_LENGTH) : html
  return trimmed.trim() ? trimmed : '<p></p>'
}

export function makeExcerpt(plainText: string, maxLength = 150): string {
  const clean = plainText.replace(/\s+/g, ' ').trim()
  if (!clean) {
    return 'A quiet page, waiting for your first words.'
  }
  if (clean.length <= maxLength) {
    return clean
  }
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`
}

export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) {
    return 0
  }
  return trimmed.split(/\s+/u).length
}

export function contentHasImages(html: string): boolean {
  return /<img\b/i.test(html)
}

export function toSummary(note: Note): NoteSummary {
  return {
    id: note.id,
    title: note.title,
    plainText: note.plainText,
    color: note.color,
    outline: note.outline,
    pinned: note.pinned,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    hasImages: contentHasImages(note.content)
  }
}

/** Pinned notes come first, then newest edit, with id as a stable final tiebreaker. */
export function sortNotes<T extends Pick<NoteSummary, 'id' | 'pinned' | 'updatedAt'>>(notes: readonly T[]): T[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1
    }
    const byDate = Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    if (byDate !== 0) {
      return byDate
    }
    return a.id.localeCompare(b.id)
  })
}

export function isValidBounds(value: unknown): value is WindowBounds {
  if (!value || typeof value !== 'object') {
    return false
  }
  const bounds = value as Partial<WindowBounds>
  return (
    typeof bounds.x === 'number' &&
    Number.isFinite(bounds.x) &&
    typeof bounds.y === 'number' &&
    Number.isFinite(bounds.y) &&
    typeof bounds.width === 'number' &&
    Number.isFinite(bounds.width) &&
    bounds.width >= 200 &&
    typeof bounds.height === 'number' &&
    Number.isFinite(bounds.height) &&
    bounds.height >= 200
  )
}

export interface RectLike {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Moves a window rectangle fully inside the nearest work area while preserving its size where possible.
 * Used to recover notes saved on a monitor that is no longer connected.
 */
export function fitBoundsToWorkArea(bounds: WindowBounds, workAreas: readonly RectLike[]): WindowBounds {
  if (workAreas.length === 0) {
    return { ...bounds }
  }
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  const distance = (area: RectLike): number => {
    const dx = Math.max(area.x - centerX, 0, centerX - (area.x + area.width))
    const dy = Math.max(area.y - centerY, 0, centerY - (area.y + area.height))
    return dx * dx + dy * dy
  }
  const area = workAreas.reduce((best, candidate) =>
    distance(candidate) < distance(best) ? candidate : best
  )
  const width = Math.min(Math.max(bounds.width, 200), area.width)
  const height = Math.min(Math.max(bounds.height, 200), area.height)
  const x = Math.min(Math.max(bounds.x, area.x), area.x + area.width - width)
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.height - height)
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) }
}

/**
 * Extracts --note <id> / --note=<id> / --new-note from process argv.
 * Electron's own flags are ignored; the first recognised note id wins.
 */
export function parseLaunchArgs(argv: readonly string[]): { noteId?: string; newNote?: boolean } {
  const args = argv.slice(argv.indexOf('--') >= 0 ? argv.indexOf('--') + 1 : 1)
  let noteId: string | undefined
  let newNote = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--new-note') {
      newNote = true
    } else if (arg.startsWith('--note=')) {
      const value = arg.slice('--note='.length)
      if (value) {
        noteId = value
      }
    } else if (arg === '--note' && args[index + 1] && !args[index + 1].startsWith('--')) {
      noteId = args[index + 1]
      index += 1
    }
  }
  return { noteId, newNote }
}
