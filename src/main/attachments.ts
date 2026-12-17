import { randomUUID } from 'node:crypto'
import type { Dirent } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import {
  MAX_ATTACHMENT_BYTES,
  buildAttachmentUrl,
  extensionForMime,
  extractAttachmentFiles,
  isAttachmentMime,
  isValidNoteId,
  mimeForExtension,
  parseAttachmentUrl
} from '../shared/attachments'
import type { Note } from '../shared/types'

export interface SavedAttachment {
  url: string
  filename: string
}

export interface ResolvedAttachment {
  path: string
  mime: string
}

/**
 * Stores note images as files beside notes.json. Renderers only ever see custom
 * protocol URLs; real paths never cross the IPC bridge.
 */
export class AttachmentStore {
  readonly rootDir: string

  constructor(dataDir: string) {
    this.rootDir = resolve(dataDir, 'attachments')
  }

  noteDir(noteId: string): string {
    if (!isValidNoteId(noteId)) {
      throw new Error('Invalid note id for attachments.')
    }
    return join(this.rootDir, noteId)
  }

  /** Writes a validated image buffer and returns the URL to embed in note HTML. */
  async save(noteId: string, data: Uint8Array, mime: string): Promise<SavedAttachment> {
    if (!isAttachmentMime(mime)) {
      throw new Error('Unsupported image type. Use PNG, JPEG, WebP, or GIF.')
    }
    if (data.byteLength === 0) {
      throw new Error('The image is empty.')
    }
    if (data.byteLength > MAX_ATTACHMENT_BYTES) {
      throw new Error('The image is too large to attach (15MB maximum after processing).')
    }
    const dir = this.noteDir(noteId)
    await mkdir(dir, { recursive: true })
    const filename = `${randomUUID()}.${extensionForMime(mime)}`
    const target = resolve(dir, filename)
    if (!this.isInsideRoot(target)) {
      throw new Error('Refusing to write outside the attachments folder.')
    }
    await writeFile(target, data, { flag: 'wx' })
    return { url: buildAttachmentUrl(noteId, filename), filename }
  }

  /** Resolves a custom-protocol request to a safe absolute file path, or null. */
  resolveUrl(rawUrl: string): ResolvedAttachment | null {
    const parsed = parseAttachmentUrl(rawUrl)
    if (!parsed) {
      return null
    }
    const ext = parsed.filename.split('.').pop() ?? ''
    const mime = mimeForExtension(ext)
    if (!mime) {
      return null
    }
    const target = resolve(this.rootDir, parsed.noteId, parsed.filename)
    if (!this.isInsideRoot(target)) {
      return null
    }
    return { path: target, mime }
  }

  async removeNote(noteId: string): Promise<void> {
    if (!isValidNoteId(noteId)) {
      return
    }
    const dir = resolve(this.rootDir, noteId)
    if (!this.isInsideRoot(dir)) {
      return
    }
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }

  /**
   * Startup garbage collection removes files no longer referenced by their note
   * and folders whose note has been deleted. Removing an image from a note leaves
   * its file until next launch so undo during the same session stays safe.
   */
  async collectGarbage(notes: readonly Pick<Note, 'id' | 'content'>[]): Promise<void> {
    await mkdir(this.rootDir, { recursive: true })
    const referenced = new Map<string, Set<string>>()
    for (const note of notes) {
      if (isValidNoteId(note.id)) {
        referenced.set(note.id.toLowerCase(), new Set(extractAttachmentFiles(note.content)))
      }
    }
    let folders: Dirent[]
    try {
      folders = await readdir(this.rootDir, { withFileTypes: true })
    } catch {
      return
    }
    for (const folder of folders) {
      if (!folder.isDirectory()) {
        continue
      }
      const noteId = folder.name.toLowerCase()
      const dir = resolve(this.rootDir, folder.name)
      if (!isValidNoteId(noteId) || !referenced.has(noteId)) {
        await rm(dir, { recursive: true, force: true }).catch(() => undefined)
        continue
      }
      const files = await readdir(dir, { withFileTypes: true }).catch(() => [])
      const keep = referenced.get(noteId) ?? new Set<string>()
      for (const file of files) {
        if (!file.isFile() || !keep.has(file.name.toLowerCase())) {
          await rm(resolve(dir, file.name), { recursive: true, force: true }).catch(() => undefined)
        }
      }
    }
  }

  private isInsideRoot(candidate: string): boolean {
    const root = this.rootDir.endsWith(sep) ? this.rootDir : `${this.rootDir}${sep}`
    return candidate.startsWith(root)
  }
}
