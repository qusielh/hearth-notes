import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  clampContent,
  clampPlainText,
  clampTitle,
  isValidBounds,
  sortNotes,
  toSummary
} from '../shared/note-utils'
import {
  NOTE_COLORS,
  NOTE_OUTLINES,
  type AppSettings,
  type CreateNoteInput,
  type Note,
  type NoteColor,
  type NoteOutline,
  type NoteSummary,
  type NoteUpdate,
  type WindowBounds
} from '../shared/types'

export const STATE_VERSION = 1

interface PersistedState {
  version: typeof STATE_VERSION
  notes: Note[]
  settings: AppSettings
}

export interface NotesStoreOptions {
  /** Overrides timestamps and ids in tests; production always uses real values. */
  now?: () => Date
  id?: () => string
}

const DEFAULT_SETTINGS: AppSettings = {
  libraryMaximized: false,
  lastSelectedNoteId: null,
  trayHintShown: false,
  seeded: false
}

const NOTE_COLOR_SET = new Set<string>(NOTE_COLORS)
const NOTE_OUTLINE_SET = new Set<string>(NOTE_OUTLINES)

/**
 * Renames note tones written by older builds. "honey" was the warm default
 * tone before the palette moved to the muted blue-grey "mist"; accepting it on
 * load keeps existing notebooks working without a manual edit.
 */
function migrateLegacyColor(value: unknown): unknown {
  return value === 'honey' ? 'mist' : value
}

function isNoteColor(value: unknown): value is NoteColor {
  return typeof value === 'string' && NOTE_COLOR_SET.has(value)
}

function isNoteOutline(value: unknown): value is NoteOutline {
  return typeof value === 'string' && NOTE_OUTLINE_SET.has(value)
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function normalizeSettings(value: unknown): AppSettings {
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_SETTINGS }
  }
  const raw = value as Partial<AppSettings>
  return {
    libraryBounds: isValidBounds(raw.libraryBounds) ? { ...raw.libraryBounds } : undefined,
    libraryMaximized: raw.libraryMaximized === true,
    lastSelectedNoteId: typeof raw.lastSelectedNoteId === 'string' ? raw.lastSelectedNoteId : null,
    trayHintShown: raw.trayHintShown === true,
    seeded: raw.seeded === true
  }
}

/**
 * Validates untrusted JSON before it reaches the store. Any invalid note rejects
 * the whole file so recovery uses the last complete backup instead of silently
 * dropping someone's writing.
 */
function parsePersistedState(text: string): PersistedState {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('The notes file is not valid JSON.')
  }
  if (!value || typeof value !== 'object') {
    throw new Error('The notes file has an unexpected shape.')
  }
  const raw = value as Partial<PersistedState>
  if (raw.version !== STATE_VERSION) {
    throw new Error(`Unsupported notes file version: ${String(raw.version)}.`)
  }
  if (!Array.isArray(raw.notes)) {
    throw new Error('The notes list is missing.')
  }
  const ids = new Set<string>()
  const notes: Note[] = raw.notes.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Note ${index} is invalid.`)
    }
    const note = item as Partial<Note>
    const color = migrateLegacyColor(note.color)
    if (
      typeof note.id !== 'string' ||
      !note.id ||
      ids.has(note.id) ||
      typeof note.title !== 'string' ||
      typeof note.content !== 'string' ||
      !isNoteColor(color) ||
      !isNoteOutline(note.outline) ||
      typeof note.pinned !== 'boolean' ||
      !isIsoDate(note.createdAt) ||
      !isIsoDate(note.updatedAt)
    ) {
      throw new Error(`Note ${index} is missing required fields.`)
    }
    ids.add(note.id)
    const parsed: Note = {
      id: note.id,
      title: clampTitle(note.title),
      content: note.content,
      plainText: typeof note.plainText === 'string' ? clampPlainText(note.plainText) : '',
      color,
      outline: note.outline,
      pinned: note.pinned,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
      alwaysOnTop: note.alwaysOnTop === true
    }
    if (isValidBounds(note.bounds)) {
      parsed.bounds = { ...note.bounds }
    }
    return parsed
  })
  return {
    version: STATE_VERSION,
    notes,
    settings: normalizeSettings(raw.settings)
  }
}

function welcomeNote(now: string, id: string): Note {
  const content = [
    '<h2>Welcome to Hearth</h2>',
    '<p>This notebook is stored in a folder on this PC. Changes save automatically as you write, and attached images stay in the same folder.</p>',
    '<p><mark data-color="#8ea7bf" style="background-color: rgba(142, 167, 191, 0.32)">Highlight a thought</mark>, give words a different <span style="color: #8ea7bf">colour</span>, or apply an <span data-outline="true">outline</span>.</p>',
    '<h2>Basics</h2>',
    '<ul>',
    '<li>Drag a note card out of the Hearth window to open it in a floating window.</li>',
    '<li>Close the library window: Hearth stays in the system tray, and floating notes stay open.</li>',
    '<li>Paste, drop, or pick an image to store it with a note.</li>',
    '<li>Use <strong>Ctrl + K</strong> to add a link, and <strong>Ctrl + F</strong> to search your notes.</li>',
    '</ul>',
    '<blockquote><p>Every note can have its own colour, outline, and pinned state, and can be opened in a floating window for side-by-side reference.</p></blockquote>',
    '<p>Create a note with Ctrl + N or the New note button. This example note can be edited or deleted.</p>'
  ].join('')
  const plainText = [
    'Welcome to Hearth',
    'This notebook is stored in a folder on this PC. Changes save automatically as you write, and attached images stay in the same folder.',
    'Highlight a thought, give words a different colour, or apply an outline.',
    'Basics',
    'Drag a note card out of the Hearth window to open it in a floating window.',
    'Close the library window: Hearth stays in the system tray, and floating notes stay open.',
    'Paste, drop, or pick an image to store it with a note.',
    'Use Ctrl + K to add a link, and Ctrl + F to search your notes.',
    'Every note can have its own colour, outline, and pinned state, and can be opened in a floating window for side-by-side reference.',
    'Create a note with Ctrl + N or the New note button. This example note can be edited or deleted.'
  ].join('\n')
  return {
    id,
    title: 'Welcome to Hearth',
    content,
    plainText,
    color: 'mist',
    outline: 'soft',
    pinned: true,
    createdAt: now,
    updatedAt: now,
    alwaysOnTop: false
  }
}

/**
 * Owns the notebook state on the main process. All mutations are synchronous and
 * memory-safe; persistence is queued so older writes can never overtake newer ones.
 */
export class NotesStore {
  private readonly dataFile: string
  private readonly backupFile: string
  private readonly now: () => Date
  private readonly newId: () => string
  private state: PersistedState = {
    version: STATE_VERSION,
    notes: [],
    settings: { ...DEFAULT_SETTINGS }
  }
  private dirty = false
  private writePromise: Promise<void> | null = null
  private notice: string | undefined

  constructor(readonly dataDir: string, options: NotesStoreOptions = {}) {
    this.dataFile = join(dataDir, 'notes.json')
    this.backupFile = join(dataDir, 'notes.backup.json')
    this.now = options.now ?? (() => new Date())
    this.newId = options.id ?? (() => randomUUID())
  }

  get recoveryNotice(): string | undefined {
    return this.notice
  }

  /**
   * Loads notes.json, falling back to the last-good backup, and seeds the welcome
   * note only on a genuinely fresh notebook.
   */
  async load(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true })
    this.notice = undefined
    let loadedFrom: 'main' | 'backup' | 'fresh' = 'fresh'

    if (existsSync(this.dataFile)) {
      try {
        this.state = parsePersistedState(await readFile(this.dataFile, 'utf8'))
        loadedFrom = 'main'
      } catch {
        // Fall through to the last complete backup.
      }
    }

    if (loadedFrom !== 'main' && existsSync(this.backupFile)) {
      try {
        this.state = parsePersistedState(await readFile(this.backupFile, 'utf8'))
        loadedFrom = 'backup'
        // Preserve the damaged main file before rewriting it. Leaving it in place
        // would make the recovery write copy corrupt JSON over the good backup.
        let preservedName: string | undefined
        if (existsSync(this.dataFile)) {
          const stamp = new Date().toISOString().replace(/[:.]/g, '-')
          preservedName = `notes.corrupt-${stamp}.json`
          try {
            await rename(this.dataFile, join(this.dataDir, preservedName))
          } catch {
            preservedName = undefined
          }
        }
        this.notice = preservedName
          ? `Hearth restored your notes from the last good backup. The unreadable file was kept as ${preservedName}.`
          : 'Hearth restored your notes from the last good backup. A newer write may have been interrupted.'
      } catch {
        // The backup is unusable too; preserve the damaged main file below.
      }
    }

    if (loadedFrom === 'fresh') {
      if (existsSync(this.dataFile)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-')
        const preserved = join(this.dataDir, `notes.corrupt-${stamp}.json`)
        try {
          await rename(this.dataFile, preserved)
          this.notice = `Hearth could not read notes.json, so the damaged file was kept as notes.corrupt-${stamp}.json. A fresh notebook was started.`
        } catch {
          this.notice = 'Hearth could not read notes.json or its backup. A fresh notebook was started; inspect the data folder before adding notes.'
        }
      }
      this.state = {
        version: STATE_VERSION,
        notes: [],
        settings: { ...DEFAULT_SETTINGS }
      }
    }

    if (!this.state.settings.seeded) {
      if (this.state.notes.length === 0) {
        this.state.notes.push(welcomeNote(this.now().toISOString(), this.newId()))
      }
      this.state.settings.seeded = true
      this.scheduleSave()
    } else if (loadedFrom === 'backup') {
      // Rewrite the recovered state so notes.json and the backup agree again.
      this.scheduleSave()
    }

    const selected = this.state.settings.lastSelectedNoteId
    if (selected && !this.state.notes.some((note) => note.id === selected)) {
      this.state.settings.lastSelectedNoteId = null
    }

    // A write started by scheduleSave is already in flight; flush waits for it.
    await this.flush()
  }

  listSummaries(): NoteSummary[] {
    return sortNotes(this.state.notes.map(toSummary))
  }

  /** Full notes for maintenance jobs such as startup attachment garbage collection. */
  getAllNotes(): Note[] {
    return this.state.notes.map((note) => ({ ...note }))
  }

  getNote(id: string): Note {
    return { ...this.requireNote(id) }
  }

  hasNote(id: string): boolean {
    return this.state.notes.some((note) => note.id === id)
  }

  createNote(input: CreateNoteInput = {}): Note {
    const timestamp = this.now().toISOString()
    const fallbackColor = NOTE_COLORS[this.state.notes.length % NOTE_COLORS.length]
    const note: Note = {
      id: this.newId(),
      title: clampTitle(typeof input.title === 'string' ? input.title : ''),
      content: clampContent(typeof input.content === 'string' ? input.content : '<p></p>'),
      plainText: clampPlainText(typeof input.plainText === 'string' ? input.plainText : ''),
      color: isNoteColor(input.color) ? input.color : fallbackColor,
      outline: 'soft',
      pinned: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      alwaysOnTop: false
    }
    this.state.notes.push(note)
    this.scheduleSave()
    return { ...note }
  }

  /**
   * Applies a validated patch. Content/title/appearance changes bump updatedAt;
   * pinning and always-on-top do not, so a shelf never reorders for window chores.
   */
  updateNote(id: string, patch: NoteUpdate): Note {
    const note = this.requireNote(id)
    let changed = false
    let touchedContent = false

    if (typeof patch.title === 'string') {
      const next = clampTitle(patch.title)
      if (next !== note.title) {
        note.title = next
        changed = true
        touchedContent = true
      }
    }
    if (typeof patch.content === 'string') {
      const next = clampContent(patch.content)
      if (next !== note.content) {
        note.content = next
        changed = true
        touchedContent = true
      }
    }
    if (typeof patch.plainText === 'string') {
      const next = clampPlainText(patch.plainText)
      if (next !== note.plainText) {
        note.plainText = next
        changed = true
        touchedContent = true
      }
    }
    if (patch.color !== undefined) {
      if (!isNoteColor(patch.color)) {
        throw new Error('Unknown note colour.')
      }
      if (patch.color !== note.color) {
        note.color = patch.color
        changed = true
        touchedContent = true
      }
    }
    if (patch.outline !== undefined) {
      if (!isNoteOutline(patch.outline)) {
        throw new Error('Unknown note outline.')
      }
      if (patch.outline !== note.outline) {
        note.outline = patch.outline
        changed = true
        touchedContent = true
      }
    }
    if (typeof patch.pinned === 'boolean' && patch.pinned !== note.pinned) {
      note.pinned = patch.pinned
      changed = true
    }
    if (typeof patch.alwaysOnTop === 'boolean' && patch.alwaysOnTop !== note.alwaysOnTop) {
      note.alwaysOnTop = patch.alwaysOnTop
      changed = true
    }

    if (changed) {
      if (touchedContent) {
        note.updatedAt = this.now().toISOString()
      }
      this.scheduleSave()
    }
    return { ...note }
  }

  /** Window geometry is maintenance, not note content: never bump updatedAt or reorder the shelf. */
  setNoteBounds(id: string, bounds: WindowBounds): void {
    if (!isValidBounds(bounds)) {
      throw new Error('Invalid note window bounds.')
    }
    const note = this.requireNote(id)
    if (
      note.bounds &&
      note.bounds.x === bounds.x &&
      note.bounds.y === bounds.y &&
      note.bounds.width === bounds.width &&
      note.bounds.height === bounds.height
    ) {
      return
    }
    note.bounds = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height)
    }
    this.scheduleSave()
  }

  deleteNote(id: string): Note {
    const index = this.state.notes.findIndex((note) => note.id === id)
    if (index < 0) {
      throw new Error('Note not found.')
    }
    const [removed] = this.state.notes.splice(index, 1)
    if (this.state.settings.lastSelectedNoteId === id) {
      this.state.settings.lastSelectedNoteId = null
    }
    this.scheduleSave()
    return { ...removed }
  }

  getSettings(): AppSettings {
    return { ...this.state.settings, libraryBounds: this.state.settings.libraryBounds ? { ...this.state.settings.libraryBounds } : undefined }
  }

  updateSettings(patch: Partial<AppSettings>): void {
    const next = { ...this.state.settings }
    let changed = false
    if ('libraryBounds' in patch) {
      if (patch.libraryBounds === undefined) {
        next.libraryBounds = undefined
        changed = true
      } else if (isValidBounds(patch.libraryBounds)) {
        next.libraryBounds = { ...patch.libraryBounds }
        changed = true
      }
    }
    if (typeof patch.libraryMaximized === 'boolean' && patch.libraryMaximized !== next.libraryMaximized) {
      next.libraryMaximized = patch.libraryMaximized
      changed = true
    }
    if (patch.lastSelectedNoteId !== undefined) {
      const value = typeof patch.lastSelectedNoteId === 'string' ? patch.lastSelectedNoteId : null
      if (value !== next.lastSelectedNoteId) {
        next.lastSelectedNoteId = value
        changed = true
      }
    }
    if (typeof patch.trayHintShown === 'boolean' && patch.trayHintShown !== next.trayHintShown) {
      next.trayHintShown = patch.trayHintShown
      changed = true
    }
    if (typeof patch.seeded === 'boolean' && patch.seeded !== next.seeded) {
      next.seeded = patch.seeded
      changed = true
    }
    if (changed) {
      this.state.settings = next
      this.scheduleSave()
    }
  }

  /** Resolves once every mutation made so far, including ones queued during the wait, is on disk. */
  async flush(): Promise<void> {
    if (!this.dirty && !this.writePromise) {
      return
    }
    if (!this.writePromise) {
      this.startWrite()
    }
    await this.writePromise
    if (this.dirty) {
      await this.flush()
    }
  }

  private requireNote(id: string): Note {
    const note = this.state.notes.find((candidate) => candidate.id === id)
    if (!note) {
      throw new Error('Note not found.')
    }
    return note
  }

  private scheduleSave(): void {
    this.dirty = true
    if (!this.writePromise) {
      this.startWrite()
    }
  }

  private startWrite(): void {
    const run = this.drainWrites().finally(() => {
      // No other writer can start while writePromise is set, so clearing here is race-free.
      this.writePromise = null
    })
    // Attach a handler so fire-and-forget geometry/settings writes never surface as an
    // unhandled rejection. Callers that await flush() still observe the original error.
    void run.catch(() => undefined)
    this.writePromise = run
  }

  private async drainWrites(): Promise<void> {
    while (this.dirty) {
      this.dirty = false
      try {
        await this.writeAtomic()
      } catch (error) {
        // Keep the state dirty so the next edit or explicit flush retries the write.
        this.dirty = true
        throw error
      }
    }
  }

  private async writeAtomic(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true })
    const serialized = `${JSON.stringify(this.state, null, 2)}\n`
    const tempFile = `${this.dataFile}.tmp`
    await writeFile(tempFile, serialized, 'utf8')
    if (existsSync(this.dataFile)) {
      try {
        await copyFile(this.dataFile, this.backupFile)
      } catch {
        // A failed backup copy must not block saving the current notebook.
      }
    }
    try {
      await rename(tempFile, this.dataFile)
    } catch (firstError) {
      // Antivirus scanners on Windows can briefly lock the target; one short retry is enough.
      await new Promise((resolve) => setTimeout(resolve, 50))
      try {
        await rename(tempFile, this.dataFile)
      } catch {
        throw firstError
      }
    }
  }
}
