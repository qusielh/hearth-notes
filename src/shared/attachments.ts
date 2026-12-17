export const ATTACHMENT_SCHEME = 'hearth-asset'
export const ATTACHMENT_HOST = 'local'
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024

export const MIME_EXTENSIONS = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif'
} as const

export type AttachmentMime = keyof typeof MIME_EXTENSIONS
export type AttachmentExtension = (typeof MIME_EXTENSIONS)[AttachmentMime]

export const EXTENSION_MIMES: Record<AttachmentExtension, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif'
}

const NOTE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png|gif)$/i
const URL_PATTERN =
  /hearth-asset:\/\/local\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|jpg|png|gif))/gi

export function isAttachmentMime(mime: string): mime is AttachmentMime {
  return Object.prototype.hasOwnProperty.call(MIME_EXTENSIONS, mime)
}

export function isValidNoteId(id: string): boolean {
  return NOTE_ID_PATTERN.test(id)
}

export function isValidAttachmentFile(name: string): boolean {
  return FILE_PATTERN.test(name)
}

export function extensionForMime(mime: AttachmentMime): AttachmentExtension {
  return MIME_EXTENSIONS[mime]
}

export function mimeForExtension(ext: string): string | undefined {
  return EXTENSION_MIMES[ext.toLowerCase() as AttachmentExtension]
}

export function buildAttachmentUrl(noteId: string, filename: string): string {
  if (!isValidNoteId(noteId) || !isValidAttachmentFile(filename)) {
    throw new Error('Cannot build an attachment URL from invalid parts.')
  }
  return `${ATTACHMENT_SCHEME}://${ATTACHMENT_HOST}/${noteId}/${filename}`
}

export interface ParsedAttachmentUrl {
  noteId: string
  filename: string
}

/** Parses a custom-protocol attachment URL and rejects anything that is not exact. */
export function parseAttachmentUrl(raw: string): ParsedAttachmentUrl | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== `${ATTACHMENT_SCHEME}:` || url.hostname !== ATTACHMENT_HOST) {
    return null
  }
  if (url.search || url.hash) {
    return null
  }
  const parts = url.pathname.split('/').filter(Boolean)
  if (parts.length !== 2) {
    return null
  }
  const [noteId, filename] = parts
  if (!isValidNoteId(noteId) || !isValidAttachmentFile(filename)) {
    return null
  }
  return { noteId: noteId.toLowerCase(), filename: filename.toLowerCase() }
}

/** Returns the unique attachment filenames referenced by a note's HTML. */
export function extractAttachmentFiles(html: string): string[] {
  const found = new Set<string>()
  URL_PATTERN.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = URL_PATTERN.exec(html)) !== null) {
    found.add(match[2].toLowerCase())
  }
  return [...found]
}
