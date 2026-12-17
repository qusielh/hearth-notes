export const NOTE_COLORS = [
  'mist',
  'rose',
  'sage',
  'sky',
  'lavender',
  'clay',
  'cocoa',
  'moon'
] as const

export type NoteColor = (typeof NOTE_COLORS)[number]

export const NOTE_OUTLINES = ['soft', 'stitched', 'double', 'bare'] as const

export type NoteOutline = (typeof NOTE_OUTLINES)[number]

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface Note {
  id: string
  title: string
  /** Tiptap HTML. Images use hearth-asset://local/<noteId>/<file> URLs. */
  content: string
  /** Editor text, used for excerpts, search, word count, and taskbar-safe previews. */
  plainText: string
  color: NoteColor
  outline: NoteOutline
  pinned: boolean
  createdAt: string
  updatedAt: string
  alwaysOnTop: boolean
  bounds?: WindowBounds
}

export type NoteSummary = Omit<Note, 'content' | 'alwaysOnTop' | 'bounds'> & {
  hasImages: boolean
}

export interface AppSettings {
  libraryBounds?: WindowBounds
  libraryMaximized: boolean
  lastSelectedNoteId: string | null
  trayHintShown: boolean
  seeded: boolean
}

export interface BootstrapData {
  notes: NoteSummary[]
  settings: AppSettings
  floatingNoteIds: string[]
  version: string
  notice?: string
}

export interface AppInfo {
  name: string
  version: string
  dataPath: string
}

export interface NoteUpdate {
  title?: string
  content?: string
  plainText?: string
  color?: NoteColor
  outline?: NoteOutline
  pinned?: boolean
  alwaysOnTop?: boolean
}

export interface CreateNoteInput {
  color?: NoteColor
  title?: string
  content?: string
  plainText?: string
}

export type Unsubscribe = () => void

type FlushHandler = () => void | Promise<void>

/**
 * The only surface exposed to renderers. It is deliberately narrow: no raw IPC,
 * filesystem access, shell access, or arbitrary channel names cross the bridge.
 */
export interface HearthApi {
  bootstrap(): Promise<BootstrapData>
  getNote(id: string): Promise<Note>
  createNote(input?: CreateNoteInput): Promise<NoteSummary>
  updateNote(id: string, patch: NoteUpdate): Promise<NoteSummary>
  deleteNote(id: string): Promise<void>
  detachFromDrag(id: string): Promise<boolean>
  prewarmNoteWindow(id: string): Promise<void>
  cancelPrewarmedWindow(id: string): Promise<void>
  noteWindowReady(): Promise<void>
  openNoteWindow(id: string): Promise<void>
  focusNoteWindow(id: string): Promise<void>
  returnToLibrary(id: string): Promise<void>
  createFloatingNote(): Promise<void>
  saveAttachment(noteId: string, data: ArrayBuffer, mime: string): Promise<{ url: string }>
  openExternal(url: string): Promise<void>
  openLibrary(): Promise<void>
  openDataFolder(): Promise<void>
  getAppInfo(): Promise<AppInfo>
  setSelectedNote(id: string | null): Promise<void>
  closeWindow(): Promise<void>
  onNotesChanged(callback: (notes: NoteSummary[]) => void): Unsubscribe
  onFloatingChanged(callback: (ids: string[]) => void): Unsubscribe
  onLibrarySelectNote(callback: (id: string) => void): Unsubscribe
  onNoteWindowStart(callback: (note: Note) => void): Unsubscribe
  onNoteReturned(callback: (note: Note) => void): Unsubscribe
  onNoteClosing(callback: () => void): Unsubscribe
  onFlushRequest(handler: FlushHandler): Unsubscribe
}
