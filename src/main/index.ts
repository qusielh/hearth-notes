import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  protocol,
  screen,
  shell,
  Tray,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions,
  type NativeImage,
  type WebContents
} from 'electron'
import { AttachmentStore } from './attachments'
import { NotesStore } from './store'
import { ATTACHMENT_SCHEME, isAttachmentMime } from '../shared/attachments'
import { IPC } from '../shared/channels'
import {
  displayTitle,
  fitBoundsToWorkArea,
  parseLaunchArgs,
  toSummary,
  type RectLike
} from '../shared/note-utils'
import { TONE_META } from '../shared/tones'
import { NOTE_COLORS, NOTE_OUTLINES, type Note, type NoteColor, type NoteOutline, type NoteUpdate, type WindowBounds } from '../shared/types'
import { normalizeLinkUrl } from '../shared/url'

const APP_ID = 'com.qusie.hearth'
const LIBRARY_MIN = { width: 940, height: 620 }
const LIBRARY_DEFAULT = { width: 1240, height: 800 }
const NOTE_MIN = { width: 360, height: 460 }
const NOTE_DEFAULT = { width: 470, height: 640 }

app.setName('Hearth')
if (process.env.HEARTH_USER_DATA) {
  const customDataDir = resolve(process.env.HEARTH_USER_DATA)
  mkdirSync(customDataDir, { recursive: true })
  app.setPath('userData', customDataDir)
}
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID)
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: ATTACHMENT_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

type WindowRole = { kind: 'library' } | { kind: 'note'; noteId: string }

interface FlushEntry {
  promise: Promise<void>
  finish: () => void
}

let store: NotesStore
let attachments: AttachmentStore
let appIcon: NativeImage
let libraryWindow: BrowserWindow | null = null
let libraryRendererReady = false
let tray: Tray | null = null
let isQuitting = false
let quitInProgress = false
let quitPrepared = false
let appReady = false
let pendingSecondArgs: string[] | null = null
let libraryBoundsTimer: NodeJS.Timeout | null = null

const noteWindows = new Map<string, BrowserWindow>()
const noteBoundsTimers = new Map<string, NodeJS.Timeout>()
const windowRoles = new Map<number, WindowRole>()
const allowClose = new WeakSet<BrowserWindow>()
const closingNotes = new Set<string>()
const pendingFlushes = new Map<number, FlushEntry>()

function resourceFile(name: string): string {
  const base = app.isPackaged ? join(process.resourcesPath, 'resources') : join(app.getAppPath(), 'resources')
  return join(base, name)
}

function liveNoteIds(): string[] {
  return [...noteWindows.entries()]
    .filter(([, win]) => !win.isDestroyed())
    .map(([id]) => id)
}

function allWindows(): BrowserWindow[] {
  const windows: BrowserWindow[] = []
  if (libraryWindow && !libraryWindow.isDestroyed()) {
    windows.push(libraryWindow)
  }
  for (const win of noteWindows.values()) {
    if (!win.isDestroyed()) {
      windows.push(win)
    }
  }
  return windows
}

function sendToAll(channel: string, payload: unknown): void {
  for (const win of allWindows()) {
    const contents = win.webContents
    if (!contents.isDestroyed()) {
      contents.send(channel, payload)
    }
  }
}

function broadcastNotes(): void {
  sendToAll(IPC.notesChanged, store.listSummaries())
  updateTrayMenu()
}

function broadcastFloating(): void {
  sendToAll(IPC.floatingChanged, liveNoteIds())
  updateTrayMenu()
}

function notifyError(title: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  if (appReady) {
    dialog.showErrorBox(title, message)
  }
}

function registerRole(win: BrowserWindow, role: WindowRole): void {
  const contentsId = win.webContents.id
  windowRoles.set(contentsId, role)
  win.on('closed', () => {
    windowRoles.delete(contentsId)
  })
}

function requireRole(event: IpcMainInvokeEvent): { win: BrowserWindow; role: WindowRole } {
  const win = BrowserWindow.fromWebContents(event.sender)
  const role = windowRoles.get(event.sender.id)
  if (!win || !role) {
    throw new Error('This window is not allowed to perform that action.')
  }
  return { win, role }
}

function attachNavigationGuards(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    const result = normalizeLinkUrl(url)
    if (result.ok) {
      void shell.openExternal(result.url).catch(() => undefined)
    }
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    event.preventDefault()
    const result = normalizeLinkUrl(url)
    if (result.ok) {
      void shell.openExternal(result.url).catch(() => undefined)
    }
  })
  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') {
        win.webContents.toggleDevTools()
        event.preventDefault()
      }
    })
  }
}

function loadRenderer(win: BrowserWindow, query: Record<string, string>): void {
  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) {
    const url = new URL(devUrl)
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value)
    }
    void win.loadURL(url.toString())
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }
}

function baseWindowOptions() {
  return {
    show: false,
    icon: appIcon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  }
}

function windowsTitleBarOptions(color: string, symbolColor: string, height: number) {
  if (process.platform === 'win32') {
    return {
      titleBarStyle: 'hidden' as const,
      titleBarOverlay: { color, symbolColor, height }
    }
  }
  if (process.platform === 'darwin') {
    return { titleBarStyle: 'hiddenInset' as const }
  }
  return {}
}

// ---------------------------------------------------------------------------
// Library window
// ---------------------------------------------------------------------------

function createLibraryWindow(): BrowserWindow {
  const settings = store.getSettings()
  const workAreas = screen.getAllDisplays().map((display) => display.workArea)
  const placement: Partial<WindowBounds> & { center?: boolean } = settings.libraryBounds
    ? fitBoundsToWorkArea(
        {
          ...settings.libraryBounds,
          width: Math.max(settings.libraryBounds.width, LIBRARY_MIN.width),
          height: Math.max(settings.libraryBounds.height, LIBRARY_MIN.height)
        },
        workAreas
      )
    : { width: LIBRARY_DEFAULT.width, height: LIBRARY_DEFAULT.height, center: true }

  const win = new BrowserWindow({
    ...baseWindowOptions(),
    ...placement,
    minWidth: LIBRARY_MIN.width,
    minHeight: LIBRARY_MIN.height,
    title: 'Hearth',
    backgroundColor: '#140f0c',
    ...windowsTitleBarOptions('#171210', '#f5eadf', 52)
  })
  libraryWindow = win
  registerRole(win, { kind: 'library' })
  attachNavigationGuards(win)

  win.once('ready-to-show', () => {
    if (win.isDestroyed()) {
      return
    }
    if (settings.libraryMaximized) {
      win.maximize()
    }
    win.show()
    win.focus()
  })

  win.on('close', (event) => {
    if (isQuitting) {
      return
    }
    event.preventDefault()
    hideLibrary()
  })

  win.on('closed', () => {
    if (libraryWindow === win) {
      libraryWindow = null
      libraryRendererReady = false
    }
    if (libraryBoundsTimer) {
      clearTimeout(libraryBoundsTimer)
      libraryBoundsTimer = null
    }
  })

  win.on('move', scheduleLibraryBoundsSave)
  win.on('resize', scheduleLibraryBoundsSave)
  win.on('maximize', () => {
    store.updateSettings({ libraryMaximized: true })
  })
  win.on('unmaximize', () => {
    store.updateSettings({ libraryMaximized: false })
    scheduleLibraryBoundsSave()
  })

  loadRenderer(win, { window: 'library' })
  return win
}

function saveLibraryBoundsNow(): void {
  const win = libraryWindow
  if (!win || win.isDestroyed() || win.isMinimized() || win.isMaximized() || !win.isVisible()) {
    return
  }
  const bounds = win.getBounds()
  store.updateSettings({ libraryBounds: bounds })
}

function scheduleLibraryBoundsSave(): void {
  if (libraryBoundsTimer) {
    clearTimeout(libraryBoundsTimer)
  }
  libraryBoundsTimer = setTimeout(() => {
    libraryBoundsTimer = null
    saveLibraryBoundsNow()
  }, 400)
}

function showTrayHintOnce(): void {
  const settings = store.getSettings()
  if (settings.trayHintShown) {
    return
  }
  store.updateSettings({ trayHintShown: true })
  if (process.env.HEARTH_E2E === '1' || !Notification.isSupported()) {
    return
  }
  try {
    new Notification({
      title: 'Hearth is still here',
      body: 'Your notes wait in the tray. Floating notes stay open; right-click the tray icon to quit.',
      icon: appIcon,
      silent: true
    }).show()
  } catch {
    // Notification failures must never block hiding the library.
  }
}

function hideLibrary(): void {
  const win = libraryWindow
  if (!win || win.isDestroyed()) {
    return
  }
  saveLibraryBoundsNow()
  void flushWebContents(win.webContents)
  win.hide()
  showTrayHintOnce()
}

/**
 * Shows the library, optionally selecting a note. When creating a fresh window the
 * selection is stored in settings before bootstrap, so the renderer reads it from
 * its first bootstrap instead of relying on an event that could beat React's mount.
 */
function showLibrary(selectNoteId?: string): void {
  const validSelection = selectNoteId && store.hasNote(selectNoteId) ? selectNoteId : undefined
  if (validSelection) {
    store.updateSettings({ lastSelectedNoteId: validSelection })
  }
  if (!libraryWindow || libraryWindow.isDestroyed()) {
    createLibraryWindow()
    return
  }
  const win = libraryWindow
  if (win.isMinimized()) {
    win.restore()
  }
  if (!win.isVisible()) {
    win.show()
  }
  win.focus()
  if (validSelection && libraryRendererReady) {
    win.webContents.send(IPC.librarySelectNote, validSelection)
  }
}

// ---------------------------------------------------------------------------
// Floating note windows
// ---------------------------------------------------------------------------

function computeNoteBounds(note: Note, at?: { x: number; y: number }): WindowBounds {
  const saved = note.bounds
  const workAreas: RectLike[] = screen.getAllDisplays().map((display) => display.workArea)
  const primary = screen.getPrimaryDisplay().workArea
  const width = Math.min(Math.max(saved?.width ?? NOTE_DEFAULT.width, NOTE_MIN.width), 2000)
  const height = Math.min(Math.max(saved?.height ?? NOTE_DEFAULT.height, NOTE_MIN.height), 2000)
  let x: number
  let y: number

  if (at) {
    x = at.x - 36
    y = at.y - 24
  } else if (saved) {
    x = saved.x
    y = saved.y
  } else if (libraryWindow && !libraryWindow.isDestroyed() && libraryWindow.isVisible()) {
    const library = libraryWindow.getBounds()
    x = library.x + library.width + 18
    y = library.y + 48
    if (x + width > primary.x + primary.width) {
      x = library.x + 56
      y = library.y + 72
    }
  } else {
    x = primary.x + Math.round((primary.width - width) / 2)
    y = primary.y + Math.round((primary.height - height) / 2)
  }

  const candidate = { x, y, width, height }
  if (at) {
    const display = screen.getDisplayNearestPoint(at)
    return fitBoundsToWorkArea(candidate, [display.workArea])
  }
  return fitBoundsToWorkArea(candidate, workAreas.length ? workAreas : [primary])
}

function applyNoteWindowMeta(note: Note): void {
  const win = noteWindows.get(note.id)
  if (!win || win.isDestroyed()) {
    return
  }
  win.setTitle(`${displayTitle(note.title)} — Hearth`)
  win.setAlwaysOnTop(note.alwaysOnTop)
  if (process.platform === 'win32' && typeof win.setTitleBarOverlay === 'function') {
    try {
      win.setTitleBarOverlay({
        color: TONE_META[note.color].overlay,
        symbolColor: '#f5eadf',
        height: 48
      })
    } catch {
      // Overlay recolouring is cosmetic; the note must stay usable if Windows rejects it.
    }
  }
}

function saveNoteBoundsNow(noteId: string, win = noteWindows.get(noteId)): void {
  if (!win || win.isDestroyed() || win.isMinimized() || win.isMaximized() || !store.hasNote(noteId)) {
    return
  }
  const bounds = win.getBounds()
  if (bounds.width >= 200 && bounds.height >= 200) {
    store.setNoteBounds(noteId, bounds)
  }
}

function scheduleNoteBoundsSave(noteId: string, win: BrowserWindow): void {
  const existing = noteBoundsTimers.get(noteId)
  if (existing) {
    clearTimeout(existing)
  }
  noteBoundsTimers.set(
    noteId,
    setTimeout(() => {
      noteBoundsTimers.delete(noteId)
      saveNoteBoundsNow(noteId, win)
    }, 400)
  )
}

function createNoteWindow(note: Note, at?: { x: number; y: number }): BrowserWindow {
  const bounds = computeNoteBounds(note, at)
  const tone = TONE_META[note.color]
  const win = new BrowserWindow({
    ...baseWindowOptions(),
    ...bounds,
    minWidth: NOTE_MIN.width,
    minHeight: NOTE_MIN.height,
    title: `${displayTitle(note.title)} — Hearth`,
    backgroundColor: tone.window,
    ...windowsTitleBarOptions(tone.overlay, '#f5eadf', 48)
  })

  noteWindows.set(note.id, win)
  registerRole(win, { kind: 'note', noteId: note.id })
  attachNavigationGuards(win)
  win.setAlwaysOnTop(note.alwaysOnTop)

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show()
      win.focus()
    }
  })

  win.on('close', (event) => {
    if (isQuitting || allowClose.has(win)) {
      return
    }
    event.preventDefault()
    void closeNoteWindow(note.id)
  })

  win.on('closed', () => {
    if (noteWindows.get(note.id) === win) {
      noteWindows.delete(note.id)
    }
    const timer = noteBoundsTimers.get(note.id)
    if (timer) {
      clearTimeout(timer)
      noteBoundsTimers.delete(note.id)
    }
    closingNotes.delete(note.id)
    broadcastFloating()
  })

  win.on('move', () => scheduleNoteBoundsSave(note.id, win))
  win.on('resize', () => scheduleNoteBoundsSave(note.id, win))

  loadRenderer(win, { window: 'note', id: note.id })
  broadcastFloating()
  return win
}

async function openNoteWindow(noteId: string, options: { at?: { x: number; y: number } } = {}): Promise<BrowserWindow> {
  const note = store.getNote(noteId)
  const existing = noteWindows.get(noteId)
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) {
      existing.restore()
    }
    existing.show()
    existing.focus()
    return existing
  }
  return createNoteWindow(note, options.at)
}

function focusNoteWindow(noteId: string): boolean {
  const win = noteWindows.get(noteId)
  if (!win || win.isDestroyed()) {
    return false
  }
  if (win.isMinimized()) {
    win.restore()
  }
  win.show()
  win.focus()
  return true
}

async function closeNoteWindow(noteId: string): Promise<void> {
  if (closingNotes.has(noteId)) {
    return
  }
  const win = noteWindows.get(noteId)
  if (!win || win.isDestroyed()) {
    return
  }
  closingNotes.add(noteId)
  saveNoteBoundsNow(noteId, win)
  try {
    await flushWebContents(win.webContents)
  } finally {
    if (win.isDestroyed()) {
      closingNotes.delete(noteId)
    } else {
      allowClose.add(win)
      win.close()
      // close() runs through the renderer's beforeunload guard before it returns.
      // If a failed save blocked the close, the window survived: drop the one-shot
      // bypass and the closing flag so a retry after saving can close it later.
      if (!win.isDestroyed()) {
        allowClose.delete(win)
        closingNotes.delete(noteId)
      }
    }
  }
}

/**
 * Closes a note window after its data was already saved or deleted by a
 * main-process action. Returns false when the renderer's beforeunload guard
 * refused the close because that window still holds unsaved changes.
 */
function closeNoteWindowNow(noteId: string): boolean {
  const win = noteWindows.get(noteId)
  if (!win || win.isDestroyed()) {
    return true
  }
  saveNoteBoundsNow(noteId, win)
  allowClose.add(win)
  win.close()
  if (!win.isDestroyed()) {
    allowClose.delete(win)
    closingNotes.delete(noteId)
    return false
  }
  return true
}

/** Tears down a floating note window without consulting its beforeunload guard. */
function forceCloseNoteWindow(noteId: string): void {
  const win = noteWindows.get(noteId)
  if (!win || win.isDestroyed()) {
    return
  }
  allowClose.add(win)
  win.destroy()
}

async function createFloatingNote(): Promise<Note> {
  const note = store.createNote()
  await store.flush()
  broadcastNotes()
  await openNoteWindow(note.id)
  return note
}

async function returnNoteToLibrary(noteId: string): Promise<void> {
  const win = noteWindows.get(noteId)
  if (win && !win.isDestroyed()) {
    saveNoteBoundsNow(noteId, win)
    await flushWebContents(win.webContents)
    if (!closeNoteWindowNow(noteId)) {
      // The floating window refused to close because its last save failed. Showing
      // the library now would leave two places claiming the same note, so report
      // the failure instead and let the user save or retry in the floating window.
      throw new Error(
        'This note could not be saved, so its window is still open. Retry the save there, then bring it back again.'
      )
    }
  }
  showLibrary(noteId)
}

// ---------------------------------------------------------------------------
// Tray, jump list, notification hints
// ---------------------------------------------------------------------------

function noteMenuLabel(noteId: string): string {
  try {
    const title = displayTitle(store.getNote(noteId).title)
    return title.length > 42 ? `${title.slice(0, 41).trimEnd()}…` : title
  } catch {
    return 'Untitled note'
  }
}

function updateTrayMenu(): void {
  if (!tray) {
    return
  }
  const floating: MenuItemConstructorOptions[] = liveNoteIds().map((id) => ({
    label: noteMenuLabel(id),
    click: () => {
      focusNoteWindow(id)
    }
  }))
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Open Hearth',
      click: () => showLibrary()
    },
    {
      label: 'New note',
      click: () => {
        void createFloatingNote().catch((error) => notifyError('Hearth could not create a note', error))
      }
    },
    {
      label: 'Floating notes',
      submenu: floating.length > 0 ? floating : [{ label: 'No floating notes', enabled: false }]
    },
    { type: 'separator' },
    {
      label: 'Quit Hearth',
      click: () => {
        void requestQuit()
      }
    }
  ]
  tray.setContextMenu(Menu.buildFromTemplate(template))
  tray.setToolTip('Hearth Notes')
}

function createTray(): void {
  if (tray) {
    return
  }
  let image = nativeImage.createFromPath(resourceFile('tray.png'))
  if (image.isEmpty()) {
    image = appIcon.resize({ width: 16, height: 16 })
  }
  tray = new Tray(image)
  tray.setToolTip('Hearth Notes')
  tray.on('click', () => showLibrary())
  tray.on('double-click', () => showLibrary())
  updateTrayMenu()
}

function setupJumpList(): void {
  if (process.platform !== 'win32' || !app.isPackaged) {
    return
  }
  try {
    app.setJumpList([
      {
        type: 'tasks',
        items: [
          {
            program: process.execPath,
            args: '--new-note',
            title: 'New note',
            description: 'Start a floating note in Hearth',
            iconPath: process.execPath,
            iconIndex: 0
          },
          {
            program: process.execPath,
            args: '',
            title: 'Open Hearth',
            description: 'Open your note library',
            iconPath: process.execPath,
            iconIndex: 0
          }
        ]
      }
    ])
  } catch {
    // A jump-list failure is cosmetic and must not stop the app from opening.
  }
}

// ---------------------------------------------------------------------------
// Flush handshake and quit
// ---------------------------------------------------------------------------

function flushWebContents(contents: WebContents, timeoutMs = 1500): Promise<void> {
  if (contents.isDestroyed()) {
    return Promise.resolve()
  }
  const id = contents.id
  const existing = pendingFlushes.get(id)
  if (existing) {
    return existing.promise
  }
  let finish!: () => void
  const promise = new Promise<void>((resolvePromise) => {
    let settled = false
    const timer = setTimeout(() => {
      done()
    }, timeoutMs)
    const done = (): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      pendingFlushes.delete(id)
      resolvePromise()
    }
    finish = done
  })
  pendingFlushes.set(id, { promise, finish })
  try {
    contents.send(IPC.flushRequest)
  } catch {
    finish()
  }
  return promise
}

async function requestQuit(): Promise<void> {
  if (quitInProgress) {
    return
  }
  quitInProgress = true
  const windows = allWindows()
  try {
    saveLibraryBoundsNow()
    for (const noteId of liveNoteIds()) {
      saveNoteBoundsNow(noteId)
    }
    await Promise.all(windows.map((win) => flushWebContents(win.webContents)))
    await store.flush()
  } catch (error) {
    quitInProgress = false
    const message = error instanceof Error ? error.message : String(error)
    const choice = dialog.showMessageBoxSync({
      type: 'error',
      title: 'Hearth could not finish saving',
      message: 'Hearth could not save your latest changes.',
      detail: `${message}\n\nKeep Hearth open to fix the problem (for example, free disk space), or quit anyway and risk losing the most recent edits.`,
      buttons: ['Keep Hearth open', 'Quit anyway'],
      defaultId: 0,
      cancelId: 0
    })
    if (choice === 0) {
      return
    }
  }
  quitPrepared = true
  isQuitting = true
  for (const win of windows) {
    if (!win.isDestroyed()) {
      allowClose.add(win)
      win.destroy()
    }
  }
  tray?.destroy()
  tray = null
  app.quit()
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

function sanitizePatch(raw: unknown): NoteUpdate {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid note update.')
  }
  const input = raw as Record<string, unknown>
  const patch: NoteUpdate = {}
  if ('title' in input) {
    if (typeof input.title !== 'string') {
      throw new Error('Note title must be text.')
    }
    patch.title = input.title
  }
  if ('content' in input) {
    if (typeof input.content !== 'string') {
      throw new Error('Note content must be text.')
    }
    patch.content = input.content
  }
  if ('plainText' in input) {
    if (typeof input.plainText !== 'string') {
      throw new Error('Note plain text must be text.')
    }
    patch.plainText = input.plainText
  }
  if ('color' in input) {
    if (typeof input.color !== 'string' || !(NOTE_COLORS as readonly string[]).includes(input.color)) {
      throw new Error('Unknown note colour.')
    }
    patch.color = input.color as NoteColor
  }
  if ('outline' in input) {
    if (typeof input.outline !== 'string' || !(NOTE_OUTLINES as readonly string[]).includes(input.outline)) {
      throw new Error('Unknown note outline.')
    }
    patch.outline = input.outline as NoteOutline
  }
  if ('pinned' in input) {
    if (typeof input.pinned !== 'boolean') {
      throw new Error('Pinned must be true or false.')
    }
    patch.pinned = input.pinned
  }
  if ('alwaysOnTop' in input) {
    if (typeof input.alwaysOnTop !== 'boolean') {
      throw new Error('Always on top must be true or false.')
    }
    patch.alwaysOnTop = input.alwaysOnTop
  }
  return patch
}

function requireEditableNote(role: WindowRole, noteId: string): void {
  if (typeof noteId !== 'string' || !store.hasNote(noteId)) {
    throw new Error('Note not found.')
  }
  if (role.kind === 'note' && role.noteId !== noteId) {
    throw new Error('This window cannot change another note.')
  }
  if (role.kind === 'library' && noteWindows.has(noteId)) {
    throw new Error('This note is open in its own window.')
  }
}

function bufferFromIpc(data: unknown): Uint8Array {
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data)
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  }
  throw new Error('Invalid image data.')
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC.bootstrap, (event) => {
    const { role } = requireRole(event)
    if (role.kind === 'library') {
      libraryRendererReady = true
    }
    return {
      notes: store.listSummaries(),
      settings: store.getSettings(),
      floatingNoteIds: liveNoteIds(),
      version: app.getVersion(),
      notice: role.kind === 'library' ? store.recoveryNotice : undefined
    }
  })

  ipcMain.handle(IPC.appInfo, () => {
    return { name: 'Hearth', version: app.getVersion(), dataPath: app.getPath('userData') }
  })

  ipcMain.handle(IPC.openDataFolder, async () => {
    const error = await shell.openPath(app.getPath('userData'))
    if (error) {
      throw new Error(error)
    }
  })

  ipcMain.handle(IPC.getNote, (event, noteId: unknown) => {
    const { role } = requireRole(event)
    if (typeof noteId !== 'string') {
      throw new Error('Invalid note id.')
    }
    if (role.kind === 'note' && role.noteId !== noteId) {
      throw new Error('This window cannot read another note.')
    }
    return store.getNote(noteId)
  })

  ipcMain.handle(IPC.createNote, async (event, input: unknown) => {
    const { role } = requireRole(event)
    if (role.kind !== 'library') {
      throw new Error('Create library notes from the library window.')
    }
    const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
    const note = store.createNote({
      color: typeof raw.color === 'string' && (NOTE_COLORS as readonly string[]).includes(raw.color)
        ? (raw.color as NoteColor)
        : undefined,
      title: typeof raw.title === 'string' ? raw.title : undefined
    })
    await store.flush()
    broadcastNotes()
    return toSummary(note)
  })

  ipcMain.handle(IPC.updateNote, async (event, noteId: unknown, rawPatch: unknown) => {
    const { role } = requireRole(event)
    if (typeof noteId !== 'string') {
      throw new Error('Invalid note id.')
    }
    requireEditableNote(role, noteId)
    const patch = sanitizePatch(rawPatch)
    const updated = store.updateNote(noteId, patch)
    await store.flush()
    applyNoteWindowMeta(updated)
    broadcastNotes()
    return toSummary(updated)
  })

  ipcMain.handle(IPC.deleteNote, async (event, noteId: unknown) => {
    const { role } = requireRole(event)
    if (typeof noteId !== 'string') {
      throw new Error('Invalid note id.')
    }
    if (!store.hasNote(noteId)) {
      throw new Error('Note not found.')
    }
    if (role.kind === 'note' && role.noteId !== noteId) {
      throw new Error('This window cannot delete another note.')
    }
    store.deleteNote(noteId)
    await store.flush()
    await attachments.removeNote(noteId).catch(() => undefined)
    broadcastNotes()
    if (noteWindows.has(noteId)) {
      // Let the invoking renderer receive its IPC result before its window closes.
      // The note no longer exists, so destroy the window directly: a stale
      // beforeunload guard must not strand a window for a deleted note.
      setTimeout(() => forceCloseNoteWindow(noteId), 60)
    }
  })

  ipcMain.handle(IPC.detachFromDrag, async (event, noteId: unknown) => {
    const { role } = requireRole(event)
    if (role.kind !== 'library') {
      return false
    }
    if (typeof noteId !== 'string' || !store.hasNote(noteId)) {
      throw new Error('Note not found.')
    }
    const cursor = screen.getCursorScreenPoint()
    const win = libraryWindow
    if (!win || win.isDestroyed()) {
      return false
    }
    const bounds = win.getBounds()
    const inside =
      cursor.x >= bounds.x &&
      cursor.x <= bounds.x + bounds.width &&
      cursor.y >= bounds.y &&
      cursor.y <= bounds.y + bounds.height
    if (inside) {
      return false
    }
    await openNoteWindow(noteId, { at: cursor })
    return true
  })

  ipcMain.handle(IPC.openNoteWindow, async (event, noteId: unknown) => {
    const { role } = requireRole(event)
    if (role.kind !== 'library') {
      throw new Error('Open floating notes from the library.')
    }
    if (typeof noteId !== 'string' || !store.hasNote(noteId)) {
      throw new Error('Note not found.')
    }
    await openNoteWindow(noteId)
  })

  ipcMain.handle(IPC.focusNoteWindow, (event, noteId: unknown) => {
    requireRole(event)
    if (typeof noteId !== 'string' || !focusNoteWindow(noteId)) {
      throw new Error('That note window is no longer open.')
    }
  })

  ipcMain.handle(IPC.returnToLibrary, async (event, noteId: unknown) => {
    const { role } = requireRole(event)
    if (typeof noteId !== 'string' || !store.hasNote(noteId)) {
      throw new Error('Note not found.')
    }
    if (role.kind === 'note' && role.noteId !== noteId) {
      throw new Error('Only the floating note itself can return to the library.')
    }
    await returnNoteToLibrary(noteId)
  })

  ipcMain.handle(IPC.openLibrary, (event) => {
    requireRole(event)
    showLibrary()
  })

  ipcMain.handle(IPC.createFloatingNote, async (event) => {
    requireRole(event)
    await createFloatingNote()
  })

  ipcMain.handle(IPC.setSelectedNote, (event, noteId: unknown) => {
    const { role } = requireRole(event)
    if (role.kind !== 'library') {
      return
    }
    if (noteId === null) {
      store.updateSettings({ lastSelectedNoteId: null })
    } else if (typeof noteId === 'string' && store.hasNote(noteId)) {
      store.updateSettings({ lastSelectedNoteId: noteId })
    }
  })

  ipcMain.handle(IPC.saveAttachment, async (event, noteId: unknown, data: unknown, mime: unknown) => {
    const { role } = requireRole(event)
    if (typeof noteId !== 'string') {
      throw new Error('Invalid note id.')
    }
    requireEditableNote(role, noteId)
    if (typeof mime !== 'string' || !isAttachmentMime(mime)) {
      throw new Error('Unsupported image type. Use PNG, JPEG, WebP, or GIF.')
    }
    const saved = await attachments.save(noteId, bufferFromIpc(data), mime)
    return { url: saved.url }
  })

  ipcMain.handle(IPC.openExternal, async (event, rawUrl: unknown) => {
    requireRole(event)
    if (typeof rawUrl !== 'string') {
      throw new Error('Invalid link.')
    }
    const result = normalizeLinkUrl(rawUrl)
    if (!result.ok) {
      throw new Error(result.error)
    }
    await shell.openExternal(result.url)
  })

  ipcMain.handle(IPC.closeWindow, async (event) => {
    const { role } = requireRole(event)
    if (role.kind === 'library') {
      hideLibrary()
    } else {
      await closeNoteWindow(role.noteId)
    }
  })

  ipcMain.on(IPC.flushDone, (event) => {
    pendingFlushes.get(event.sender.id)?.finish()
  })
}

/**
 * Serves attachment files to renderers over the custom scheme. Must run after
 * app.whenReady(): protocol.handle() reaches into the default session, which
 * does not exist before the app is ready.
 */
function registerAttachmentProtocol(): void {
  protocol.handle(ATTACHMENT_SCHEME, async (request) => {
    if (!attachments) {
      return new Response('Not found', { status: 404 })
    }
    const resolved = attachments.resolveUrl(request.url)
    if (!resolved) {
      return new Response('Not found', { status: 404 })
    }
    try {
      const bytes = await readFile(resolved.path)
      return new Response(new Uint8Array(bytes), {
        status: 200,
        headers: {
          'Content-Type': resolved.mime,
          'Content-Length': String(bytes.byteLength),
          'Cache-Control': 'no-cache'
        }
      })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

// ---------------------------------------------------------------------------
// Launch flow
// ---------------------------------------------------------------------------

async function handleLaunchArgs(argv: readonly string[]): Promise<void> {
  if (!store) {
    pendingSecondArgs = [...argv]
    return
  }
  const launch = parseLaunchArgs(argv)
  if (launch.noteId && store.hasNote(launch.noteId)) {
    await openNoteWindow(launch.noteId)
  } else if (launch.newNote) {
    await createFloatingNote()
  } else {
    showLibrary()
  }
}

async function start(): Promise<void> {
  appIcon = nativeImage.createFromPath(resourceFile('icon.png'))
  const dataDir = app.getPath('userData')
  store = new NotesStore(dataDir)
  await store.load()
  attachments = new AttachmentStore(dataDir)
  registerAttachmentProtocol()
  void attachments.collectGarbage(store.getAllNotes()).catch(() => undefined)

  Menu.setApplicationMenu(null)
  registerIpcHandlers()
  createTray()
  setupJumpList()
  appReady = true

  if (pendingSecondArgs) {
    const queued = pendingSecondArgs
    pendingSecondArgs = null
    await handleLaunchArgs(queued)
  } else {
    await handleLaunchArgs(process.argv)
  }
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    void handleLaunchArgs(argv).catch((error) => notifyError('Hearth could not open that note', error))
  })

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })

  app.on('window-all-closed', () => {
    // Hearth deliberately stays alive in the tray; Quit Hearth is the exit path.
  })

  app.on('before-quit', (event) => {
    if (quitPrepared) {
      isQuitting = true
      return
    }
    // Every app.quit() path (Windows sign-out, Electron internals, future callers)
    // must go through the same flush-all-windows flow as the tray's Quit Hearth,
    // otherwise windows would be destroyed with unsaved edits still debounced.
    event.preventDefault()
    void requestQuit()
  })

  app.whenReady().then(start).catch((error) => {
    const message = error instanceof Error ? error.message : String(error)
    try {
      dialog.showErrorBox('Hearth could not start', message)
    } catch {
      // Fall through to exit.
    }
    app.exit(1)
  })
}
