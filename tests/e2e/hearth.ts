import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from '@playwright/test'

export const PROJECT_ROOT = resolve(__dirname, '..', '..')

export const WELCOME_TITLE = 'Welcome to your nook'

export interface PersistedNote {
  id: string
  title: string
  content: string
  plainText: string
  color: string
  outline: string
  pinned: boolean
  createdAt: string
  updatedAt: string
  alwaysOnTop: boolean
  bounds?: { x: number; y: number; width: number; height: number }
}

export interface PersistedState {
  version: number
  notes: PersistedNote[]
  settings: {
    libraryBounds?: { x: number; y: number; width: number; height: number }
    libraryMaximized: boolean
    lastSelectedNoteId: string | null
    trayHintShown: boolean
    seeded: boolean
  }
}

export interface WindowInfo {
  id: number
  title: string
  visible: boolean
  minimized: boolean
  alwaysOnTop: boolean
  bounds: { x: number; y: number; width: number; height: number }
}

export interface HearthSession {
  app: ElectronApplication
  first: Page
  close: () => Promise<void>
}

export interface HearthHarness {
  readonly dataDir: string
  launch: (args?: string[]) => Promise<HearthSession>
  readState: () => PersistedState
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function childEnv(dataDir: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string') {
      env[key] = value
    }
  }
  env.HEARTH_USER_DATA = dataDir
  env.HEARTH_E2E = '1'
  return env
}

/**
 * Quits through the real app quit path. A forced kill is recorded as a test
 * failure because Hearth's before-quit flush handshake must finish on its own.
 */
async function closeApp(app: ElectronApplication): Promise<void> {
  const child = app.process()
  if (child.exitCode !== null) {
    return
  }
  const exited = new Promise<void>((resolveExit) => {
    child.once('exit', () => resolveExit())
  })
  // Playwright's close() asks Electron to quit over CDP; the process exit event is
  // the ground truth, because before-quit may defer the actual quit until flushing.
  void app.close().catch(() => undefined)
  await Promise.race([exited, delay(8000)])
  if (child.exitCode === null) {
    try {
      child.kill()
    } catch {
      // The process may have exited between the check and the kill.
    }
    await Promise.race([exited, delay(3000)])
    throw new Error('Hearth did not exit within 8 seconds and had to be killed, so quitting cleanly was not verified.')
  }
}

export const test = base.extend<{ hearth: HearthHarness }>({
  hearth: async ({}, use) => {
    const dataDir = mkdtempSync(join(tmpdir(), 'hearth-e2e-'))
    const apps: ElectronApplication[] = []

    const launch = async (args: string[] = []): Promise<HearthSession> => {
      const app = await electron.launch({
        args: [PROJECT_ROOT, ...args],
        cwd: PROJECT_ROOT,
        env: childEnv(dataDir)
      })
      apps.push(app)
      const first = await app.firstWindow()
      return {
        app,
        first,
        close: async () => {
          const index = apps.indexOf(app)
          if (index >= 0) {
            apps.splice(index, 1)
          }
          await closeApp(app)
        }
      }
    }

    const harness: HearthHarness = {
      dataDir,
      launch,
      readState: () => readState(dataDir)
    }

    await use(harness)

    for (const app of apps.splice(0)) {
      await closeApp(app)
    }
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 })
  }
})

export { expect }

// ---------------------------------------------------------------------------
// Disk state
// ---------------------------------------------------------------------------

export function readState(dataDir: string): PersistedState {
  return JSON.parse(readFileSync(join(dataDir, 'notes.json'), 'utf8')) as PersistedState
}

export function noteByTitle(dataDir: string, title: string): PersistedNote | undefined {
  return readState(dataDir).notes.find((note) => note.title === title)
}

export async function waitForState(
  dataDir: string,
  predicate: (state: PersistedState) => boolean,
  message: string,
  timeout = 10_000
): Promise<PersistedState> {
  return poll(
    () => readState(dataDir),
    predicate,
    `notes.json: ${message}`,
    timeout
  )
}

// ---------------------------------------------------------------------------
// Generic polling
// ---------------------------------------------------------------------------

export async function poll<T>(
  read: () => Promise<T> | T,
  predicate: (value: T) => boolean,
  message: string,
  timeout = 10_000
): Promise<T> {
  const started = Date.now()
  let lastValue: T | undefined
  let lastError: unknown
  for (;;) {
    try {
      const value = await read()
      lastValue = value
      if (predicate(value)) {
        return value
      }
    } catch (error) {
      lastError = error
    }
    if (Date.now() - started > timeout) {
      const shown = lastValue === undefined ? 'undefined' : JSON.stringify(lastValue)
      const reason = lastError instanceof Error ? ` (last error: ${lastError.message})` : ''
      throw new Error(`Timed out after ${timeout}ms waiting for ${message}. Last value: ${shown}${reason}`)
    }
    await delay(80)
  }
}

// ---------------------------------------------------------------------------
// Page readiness
// ---------------------------------------------------------------------------

export async function waitForLibrary(page: Page, timeout = 20_000): Promise<void> {
  await page
    .locator('.library-root .note-card, .library-root .empty-nook, .library-root .floating-placeholder')
    .first()
    .waitFor({ timeout })
}

export async function waitForWorkspace(page: Page, timeout = 15_000): Promise<void> {
  await page.locator('.workspace .ws-title').waitFor({ timeout })
}

export async function waitForNoteWindow(page: Page, timeout = 20_000): Promise<void> {
  await page.locator('.fl-titlebar').waitFor({ timeout })
  await page.locator('.fl-editor .ProseMirror').waitFor({ timeout })
}

/** Starts waiting for a new window before running the action that opens it. */
export async function withNewWindow(app: ElectronApplication, action: () => Promise<void>): Promise<Page> {
  const [page] = await Promise.all([app.waitForEvent('window'), action()])
  return page
}

// ---------------------------------------------------------------------------
// Window state (main process)
// ---------------------------------------------------------------------------

export async function windowInfos(app: ElectronApplication): Promise<WindowInfo[]> {
  return app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((win) => ({
      id: win.webContents.id,
      title: win.getTitle(),
      visible: win.isVisible(),
      minimized: win.isMinimized(),
      alwaysOnTop: win.isAlwaysOnTop(),
      bounds: win.getBounds()
    }))
  )
}

export async function libraryWindowId(app: ElectronApplication): Promise<number> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((candidate) =>
      candidate.webContents.getURL().includes('window=library')
    )
    if (!win) {
      throw new Error('Library window not found.')
    }
    return win.webContents.id
  })
}

// ---------------------------------------------------------------------------
// OS cursor (drag-out test needs the real pointer outside the library window)
// ---------------------------------------------------------------------------

export function setPhysicalCursor(x: number, y: number): void {
  const px = Math.round(x)
  const py = Math.round(y)
  if (!Number.isFinite(px) || !Number.isFinite(py)) {
    throw new Error(`Cursor coordinates must be finite numbers, got (${x}, ${y}).`)
  }
  // PowerShell 5.1's -Command does not bind trailing arguments to $args, so the
  // validated integers are interpolated directly into the script.
  const script = `
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class HearthCursor {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SetCursorPos(int X, int Y);
}
'@
if (-not [HearthCursor]::SetCursorPos(${px}, ${py})) { exit 1 }
`
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
    timeout: 20_000
  })
}

export async function cursorPoint(app: ElectronApplication): Promise<{ x: number; y: number }> {
  return app.evaluate(({ screen }) => screen.getCursorScreenPoint())
}

/** Moves the real OS cursor to DIP coordinates, converting through the display layout. */
export async function moveCursorToDip(app: ElectronApplication, x: number, y: number): Promise<void> {
  const physical = await app.evaluate(
    ({ screen }, point) => {
      if (typeof screen.dipToScreenPoint === 'function') {
        const converted = screen.dipToScreenPoint(point)
        return { x: Math.round(converted.x), y: Math.round(converted.y) }
      }
      const scale = screen.getPrimaryDisplay().scaleFactor
      return { x: Math.round(point.x * scale), y: Math.round(point.y * scale) }
    },
    { x, y }
  )
  setPhysicalCursor(physical.x, physical.y)
  await poll(
    () => cursorPoint(app),
    (point) => Math.abs(point.x - x) <= 3 && Math.abs(point.y - y) <= 3,
    `OS cursor near (${x}, ${y})`,
    5000
  )
}
