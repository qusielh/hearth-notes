import { spawn } from 'node:child_process'
import { chmodSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import {
  PROJECT_ROOT,
  WELCOME_TITLE,
  cursorPoint,
  delay,
  expect,
  moveCursorToDip,
  poll,
  prewarmWindows,
  readState,
  test,
  waitForLibrary,
  waitForNoteWindow,
  waitForState,
  waitForWorkspace,
  windowInfos,
  withNewWindow,
  type HearthHarness
} from './hearth'

interface Session {
  app: ElectronApplication
  first: Page
  close: () => Promise<void>
}

async function launchLibrary(hearth: HearthHarness): Promise<Session> {
  const session = await hearth.launch()
  await waitForLibrary(session.first)
  await waitForWorkspace(session.first)
  return session
}

async function floatSelectedNote(app: ElectronApplication, page: Page): Promise<Page> {
  const notePage = await withNewWindow(app, () =>
    page.locator('.ws-actions button', { hasText: 'Float note' }).click()
  )
  await waitForNoteWindow(notePage)
  return notePage
}

/** Calls the native window close, which goes through main's close handlers. */
async function closeNative(app: ElectronApplication, target: 'library' | 'note'): Promise<void> {
  await app.evaluate(({ BrowserWindow }, kind) => {
    const win = BrowserWindow.getAllWindows().find((candidate) => {
      if ((candidate as unknown as Record<string, unknown>).__hearthPrewarm === true) {
        return false
      }
      return kind === 'library'
        ? candidate.webContents.getURL().includes('window=library')
        : candidate.webContents.getURL().includes('window=note')
    })
    if (!win) {
      throw new Error(`No ${kind} window to close.`)
    }
    win.close()
  }, target)
}

/**
 * Records any loading placeholder the library renders while a floating note is
 * returned. A successful return hands the fresh note to the library before the
 * floating window closes, so the workspace must appear without an
 * "Opening note…" flash or a reload round trip.
 */
async function watchReturnPlaceholders(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scope = window as unknown as {
      __hearthReturnPlaceholders?: string[]
      __hearthReturnObserver?: MutationObserver
    }
    const seen: string[] = []
    const record = (): void => {
      const card = document.querySelector('.placeholder-card[role="status"]')
      if (card) {
        seen.push(card.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      }
    }
    record()
    const observer = new MutationObserver(record)
    observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    scope.__hearthReturnPlaceholders = seen
    scope.__hearthReturnObserver = observer
  })
}

async function returnPlaceholders(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const scope = window as unknown as {
      __hearthReturnPlaceholders?: string[]
      __hearthReturnObserver?: MutationObserver
    }
    scope.__hearthReturnObserver?.disconnect()
    return scope.__hearthReturnPlaceholders ?? []
  })
}

/**
 * Presses a shortcut whose keydown closes the window. Playwright sends keydown
 * then keyup, so the page can vanish before keyup and reject the press; the
 * caller still asserts the window actually closed.
 */
async function pressClosingShortcut(page: Page, shortcut: string): Promise<void> {
  await page.keyboard.press(shortcut).catch(() => undefined)
}

/**
 * Synthetic drag session helpers. Chromium cannot be driven through a real
 * OS-level drag from Playwright, so the drag sequence is dispatched with a real
 * DataTransfer while main's detachFromDrag decision is still checked against a
 * cursor position. Under HEARTH_E2E=1 the harness supplies that position
 * through a virtual cursor in the main process instead of moving the real OS
 * pointer (see `currentCursorPoint` in src/main/index.ts).
 */
async function startDrag(card: Locator): Promise<void> {
  await card.evaluate((element) => {
    const scope = window as unknown as { __hearthDrag?: DataTransfer }
    const transfer = new DataTransfer()
    scope.__hearthDrag = transfer
    element.dispatchEvent(
      new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: transfer })
    )
  })
}

async function dispatchOnRoot(page: Page, type: 'dragover' | 'drop', clientX: number, clientY: number): Promise<void> {
  await page.evaluate(
    ({ eventType, x, y }) => {
      const scope = window as unknown as { __hearthDrag?: DataTransfer }
      const root = document.querySelector('.library-root')
      if (!scope.__hearthDrag || !root) {
        throw new Error('No drag session is open.')
      }
      root.dispatchEvent(
        new DragEvent(eventType, {
          bubbles: true,
          cancelable: true,
          dataTransfer: scope.__hearthDrag,
          clientX: x,
          clientY: y
        })
      )
    },
    { eventType: type, x: clientX, y: clientY }
  )
}

async function endDrag(card: Locator, clientX: number, clientY: number): Promise<void> {
  await card.evaluate(
    (element, point) => {
      const scope = window as unknown as { __hearthDrag?: DataTransfer }
      if (!scope.__hearthDrag) {
        throw new Error('No drag session is open.')
      }
      element.dispatchEvent(
        new DragEvent('dragend', {
          bubbles: true,
          cancelable: true,
          dataTransfer: scope.__hearthDrag,
          clientX: point.x,
          clientY: point.y
        })
      )
    },
    { x: clientX, y: clientY }
  )
}

test('floats a note, edits it in its own window, hides the library to the tray, and brings it back', async ({ hearth }) => {
  const { app, first: page } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const notePage = await floatSelectedNote(app, page)

  // Two native windows: the library and the note, titled after the note.
  await poll(
    async () => windowInfos(app),
    (wins) =>
      wins.length === 2 &&
      wins.some((win) => win.title === 'Hearth' && win.visible) &&
      wins.some((win) => win.title === `${WELCOME_TITLE} — Hearth` && win.visible && !win.alwaysOnTop),
    'library plus a visible floating note window titled after the note'
  )
  await expect.poll(() => notePage.title()).toBe(`${WELCOME_TITLE} — Hearth`)

  // Floating window identity and tone chrome.
  await expect(notePage.locator('body')).toHaveAttribute('data-tone', 'mist')
  await expect(notePage.locator('body')).toHaveAttribute('data-window', 'note')
  const flWindow = notePage.locator('.fl-window')
  await expect(flWindow).toHaveAttribute('data-tone', 'mist')
  await expect(flWindow).toHaveAttribute('data-outline', 'soft')
  await expect(notePage.locator('.fl-titlebar-label')).toHaveText('Floating note')
  await expect(notePage.locator('.fl-tone-label')).toHaveText('Mist · Soft')
  await expect(notePage.locator('.fl-title')).toHaveValue(WELCOME_TITLE)
  await expect(notePage.locator('.fl-pin')).toHaveAttribute('aria-pressed', 'false')
  await expect(notePage.locator('.fl-editor .ProseMirror h2').first()).toHaveText(WELCOME_TITLE)
  await expect(notePage.locator('.fl-footbar .save-status')).toHaveText('Saved')
  await expect(notePage.locator('.fl-footbar')).toContainText('words')

  // The library replaces its editor with a placeholder and marks the card floating.
  const placeholder = page.locator('.floating-placeholder')
  await expect(placeholder).toBeVisible()
  await expect(placeholder.locator('h2')).toHaveText(`“${WELCOME_TITLE}” is floating`)
  await expect(placeholder.getByRole('button', { name: 'Focus note window' })).toBeVisible()
  await expect(placeholder.getByRole('button', { name: 'Bring back to library' })).toBeVisible()
  await expect(page.locator('.workspace')).toHaveCount(0)
  const card = page.locator(`.note-card[data-note-id="${welcomeId}"]`)
  await expect(card).toHaveClass(/is-floating/)
  await expect(card.locator('.card-floating-label')).toHaveText('Floating')
  await expect(card.locator('.card-float')).toHaveAttribute('aria-label', `Focus floating window for ${WELCOME_TITLE}`)

  // Editing in the floating window updates the title, shelf, and disk.
  await notePage.locator('.fl-title').fill('Evening pages')
  const flEditor = notePage.locator('.fl-editor .ProseMirror')
  await flEditor.click()
  await notePage.keyboard.press('Control+End')
  await notePage.keyboard.press('Enter')
  await notePage.keyboard.type('A line written while floating.')
  const edited = await waitForState(
    hearth.dataDir,
    (state) => {
      const note = state.notes.find((item) => item.id === welcomeId)
      return !!note && note.title === 'Evening pages' && note.plainText.includes('A line written while floating.')
    },
    'floating edits saved'
  )
  expect(edited.notes.find((note) => note.id === welcomeId)!.plainText.startsWith(WELCOME_TITLE)).toBe(true)
  await expect(notePage.locator('.fl-footbar .save-status')).toHaveText('Saved')
  await expect(notePage.locator('.fl-title')).toHaveValue('Evening pages')
  await expect.poll(() => notePage.title()).toBe('Evening pages — Hearth')
  await poll(
    async () => windowInfos(app),
    (wins) => wins.some((win) => win.title === 'Evening pages — Hearth' && win.visible),
    'main window title follows the note title'
  )
  await expect(placeholder.locator('h2')).toHaveText('“Evening pages” is floating')
  await expect(card.locator('.card-title')).toHaveText('Evening pages')

  // Tone and outline can be changed from the floating window too.
  await notePage.locator('.fl-head button', { hasText: 'Customise' }).click()
  const flPopover = notePage.locator('.popover.appearance-popover')
  await expect(flPopover).toBeVisible()
  await flPopover.locator('button[aria-label="Tone: Sage"]').click()
  await flPopover.locator('button[aria-label="Outline: Double"]').click()
  await expect(notePage.locator('.fl-tone-label')).toHaveText('Sage · Double')
  await expect(flWindow).toHaveAttribute('data-tone', 'sage')
  await expect(flWindow).toHaveAttribute('data-outline', 'double')
  await expect(notePage.locator('body')).toHaveAttribute('data-tone', 'sage')
  await expect(card).toHaveAttribute('data-tone', 'sage')
  await expect(card).toHaveAttribute('data-outline', 'double')
  await flPopover.getByRole('button', { name: 'Done' }).click()
  await expect(notePage.locator('.popover.appearance-popover')).toHaveCount(0)
  await waitForState(
    hearth.dataDir,
    (state) => {
      const note = state.notes.find((item) => item.id === welcomeId)
      return note?.color === 'sage' && note.outline === 'double'
    },
    'floating tone and outline saved'
  )

  // Always-on-top is owned by main and persisted on the note.
  await notePage.locator('.fl-pin').click()
  await expect(notePage.locator('.fl-pin')).toHaveAttribute('aria-pressed', 'true')
  await expect(notePage.locator('.fl-pin')).toHaveAttribute('title', 'Always on top: on')
  await poll(
    async () => windowInfos(app),
    (wins) => wins.some((win) => win.title === 'Evening pages — Hearth' && win.alwaysOnTop),
    'floating note window set always on top'
  )
  await waitForState(
    hearth.dataDir,
    (state) => state.notes.find((item) => item.id === welcomeId)?.alwaysOnTop === true,
    'alwaysOnTop saved'
  )

  // Closing the library hides it to the tray instead of quitting; the floating note stays usable.
  await closeNative(app, 'library')
  await poll(
    async () => windowInfos(app),
    (wins) => {
      const library = wins.find((win) => win.title === 'Hearth')
      const note = wins.find((win) => win.title === 'Evening pages — Hearth')
      return !!library && !library.visible && !!note && note.visible
    },
    'library hidden while the floating note remains visible'
  )
  await waitForState(hearth.dataDir, (state) => state.settings.trayHintShown === true, 'tray hint recorded')
  await flEditor.click()
  await notePage.keyboard.press('Control+End')
  await notePage.keyboard.type(' Still writing while hidden.')
  await waitForState(
    hearth.dataDir,
    (state) => (state.notes.find((item) => item.id === welcomeId)?.plainText ?? '').includes('Still writing while hidden.'),
    'floating edit saved while the library is hidden'
  )
  await expect(notePage.locator('.fl-footbar .save-status')).toHaveText('Saved')
  expect((await windowInfos(app)).length).toBe(2)

  // The floating window's Open library button restores the hidden library window.
  await notePage.locator('.fl-open-library').click()
  await poll(
    async () => windowInfos(app),
    (wins) =>
      wins.length === 2 &&
      wins.some((win) => win.title === 'Hearth' && win.visible) &&
      wins.some((win) => win.title === 'Evening pages — Hearth' && win.visible),
    'library visible again from the floating note'
  )
  await expect(placeholder).toBeVisible()

  // Bringing the note back closes the floating window and rebuilds the library editor from disk.
  await watchReturnPlaceholders(page)
  await placeholder.getByRole('button', { name: 'Bring back to library' }).click()
  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 1 && wins[0].title === 'Hearth',
    'floating window closed after Bring back to library'
  )
  await expect(page.locator('.workspace .ws-title')).toHaveValue('Evening pages')
  expect(await returnPlaceholders(page)).toEqual([])
  await expect(page.locator('section.workspace')).toHaveAttribute('data-tone', 'sage')
  await expect(page.locator('.ws-well')).toHaveAttribute('data-outline', 'double')
  const libraryEditor = page.locator('.workspace .ws-editor .ProseMirror')
  await expect(libraryEditor).toContainText('A line written while floating.')
  await expect(libraryEditor).toContainText('Still writing while hidden.')
  await expect(card).not.toHaveClass(/is-floating/)
  await expect(card.locator('.card-floating-label')).toHaveCount(0)
  await expect(card.locator('.card-title')).toHaveText('Evening pages')

  // Floating it again restores always-on-top and the saved tone on the new window.
  const again = await floatSelectedNote(app, page)
  await poll(
    async () => windowInfos(app),
    (wins) => wins.some((win) => win.title === 'Evening pages — Hearth' && win.visible && win.alwaysOnTop),
    'always-on-top restored on the re-floated window'
  )
  await expect(again.locator('.fl-pin')).toHaveAttribute('aria-pressed', 'true')
  await expect(again.locator('.fl-tone-label')).toHaveText('Sage · Double')
  await expect(again.locator('.fl-editor .ProseMirror')).toContainText('Still writing while hidden.')
})

test('floats from the shelf card, focuses a minimized note, and returns it from the note menu', async ({ hearth }) => {
  const { app, first: page } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const card = page.locator(`.note-card[data-note-id="${welcomeId}"]`)

  const notePage = await withNewWindow(app, () => card.locator('.card-float').click())
  await waitForNoteWindow(notePage)
  await expect(notePage.locator('.fl-title')).toHaveValue(WELCOME_TITLE)
  await expect(notePage.locator('.fl-tone-label')).toHaveText('Mist · Soft')
  await expect(page.locator('.floating-placeholder')).toBeVisible()
  await poll(async () => windowInfos(app), (wins) => wins.length === 2, 'two windows after floating from the shelf card')

  // The card's float button now focuses the existing window instead of opening a duplicate.
  await expect(card.locator('.card-float')).toHaveAttribute('aria-label', `Focus floating window for ${WELCOME_TITLE}`)
  await card.locator('.card-float').click()
  await delay(500)
  expect((await windowInfos(app)).length).toBe(2)

  // Minimize the floating window, then restore it from the library placeholder.
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find(
      (candidate) =>
        (candidate as unknown as Record<string, unknown>).__hearthPrewarm !== true &&
        candidate.webContents.getURL().includes('window=note')
    )
    win?.minimize()
  })
  await poll(
    async () => windowInfos(app),
    (wins) => wins.some((win) => win.title === `${WELCOME_TITLE} — Hearth` && win.minimized),
    'floating note minimized'
  )
  await page.locator('.floating-placeholder').getByRole('button', { name: 'Focus note window' }).click()
  await poll(
    async () => windowInfos(app),
    (wins) => wins.some((win) => win.title === `${WELCOME_TITLE} — Hearth` && win.visible && !win.minimized),
    'floating note restored by Focus note window'
  )

  // The floating window's Note actions menu returns it to the library.
  await notePage.locator('.fl-titlebar-actions button[aria-label="Note actions"]').click()
  const menu = notePage.locator('.menu[role="menu"]')
  await expect(menu.getByRole('menuitem', { name: 'Open Hearth' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Bring note back to library' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Delete note' })).toBeVisible()
  await watchReturnPlaceholders(page)
  await menu.getByRole('menuitem', { name: 'Bring note back to library' }).click()
  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 1 && wins[0].title === 'Hearth',
    'floating window closed after Bring note back to library'
  )
  await expect(page.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  expect(await returnPlaceholders(page)).toEqual([])
  await expect(card).not.toHaveClass(/is-floating/)
  await expect(card.locator('.card-floating-label')).toHaveCount(0)
  await expect(page.locator('.floating-placeholder')).toHaveCount(0)
  await expect.poll(() => notePage.isClosed()).toBe(true)
})

test('floats a card only when the drag is released with the cursor outside the library', async ({ hearth }) => {
  const { app, first: page } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const card = page.locator(`.note-card[data-note-id="${welcomeId}"]`)

  // Park the library at a known spot and compute DIP points inside and outside it.
  const placement = await app.evaluate(({ screen }) => {
    const area = screen.getPrimaryDisplay().workArea
    return { x: area.x + 8, y: area.y + 8, width: 940, height: 620, area }
  })
  await app.evaluate(({ BrowserWindow }, bounds) => {
    const win = BrowserWindow.getAllWindows().find((candidate) =>
      candidate.webContents.getURL().includes('window=library')
    )
    if (!win) {
      throw new Error('Library window not found.')
    }
    win.setBounds({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height })
    win.focus()
  }, placement)
  await poll(
    async () => windowInfos(app),
    (wins) =>
      wins.some(
        (win) =>
          win.bounds.x === placement.x &&
          win.bounds.y === placement.y &&
          win.bounds.width === placement.width &&
          win.bounds.height === placement.height
      ),
    'library window placed at the test bounds'
  )

  const inside = { x: placement.x + 180, y: placement.y + 240 }
  const rightSpace = placement.area.x + placement.area.width - (placement.x + placement.width)
  const belowSpace = placement.area.y + placement.area.height - (placement.y + placement.height)
  let outside: { x: number; y: number }
  if (rightSpace >= 80) {
    outside = { x: placement.x + placement.width + Math.floor(rightSpace / 2), y: placement.y + 300 }
  } else if (belowSpace >= 80) {
    outside = { x: placement.x + 300, y: placement.y + placement.height + Math.floor(belowSpace / 2) }
  } else {
    throw new Error('The primary display is too small to place the cursor outside the library window.')
  }
  const viewportWidth = await page.evaluate(() => window.innerWidth)
  const hint = page.locator('.drag-hint')

  // 1. Dragging with the cursor inside and releasing inside does nothing.
  await moveCursorToDip(app, inside.x, inside.y)
  await startDrag(card)
  await expect(hint).toBeVisible()
  await expect(hint).toHaveText('Drop outside Hearth to float this note')
  await expect(hint).not.toHaveClass(/is-outside/)
  await expect(page.locator('.library-root')).toHaveAttribute('data-dragging', 'true')
  await expect(card).toHaveClass(/is-dragging/)
  // The dragstart prewarms one hidden shell; dropping inside cancels it.
  const warming = await poll(
    () => prewarmWindows(app),
    (wins) => wins.length === 1,
    'hidden prewarm shell created at dragstart'
  )
  expect(warming[0].visible).toBe(false)
  await dispatchOnRoot(page, 'dragover', 180, 240)
  await expect(hint).not.toHaveClass(/is-outside/)
  await dispatchOnRoot(page, 'drop', 180, 240)
  await endDrag(card, 180, 240)
  await expect(hint).toHaveCount(0)
  await expect(page.locator('.library-root')).not.toHaveAttribute('data-dragging', 'true')
  await poll(
    () => prewarmWindows(app),
    (wins) => wins.length === 0,
    'prewarm shell cancelled after an inside drop'
  )
  await delay(800)
  expect((await windowInfos(app)).length).toBe(1)
  expect(readState(hearth.dataDir).notes[0].bounds).toBeUndefined()
  await expect(page.locator('.toast')).toHaveCount(0)
  await expect(page.locator('.floating-placeholder')).toHaveCount(0)

  // 2. Dragging with the cursor outside and releasing floats the note.
  await moveCursorToDip(app, outside.x, outside.y)
  const cursor = await cursorPoint(app)
  expect(Math.abs(cursor.x - outside.x)).toBeLessThanOrEqual(3)
  expect(Math.abs(cursor.y - outside.y)).toBeLessThanOrEqual(3)

  // Register before dragstart: creating the hidden prewarm shell emits the
  // window event, and promotion reuses that same page.
  const nextWindow = app.waitForEvent('window')
  await startDrag(card)
  await poll(
    () => prewarmWindows(app),
    (wins) => wins.length === 1 && wins[0].visible === false,
    'hidden prewarm shell created at dragstart outside'
  )
  await expect(hint).toBeVisible()
  // The pointer dragging past the window edge switches the hint to the release state.
  await dispatchOnRoot(page, 'dragover', viewportWidth + 40, 300)
  await expect(hint).toHaveClass(/is-outside/)
  await expect(hint).toHaveText('Release to float this note')

  await endDrag(card, viewportWidth + 40, 300)
  const notePage = await nextWindow
  await waitForNoteWindow(notePage)
  await poll(
    () => prewarmWindows(app),
    (wins) => wins.length === 0,
    'promoted prewarm shell no longer marked hidden'
  )
  await expect(notePage.locator('.fl-title')).toHaveValue(WELCOME_TITLE)
  await expect(notePage.locator('.fl-tone-label')).toHaveText('Mist · Soft')
  await expect(notePage.locator('.fl-editor .ProseMirror h2').first()).toHaveText(WELCOME_TITLE)

  await expect(page.locator('.toast-title', { hasText: 'Note floated' })).toBeVisible()
  await expect(page.locator('.toast-desc', { hasText: 'It now lives in its own window.' })).toBeVisible()
  await expect(page.locator('.floating-placeholder h2')).toHaveText(`“${WELCOME_TITLE}” is floating`)
  await expect(card).toHaveClass(/is-floating/)
  await expect(page.locator('.drag-hint')).toHaveCount(0)
  await expect(page.locator('.library-root')).not.toHaveAttribute('data-dragging', 'true')

  const infos = await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 2 && wins.some((win) => win.title === `${WELCOME_TITLE} — Hearth` && win.visible),
    'floating note window created by the outside drag'
  )
  const noteInfo = infos.find((win) => win.title === `${WELCOME_TITLE} — Hearth`)!
  expect(noteInfo.bounds.x).toBeGreaterThanOrEqual(placement.area.x)
  expect(noteInfo.bounds.y).toBeGreaterThanOrEqual(placement.area.y)
  expect(noteInfo.bounds.x + noteInfo.bounds.width).toBeLessThanOrEqual(placement.area.x + placement.area.width)
  expect(noteInfo.bounds.y + noteInfo.bounds.height).toBeLessThanOrEqual(placement.area.y + placement.area.height)
})

test('Ctrl+W flushes the latest typing before closing a floating note', async ({ hearth }) => {
  const { app, first: page } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const notePage = await floatSelectedNote(app, page)

  const flEditor = notePage.locator('.fl-editor .ProseMirror')
  await flEditor.click()
  await notePage.keyboard.press('Control+End')
  await notePage.keyboard.type('Closing thought kept on disk.')
  // No debounce wait: Ctrl+W itself must flush the draft before the window closes.
  await pressClosingShortcut(notePage, 'Control+W')

  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 1 && wins[0].title === 'Hearth',
    'Ctrl+W closed the floating window'
  )
  await waitForState(
    hearth.dataDir,
    (state) => (state.notes.find((note) => note.id === welcomeId)?.plainText ?? '').includes('Closing thought kept on disk.'),
    'Ctrl+W flushed the draft to disk'
  )
  // The library workspace returns with the freshly saved content.
  await expect(page.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  await expect(page.locator('.workspace .ws-editor .ProseMirror')).toContainText('Closing thought kept on disk.')
  await expect(page.locator('.floating-placeholder')).toHaveCount(0)
  await expect(page.locator('.workspace .ws-meta .save-status')).toHaveText('Saved')
})

test('--note=<id> opens only that floating note, and the library can be opened from it', async ({ hearth }) => {
  const seed = await hearth.launch()
  await waitForLibrary(seed.first)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  await seed.close()

  const { app, first } = await hearth.launch([`--note=${welcomeId}`])
  await waitForNoteWindow(first)
  const only = await windowInfos(app)
  expect(only).toHaveLength(1)
  expect(only[0].title).toBe(`${WELCOME_TITLE} — Hearth`)
  await expect(first.locator('.fl-title')).toHaveValue(WELCOME_TITLE)
  await expect(first.locator('.fl-editor .ProseMirror h2').first()).toHaveText(WELCOME_TITLE)
  await expect(first.locator('.fl-open-library')).toBeVisible()

  const nextWindow = app.waitForEvent('window')
  await first.locator('.fl-open-library').click()
  const library = await nextWindow
  await waitForLibrary(library)
  await expect(library.locator('.floating-placeholder h2')).toHaveText(`“${WELCOME_TITLE}” is floating`)
  await poll(async () => windowInfos(app), (wins) => wins.length === 2, 'library opened beside the floating note')
})

test('--new-note opens an untitled floating note and Ctrl+N starts another', async ({ hearth }) => {
  const { app, first } = await hearth.launch(['--new-note'])
  await waitForNoteWindow(first)

  expect((await windowInfos(app)).map((win) => win.title)).toEqual(['Untitled note — Hearth'])
  await expect(first.locator('.fl-title')).toHaveValue('')
  await expect(first.locator('.fl-title')).toHaveAttribute('placeholder', 'Untitled note')
  await expect(first.locator('.fl-tone-label')).toHaveText('Rosewood · Soft')
  const created = readState(hearth.dataDir).notes
  expect(created).toHaveLength(2)
  const fresh = created.find((note) => note.title === '')!
  expect(fresh.color).toBe('rose')
  expect(fresh.outline).toBe('soft')
  expect(fresh.pinned).toBe(false)

  // Typing and renaming save like any note, and the window title follows.
  const flEditor = first.locator('.fl-editor .ProseMirror')
  await flEditor.click()
  await first.keyboard.type('A thought that stays close by.')
  await first.locator('.fl-title').fill('Quick thought')
  await waitForState(
    hearth.dataDir,
    (state) => {
      const note = state.notes.find((item) => item.title === 'Quick thought')
      return !!note && note.plainText.includes('A thought that stays close by.')
    },
    'first floating note saved'
  )
  await expect(first.locator('.fl-footbar .save-status')).toHaveText('Saved')
  await expect(first.locator('.fl-footbar')).toContainText('6 words')
  await expect.poll(() => first.title()).toBe('Quick thought — Hearth')
  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 1 && wins[0].title === 'Quick thought — Hearth',
    'single floating window titled after the note'
  )

  // Ctrl+N in a floating note creates another floating note window.
  const second = await withNewWindow(app, () => first.keyboard.press('Control+N'))
  await waitForNoteWindow(second)
  await expect(second.locator('.fl-title')).toHaveValue('')
  await poll(async () => windowInfos(app), (wins) => wins.length === 2, 'second floating note window opened')
  const after = readState(hearth.dataDir)
  expect(after.notes).toHaveLength(3)
  const secondNote = after.notes.filter((note) => note.title === '').pop()!
  expect(secondNote.color).toBe('sage')
  await expect(second.locator('.fl-tone-label')).toHaveText('Sage · Soft')

  // Ctrl+W closes each window; with none left Hearth stays alive in the tray.
  await pressClosingShortcut(second, 'Control+W')
  await poll(async () => windowInfos(app), (wins) => wins.length === 1, 'second floating window closed')
  await expect.poll(() => second.isClosed()).toBe(true)
  await pressClosingShortcut(first, 'Control+W')
  await poll(async () => windowInfos(app), (wins) => wins.length === 0, 'first floating window closed')
  await expect.poll(() => first.isClosed()).toBe(true)
  await delay(300)
  expect((await windowInfos(app)).length).toBe(0)
})

test('an unknown --note id falls back to the library', async ({ hearth }) => {
  const { app, first } = await hearth.launch(['--note=00000000-0000-4000-8000-000000000000'])
  await waitForLibrary(first)
  await waitForWorkspace(first)
  await expect(first.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  const wins = await windowInfos(app)
  expect(wins).toHaveLength(1)
  expect(wins[0].title).toBe('Hearth')
})

test('a second launch hands its arguments to the running instance', async ({ hearth }) => {
  const { app, first } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const electronExe = require('electron') as unknown as string

  const nextWindow = app.waitForEvent('window')
  const child = spawn(electronExe, [PROJECT_ROOT, `--note=${welcomeId}`], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, HEARTH_USER_DATA: hearth.dataDir, HEARTH_E2E: '1' },
    stdio: 'ignore',
    windowsHide: true
  })
  const exitCode = await new Promise<number | null>((resolveExit, rejectExit) => {
    const timer = setTimeout(() => {
      child.kill()
      rejectExit(new Error('The second Hearth instance did not exit.'))
    }, 15_000)
    child.once('exit', (code) => {
      clearTimeout(timer)
      resolveExit(code)
    })
    child.once('error', (error) => {
      clearTimeout(timer)
      rejectExit(error)
    })
  })
  expect(exitCode).toBe(0)

  const notePage = await nextWindow
  await waitForNoteWindow(notePage)
  await expect(notePage.locator('.fl-title')).toHaveValue(WELCOME_TITLE)
  await expect(first.locator('.floating-placeholder h2')).toHaveText(`“${WELCOME_TITLE}” is floating`)
  await poll(async () => windowInfos(app), (wins) => wins.length === 2, 'running instance opened the requested note window')
})

test('deleting a floating note closes its window and leaves an empty shelf that is not re-seeded', async ({ hearth }) => {
  const { app, first: page } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const notePage = await floatSelectedNote(app, page)
  await expect(page.locator('.floating-placeholder')).toBeVisible()

  await notePage.locator('.fl-titlebar-actions button[aria-label="Note actions"]').click()
  await notePage.locator('.menu[role="menu"]').getByRole('menuitem', { name: 'Delete note' }).click()
  const confirm = notePage.locator('dialog.confirm-dialog[open]')
  await expect(confirm.locator('.modal-title')).toHaveText('Delete this note?')
  await expect(confirm.locator('.modal-copy')).toContainText(`“${WELCOME_TITLE}”`)
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await confirm.locator('.btn-danger').click()

  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 1 && wins[0].title === 'Hearth',
    'floating note window closed after its note was deleted'
  )
  await expect.poll(() => notePage.isClosed()).toBe(true)
  await waitForState(hearth.dataDir, (state) => state.notes.length === 0, 'deleted note removed from disk')

  await expect(page.locator('.empty-nook')).toBeVisible()
  await expect(page.locator('.empty-nook h2')).toHaveText('No notes yet')
  await expect(page.locator('.shelf-empty-title')).toHaveText('No notes yet')
  await expect(page.locator('.floating-placeholder')).toHaveCount(0)
  await expect(page.locator('.note-card')).toHaveCount(0)
  const state = readState(hearth.dataDir)
  expect(state.settings.seeded).toBe(true)
  expect(state.settings.lastSelectedNoteId).toBeNull()
  expect(state.notes.some((note) => note.id === welcomeId)).toBe(false)
})

test("a failed save keeps a floating note open until the notebook is writable again", async ({ hearth }) => {
  const { app, first: page } = await launchLibrary(hearth)
  const welcomeId = readState(hearth.dataDir).notes[0].id
  const notePage = await floatSelectedNote(app, page)
  const flEditor = notePage.locator('.fl-editor .ProseMirror')
  await flEditor.click()
  await notePage.keyboard.press('Control+End')

  const dataFile = join(hearth.dataDir, 'notes.json')
  chmodSync(dataFile, 0o444)
  await notePage.keyboard.type('Words that cannot land yet.')
  // The status pill also holds the Retry button, so match its label as a substring.
  await expect(notePage.locator('.fl-footbar .save-status')).toContainText("Couldn't save", { timeout: 15_000 })
  await expect(notePage.locator('.fl-footbar .save-retry')).toHaveText('Retry')

  // 1. A native close is refused while the draft cannot be saved.
  await closeNative(app, 'note')
  await delay(800)
  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 2 && wins.some((win) => win.title === `${WELCOME_TITLE} — Hearth`),
    'floating note survives a native close while its save is failing'
  )
  await expect(notePage.locator('.fl-footbar .save-status')).toContainText("Couldn't save")

  // 2. The library's Bring back to library is refused and leaves the floating window open.
  await page.locator('.floating-placeholder').getByRole('button', { name: 'Bring back to library' }).click()
  await expect(page.locator('.toast-error .toast-title', { hasText: 'This note is still floating' })).toBeVisible()
  await expect(page.locator('.toast-error .toast-desc')).toContainText(
    'This note could not be saved, so its window is still open.'
  )
  await delay(300)
  expect((await windowInfos(app)).length).toBe(2)
  await expect(page.locator('.floating-placeholder')).toBeVisible()
  await expect(page.locator('.workspace')).toHaveCount(0)

  // 3. The floating window's own Bring note back to library is refused too.
  await notePage.locator('.fl-titlebar-actions button[aria-label="Note actions"]').click()
  await notePage.locator('.menu[role="menu"]').getByRole('menuitem', { name: 'Bring note back to library' }).click()
  await expect(
    notePage.locator('.toast-error .toast-title', { hasText: 'This note still has unsaved changes' })
  ).toBeVisible()
  expect((await windowInfos(app)).length).toBe(2)

  // 4. Once the notebook is writable, a new edit plus a native close flushes everything and closes.
  await flEditor.click()
  chmodSync(dataFile, 0o666)
  await notePage.keyboard.press('Control+End')
  await notePage.keyboard.insertText(' And now they are safe.')
  await closeNative(app, 'note')
  await poll(
    async () => windowInfos(app),
    (wins) => wins.length === 1 && wins[0].title === 'Hearth',
    'floating window closes after the notebook becomes writable'
  )
  await waitForState(
    hearth.dataDir,
    (state) => {
      const note = state.notes.find((item) => item.id === welcomeId)
      return !!note && note.plainText.includes('Words that cannot land yet. And now they are safe.')
    },
    'both the previously blocked text and the new edit are on disk'
  )
  // The library shows the freshly saved note, not its stale pre-float copy.
  await expect(page.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  await expect(page.locator('.workspace .ws-editor .ProseMirror')).toContainText(
    'Words that cannot land yet. And now they are safe.'
  )
  await expect(page.locator('.workspace .ws-meta .save-status')).toHaveText('Saved')
  await expect(page.locator('.floating-placeholder')).toHaveCount(0)
  expect(existsSync(dataFile)).toBe(true)
})
