import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import type { Locator, Page } from '@playwright/test'
import {
  WELCOME_TITLE,
  expect,
  noteByTitle,
  readState,
  test,
  waitForLibrary,
  waitForState,
  waitForWorkspace,
  windowInfos,
  type PersistedState
} from './hearth'

const workspaceEditor = (page: Page): Locator => page.locator('.workspace .ws-editor .ProseMirror')

const toolbarButton = (page: Page, label: string): Locator =>
  page.locator(`.workspace .toolbar .tool-btn[aria-label="${label}"]`)

const cardWithText = (page: Page, text: string): Locator =>
  page.locator('.note-card').filter({ hasText: text })

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${what}, but it was missing.`)
  }
  return value
}

async function createNoteFromLibrary(page: Page): Promise<void> {
  await page.locator('.new-note-btn').click()
  const title = page.locator('.workspace .ws-title')
  await expect(title).toHaveValue('')
  await expect(title).toBeFocused()
}

function testPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 240, g: 150, b: 80 } }
  })
    .png()
    .toBuffer()
}

test('fresh start seeds the welcome note and renders the sandboxed library shell', async ({ hearth }) => {
  const { app, first: page } = await hearth.launch()
  await waitForLibrary(page)
  await waitForWorkspace(page)

  // Library chrome
  await expect(page.locator('.brand-name')).toHaveText('Hearth')
  await expect(page.locator('.brand-sub')).toHaveCount(0)
  const search = page.locator('input.search-input')
  await expect(search).toHaveAttribute('placeholder', 'Search notes and text')
  await expect(search).toHaveAttribute('aria-label', 'Search notes')
  await expect(page.locator('.new-note-btn')).toContainText('New note')
  await expect(page.locator('.new-note-btn .kbd')).toHaveText('Ctrl N')
  await expect(page.locator('.shelf-hint')).toHaveText('Drag a card out to float it')
  const chips = page.locator('.filter-chip')
  await expect(chips).toHaveCount(2)
  await expect(chips.nth(0)).toContainText('All')
  await expect(chips.nth(0).locator('.chip-count')).toHaveText('1')
  await expect(chips.nth(1)).toContainText('Pinned')
  await expect(chips.nth(1).locator('.chip-count')).toHaveText('1')

  // The welcome note is selected, pinned, and rendered in the workspace
  const card = page.locator('.note-card')
  await expect(card).toHaveCount(1)
  await expect(card).toHaveClass(/is-selected/)
  await expect(card.locator('.card-title')).toHaveText(WELCOME_TITLE)
  await expect(card.locator('.card-excerpt')).toContainText('Welcome to Hearth')
  await expect(card.locator('.card-badge[title="Pinned"]')).toHaveCount(1)
  await expect(card.locator('.card-floating-label')).toHaveCount(0)
  await expect(page.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  await expect(page.locator('section.workspace')).toHaveAttribute('data-tone', 'mist')
  await expect(page.locator('.ws-well')).toHaveAttribute('data-tone', 'mist')
  await expect(page.locator('.ws-well')).toHaveAttribute('data-outline', 'soft')
  await expect(page.locator('.ws-actions button[aria-label="Unpin note"]')).toBeVisible()
  await expect(page.locator('.ws-meta .save-status')).toHaveText('Saved')

  const body = workspaceEditor(page)
  await expect(body.locator('h2').first()).toHaveText(WELCOME_TITLE)
  await expect(body.locator('mark')).toContainText('Highlight a thought')
  await expect(body.locator('span[data-outline="true"]')).toHaveText('outline')
  await expect(body.locator('ul li')).toHaveCount(4)
  await expect(body.locator('blockquote')).toContainText('Every note can have its own colour')
  await expect(body).toContainText('Ctrl + K')
  await expect(body).toContainText('Ctrl + F')

  // Disk truth
  const state = hearth.readState()
  expect(state.version).toBe(1)
  expect(state.notes).toHaveLength(1)
  expect(state.settings.seeded).toBe(true)
  const note = state.notes[0]
  expect(note.title).toBe(WELCOME_TITLE)
  expect(note.content.startsWith(`<h2>${WELCOME_TITLE}</h2>`)).toBe(true)
  expect(note.color).toBe('mist')
  expect(note.outline).toBe('soft')
  expect(note.pinned).toBe(true)
  expect(note.alwaysOnTop).toBe(false)
  expect(note.plainText).toContain('Ctrl + K')
  const wordCount = note.plainText.trim().split(/\s+/).length
  await expect(page.locator('.workspace .ws-meta')).toContainText(`${wordCount} words`)
  // The word count appears once, in the workspace metadata row.
  await expect(page.locator('.ws-well-foot')).toHaveCount(0)

  // One native window, with the product title
  const infos = await windowInfos(app)
  expect(infos).toHaveLength(1)
  expect(infos[0].title).toBe('Hearth')
  expect(infos[0].visible).toBe(true)

  // Production CSP is present in the built HTML, and the renderer has no Node access
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
  expect(csp).toBeTruthy()
  expect(csp).toContain("default-src 'self'")
  expect(csp).toContain("script-src 'self'")
  expect(csp).toContain("object-src 'none'")
  expect(csp).toContain("frame-src 'none'")
  expect(csp).not.toContain('unsafe-eval')
  const globals = await page.evaluate(() => {
    const scope = window as unknown as Record<string, unknown>
    return {
      require: typeof scope.require,
      process: typeof scope.process,
      hearth: typeof window.hearth,
      frozen: Object.isFrozen(window.hearth)
    }
  })
  expect(globals).toEqual({ require: 'undefined', process: 'undefined', hearth: 'object', frozen: true })
})

test('About Hearth shows the version and the exact data folder', async ({ hearth }) => {
  const { first: page } = await hearth.launch()
  await waitForLibrary(page)
  await page.locator('button[aria-label="About Hearth"]').click()
  const dialog = page.locator('dialog.about-dialog[open]')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.modal-title')).toHaveText('Hearth')
  await expect(dialog.locator('.about-version')).toHaveText('Version 0.1.0')
  await expect(dialog.locator('.about-path-value')).toHaveText(hearth.dataDir)
  await expect(dialog).toContainText('no account, no telemetry')
  const close = dialog.getByRole('button', { name: 'Close' })
  await expect(close).toBeFocused()
  await close.click()
  await expect(page.locator('dialog.about-dialog[open]')).toHaveCount(0)
})

test('creates a note, saves formatting and rich marks to disk, and updates the shelf card', async ({ hearth }) => {
  const { first: page } = await hearth.launch()
  await waitForLibrary(page)
  await waitForWorkspace(page)

  await createNoteFromLibrary(page)
  const title = page.locator('.workspace .ws-title')
  await title.fill('Tulip morning')
  const body = workspaceEditor(page)
  await body.click()

  // Paragraph with a bold phrase
  await page.keyboard.type('Slow ')
  await toolbarButton(page, 'Bold').click()
  await page.keyboard.type('morning')
  await toolbarButton(page, 'Bold').click()
  await page.keyboard.type(' light')
  await page.keyboard.press('Enter')

  // Heading 2 through the block style menu
  await toolbarButton(page, 'Block style').click()
  await page.getByRole('menuitemradio', { name: 'Heading 2' }).click()
  await page.keyboard.type('Garden list')
  await page.keyboard.press('Enter')

  // Bullet list with two items, then back to a paragraph
  await toolbarButton(page, 'Bullet list').click()
  await page.keyboard.type('Tulips in the east bed')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Water the fern')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')

  // Text colour, cleared again before the next words
  await page.keyboard.type('Look at ')
  await toolbarButton(page, 'Text colour').click()
  await page.locator('.popover[aria-label="Text colour"] button[aria-label="Text colour: Rose"]').click()
  await page.keyboard.type('rose petals')
  await toolbarButton(page, 'Text colour').click()
  await page.locator('.popover[aria-label="Text colour"] .palette-reset').click()
  await page.keyboard.type(' and ')

  // Highlight handled by the highlighter shortcut
  await toolbarButton(page, 'Highlight').click()
  await page.locator('.popover[aria-label="Highlight colour"] button[aria-label="Highlight: Sage"]').click()
  await page.keyboard.type('sage leaves')
  await toolbarButton(page, 'Highlight').click()
  await page.locator('.popover[aria-label="Highlight colour"] .palette-reset').click()
  await page.keyboard.type(' today')
  await page.keyboard.press('Enter')

  // Outlined text mark
  await toolbarButton(page, 'Outline text').click()
  await page.keyboard.type('outlined thought')

  const state = await waitForState(
    hearth.dataDir,
    (candidate) => {
      const tulip = candidate.notes.find((note) => note.title === 'Tulip morning')
      return !!tulip && tulip.content.includes('outlined thought')
    },
    'formatted note saved'
  )
  const tulip = must(state.notes.find((note) => note.title === 'Tulip morning'), 'the saved tulip note')
  expect(tulip.id).not.toBe(must(state.notes.find((note) => note.title === WELCOME_TITLE), 'the welcome note').id)

  // Stored HTML carries every mark with the right boundaries
  expect(tulip.content).toContain('<p>Slow <strong>morning</strong> light</p>')
  expect(tulip.content).toContain('<h2>Garden list</h2>')
  expect(tulip.content).toContain('<ul>')
  expect(tulip.content).toContain('<li><p>Tulips in the east bed</p></li>')
  expect(tulip.content).toContain('<li><p>Water the fern</p></li>')
  // The DOM serialises inline CSS in normalised form: hex colours become rgb()
  // with a trailing semicolon. Resetting a colour drops the whole textStyle
  // mark, so no empty <span> wrappers trail into the following text.
  expect(tulip.content).toContain('<span style="color: rgb(240, 163, 173);">rose petals</span>')
  expect(tulip.content).toMatch(/<mark[^>]*data-color="rgba\(169, 211, 174, 0\.3\)"[^>]*>sage leaves<\/mark>/)
  expect(tulip.content).toContain('rose petals</span> and <mark')
  expect(tulip.content).toContain('sage leaves</mark> today</p>')
  expect(tulip.content).toContain('<span data-outline="true">outlined thought</span>')
  expect(tulip.content).not.toContain('<span> and')

  // plainText and metadata. Tiptap's getText() inserts the block separator on
  // entering each block node, so the list container and its items add extra
  // separators before the list text, and the editor's trailing empty paragraph
  // leaves one at the end. Excerpts and word counts collapse whitespace and
  // search is substring-based, so the extra breaks are harmless.
  const expectedPlainText = [
    'Slow morning light',
    'Garden list',
    '',
    '',
    'Tulips in the east bed',
    '',
    'Water the fern',
    'Look at rose petals and sage leaves today',
    'outlined thought',
    ''
  ].join('\n\n')
  expect(tulip.plainText).toBe(expectedPlainText)
  expect(tulip.color).toBe('rose')
  expect(tulip.outline).toBe('soft')
  expect(tulip.pinned).toBe(false)

  // Workspace reflects the saved state
  await expect(page.locator('.workspace .ws-meta .save-status')).toHaveText('Saved')
  await expect(page.locator('.workspace .ws-meta')).toContainText('23 words')
  await expect(page.locator('.ws-well-foot')).toHaveCount(0)
  await expect(workspaceEditor(page).locator('strong')).toHaveText('morning')
  await expect(workspaceEditor(page).locator('a')).toHaveCount(0)

  // Shelf card: selected, with collapsed excerpt; the pinned welcome stays first
  const cards = page.locator('.note-card')
  await expect(cards).toHaveCount(2)
  await expect(cards.nth(0).locator('.card-title')).toHaveText(WELCOME_TITLE)
  await expect(cards.nth(0).locator('.card-badge[title="Pinned"]')).toHaveCount(1)
  const tulipCard = cards.nth(1)
  await expect(tulipCard).toHaveClass(/is-selected/)
  await expect(tulipCard.locator('.card-title')).toHaveText('Tulip morning')
  await expect(tulipCard.locator('.card-excerpt')).toHaveText(expectedPlainText.replace(/\s+/g, ' '))
  await expect(tulipCard.locator('.card-badge[title="Pinned"]')).toHaveCount(0)
})

test('links are validated in the dialog, added with a label, edited, and removed', async ({ hearth }) => {
  const { first: page } = await hearth.launch()
  await waitForLibrary(page)
  await waitForWorkspace(page)
  await createNoteFromLibrary(page)
  await page.locator('.workspace .ws-title').fill('Link note')

  const body = workspaceEditor(page)
  await body.click()
  await page.keyboard.type('Read ')
  await page.keyboard.press('Control+K')

  const dialog = page.locator('dialog.link-dialog[open]')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.modal-title')).toHaveText('Add a link')
  const url = dialog.locator('#hearth-link-url')
  const label = dialog.locator('#hearth-link-label')
  const error = dialog.locator('.field-error[role="alert"]')
  const submit = dialog.getByRole('button', { name: 'Add link' })
  await expect(url).toBeFocused()
  await expect(label).toBeVisible()

  await submit.click()
  await expect(error).toHaveText('Enter a link first.')

  await url.fill('javascript:alert(1)')
  await submit.click()
  await expect(error).toHaveText('That link type is not allowed. Use an http, https, or mailto link.')

  await url.fill('mailto:not-an-email')
  await submit.click()
  await expect(error).toHaveText('Enter an email address after mailto:, like mailto:hello@example.com.')

  await url.fill('not a link')
  await submit.click()
  await expect(error).toHaveText('Use a full web address, like https://example.com.')

  // A bare hostname gets https://, and the typed label is the link text.
  await url.fill('example.com')
  await expect(error).toHaveCount(0)
  await label.fill('Example')
  await submit.click()
  await expect(page.locator('dialog.link-dialog[open]')).toHaveCount(0)

  // Typing right after the new link must not extend it.
  await page.keyboard.type(' today')
  const anchor = body.locator('a')
  await expect(anchor).toHaveCount(1)
  await expect(anchor).toHaveAttribute('href', 'https://example.com/')
  await expect(anchor).toHaveAttribute('rel', 'noopener noreferrer nofollow')
  await expect(anchor).toHaveText('Example')
  await expect(body).toHaveText('Read Example today')
  await waitForState(
    hearth.dataDir,
    (state) => (noteByTitle(hearth.dataDir, 'Link note')?.content ?? '').includes('href="https://example.com/"'),
    'inserted link saved'
  )

  // Edit the link by placing the caret in it and pressing Ctrl+K.
  await anchor.click()
  await page.keyboard.press('Control+K')
  const editDialog = page.locator('dialog.link-dialog[open]')
  await expect(editDialog).toBeVisible()
  await expect(editDialog.locator('.modal-title')).toHaveText('Edit link')
  await expect(editDialog.locator('#hearth-link-url')).toHaveValue('https://example.com/')
  await expect(editDialog.locator('#hearth-link-label')).toHaveCount(0)
  await expect(editDialog.getByRole('button', { name: 'Open' })).toBeVisible()
  await expect(editDialog.getByRole('button', { name: 'Remove link' })).toBeVisible()
  await editDialog.locator('#hearth-link-url').fill('https://example.org/docs')
  await editDialog.getByRole('button', { name: 'Save link' }).click()
  await expect(page.locator('dialog.link-dialog[open]')).toHaveCount(0)
  await expect(anchor).toHaveCount(1)
  await expect(anchor).toHaveAttribute('href', 'https://example.org/docs')
  await expect(anchor).toHaveText('Example')
  await waitForState(
    hearth.dataDir,
    () => (noteByTitle(hearth.dataDir, 'Link note')?.content ?? '').includes('href="https://example.org/docs"'),
    'edited link saved'
  )

  // Remove the link: the words stay, the anchor goes.
  await anchor.click()
  await page.keyboard.press('Control+K')
  await expect(editDialog.locator('.modal-title')).toHaveText('Edit link')
  await editDialog.getByRole('button', { name: 'Remove link' }).click()
  await expect(page.locator('dialog.link-dialog[open]')).toHaveCount(0)
  await expect(body.locator('a')).toHaveCount(0)
  await expect(body).toHaveText('Read Example today')
  const saved = await waitForState(
    hearth.dataDir,
    () => {
      const note = noteByTitle(hearth.dataDir, 'Link note')
      return !!note && !note.content.includes('<a ') && note.plainText === 'Read Example today'
    },
    'removed link saved'
  )
  expect(must(saved.notes.find((note) => note.title === 'Link note'), 'the saved link note').content).toContain(
    '<p>Read Example today</p>'
  )
})

test('pins, filters, searches from the keyboard, and starts notes with shortcuts', async ({ hearth }) => {
  const { first: page } = await hearth.launch()
  await waitForLibrary(page)
  await waitForWorkspace(page)

  // Ctrl+N creates a note and focuses its title.
  await page.keyboard.press('Control+N')
  const title = page.locator('.workspace .ws-title')
  await expect(title).toHaveValue('')
  await expect(title).toBeFocused()
  await title.fill('Tulip sketch')
  await waitForState(
    hearth.dataDir,
    (state) => state.notes.some((note) => note.title === 'Tulip sketch'),
    'new note saved'
  )
  await expect(page.locator('.note-card')).toHaveCount(2)

  // Ctrl+F focuses the shelf search.
  const search = page.locator('input.search-input')
  await page.keyboard.press('Control+F')
  await expect(search).toBeFocused()

  await search.fill('tulip')
  await expect(page.locator('.note-card')).toHaveCount(1)
  await expect(page.locator('.note-card .card-title')).toHaveText('Tulip sketch')

  // Search covers body text, not just titles.
  await search.fill('stored in a folder on this PC')
  await expect(page.locator('.note-card')).toHaveCount(1)
  await expect(page.locator('.note-card .card-title')).toHaveText(WELCOME_TITLE)

  // No match gives the empty state and a way back.
  await search.fill('zzz')
  await expect(page.locator('.note-card')).toHaveCount(0)
  await expect(page.locator('.shelf-empty-title')).toHaveText('Nothing matches')
  await expect(page.locator('.shelf-empty')).toContainText('No notes contain “zzz”.')
  await page.getByRole('button', { name: 'Show all notes' }).click()
  await expect(search).toHaveValue('')
  await expect(page.locator('.note-card')).toHaveCount(2)

  // Escape clears a query without disturbing the selection.
  await page.keyboard.press('Control+F')
  await search.fill('tulip')
  await expect(page.locator('.note-card')).toHaveCount(1)
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await expect(page.locator('.note-card')).toHaveCount(2)
  await expect(page.locator('.note-card.is-selected .card-title')).toHaveText('Tulip sketch')

  // Pinned filter shows only pinned notes.
  const pinnedChip = page.locator('.filter-chip', { hasText: 'Pinned' })
  await pinnedChip.click()
  await expect(pinnedChip).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.note-card')).toHaveCount(1)
  await expect(page.locator('.note-card .card-title')).toHaveText(WELCOME_TITLE)
  await page.locator('.filter-chip', { hasText: 'All' }).click()
  await expect(page.locator('.note-card')).toHaveCount(2)

  // Pin the new note from its workspace.
  await page.locator('.ws-actions button[aria-label="Pin note"]').click()
  await expect(page.locator('.ws-actions button[aria-label="Unpin note"]')).toBeVisible()
  await waitForState(
    hearth.dataDir,
    (state) => state.notes.find((note) => note.title === 'Tulip sketch')?.pinned === true,
    'pin saved'
  )
  await pinnedChip.click()
  await expect(page.locator('.note-card')).toHaveCount(2)
  await expect(page.locator('.note-card').nth(0).locator('.card-title')).toHaveText('Tulip sketch')
  await expect(page.locator('.note-card').nth(1).locator('.card-title')).toHaveText(WELCOME_TITLE)

  // Ctrl+N while searching resets the shelf and creates another empty note.
  await search.fill('tulip')
  await expect(page.locator('.note-card')).toHaveCount(1)
  await page.keyboard.press('Control+N')
  await expect(title).toHaveValue('')
  await expect(title).toBeFocused()
  await expect(search).toHaveValue('')
  await expect(page.locator('.note-card')).toHaveCount(3)
  await expect(page.locator('.filter-chip', { hasText: 'All' })).toHaveAttribute('aria-pressed', 'true')
  const state = await waitForState(
    hearth.dataDir,
    (candidate) => candidate.notes.length === 3,
    'third note created'
  )
  expect(state.notes.filter((note) => note.pinned)).toHaveLength(2)
})

test('customises tone and outline, then restores them after relaunch', async ({ hearth }) => {
  const session = await hearth.launch()
  const page = session.first
  await waitForLibrary(page)
  await waitForWorkspace(page)
  const welcomeId = readState(hearth.dataDir).notes[0].id

  const card = page.locator(`.note-card[data-note-id="${welcomeId}"]`)
  await expect(card).toHaveAttribute('data-tone', 'mist')
  await expect(card).toHaveAttribute('data-outline', 'soft')

  await page.locator('.ws-actions button', { hasText: 'Customise' }).click()
  const panel = page.locator('.popover.appearance-popover')
  await expect(panel).toBeVisible()
  await expect(panel.locator('.tone-option')).toHaveCount(8)
  await expect(panel.locator('.outline-option')).toHaveCount(4)
  expect(await panel.locator('.tone-option .tone-name').allTextContents()).toEqual([
    'Mist',
    'Rosewood',
    'Sage',
    'Rain Sky',
    'Lavender',
    'Terracotta',
    'Cocoa',
    'Moon'
  ])
  expect(await panel.locator('.outline-option .outline-name').allTextContents()).toEqual([
    'Soft',
    'Stitched',
    'Double',
    'Bare'
  ])
  await expect(panel.locator('button[aria-label="Tone: Mist"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel.locator('button[aria-label="Outline: Soft"]')).toHaveAttribute('aria-pressed', 'true')

  await panel.locator('button[aria-label="Tone: Lavender"]').click()
  await panel.locator('button[aria-label="Outline: Stitched"]').click()
  await expect(panel.locator('button[aria-label="Tone: Lavender"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel.locator('button[aria-label="Outline: Stitched"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('section.workspace')).toHaveAttribute('data-tone', 'lavender')
  await expect(page.locator('.ws-well')).toHaveAttribute('data-tone', 'lavender')
  await expect(page.locator('.ws-well')).toHaveAttribute('data-outline', 'stitched')
  await expect(card).toHaveAttribute('data-tone', 'lavender')
  await expect(card).toHaveAttribute('data-outline', 'stitched')

  await panel.getByRole('button', { name: 'Done' }).click()
  await expect(page.locator('.popover.appearance-popover')).toHaveCount(0)

  const state = await waitForState(
    hearth.dataDir,
    (candidate) => {
      const note = candidate.notes.find((item) => item.id === welcomeId)
      return note?.color === 'lavender' && note.outline === 'stitched'
    },
    'tone and outline saved'
  )
  expect(must(state.notes.find((note) => note.id === welcomeId), 'the welcome note').title).toBe(WELCOME_TITLE)
  await session.close()

  const second = await hearth.launch()
  const page2 = second.first
  await waitForLibrary(page2)
  await waitForWorkspace(page2)
  await expect(page2.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  await expect(page2.locator('section.workspace')).toHaveAttribute('data-tone', 'lavender')
  await expect(page2.locator('.ws-well')).toHaveAttribute('data-tone', 'lavender')
  await expect(page2.locator('.ws-well')).toHaveAttribute('data-outline', 'stitched')
  const card2 = page2.locator(`.note-card[data-note-id="${welcomeId}"]`)
  await expect(card2).toHaveClass(/is-selected/)
  await expect(card2).toHaveAttribute('data-tone', 'lavender')
  await expect(card2).toHaveAttribute('data-outline', 'stitched')
})

test('inserts an image, stores it as WebP, rejects other files, and reloads it after relaunch', async ({ hearth }) => {
  const session = await hearth.launch()
  const page = session.first
  await waitForLibrary(page)
  await waitForWorkspace(page)

  await createNoteFromLibrary(page)
  await page.locator('.workspace .ws-title').fill('Sunset photo')
  const body = workspaceEditor(page)
  await body.click()

  const png = await testPng(96, 64)
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    toolbarButton(page, 'Insert image').click()
  ])
  await chooser.setFiles({ name: 'sunset_glow.png', mimeType: 'image/png', buffer: png })

  const img = body.locator('img')
  await expect(img).toHaveCount(1)
  const saved = await waitForState(
    hearth.dataDir,
    (state) => {
      const note = state.notes.find((item) => item.title === 'Sunset photo')
      return !!note && /<img\b/.test(note.content)
    },
    'image note saved'
  )
  const note = must(saved.notes.find((item) => item.title === 'Sunset photo'), 'the saved photo note')
  const match = /src="(hearth-asset:\/\/local\/([0-9a-f-]{36})\/([0-9a-f-]{36}\.webp))"/.exec(note.content)
  expect(match).toBeTruthy()
  expect(match![2]).toBe(note.id)
  const src = match![1]
  const filename = match![3]

  await expect(img).toHaveAttribute('src', src)
  await expect(img).toHaveAttribute('alt', 'sunset glow')
  await expect
    .poll(() =>
      img.evaluate((element) => {
        const image = element as HTMLImageElement
        return image.complete ? image.naturalWidth : 0
      })
    )
    .toBe(96)
  await expect
    .poll(() =>
      img.evaluate((element) => {
        const image = element as HTMLImageElement
        return image.complete ? image.naturalHeight : 0
      })
    )
    .toBe(64)

  // The attachment is a real WebP file under the note's own folder.
  const attachmentFile = join(hearth.dataDir, 'attachments', note.id, filename)
  expect(existsSync(attachmentFile)).toBe(true)
  const bytes = readFileSync(attachmentFile)
  expect(bytes.subarray(0, 4).toString('latin1')).toBe('RIFF')
  expect(bytes.subarray(8, 12).toString('latin1')).toBe('WEBP')

  // Workspace metadata and shelf badge
  await expect(page.locator('.workspace .ws-meta')).toContainText('1 image')
  await expect(page.locator('.workspace .ws-meta .save-status')).toHaveText('Saved')
  const card = page.locator('.note-card.is-selected')
  await expect(card.locator('.card-title')).toHaveText('Sunset photo')
  await expect(card.locator('.card-badge[title="Has images"]')).toHaveCount(1)

  // Non-images and SVG are rejected with toasts and leave the note untouched.
  const input = page.locator('.workspace input[type="file"]')
  await input.setInputFiles({ name: 'shopping.txt', mimeType: 'text/plain', buffer: Buffer.from('milk') })
  await expect(
    page.locator('.toast-error .toast-title', { hasText: 'Only image files can be added to a note' })
  ).toBeVisible()
  await input.setInputFiles({
    name: 'diagram.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')
  })
  await expect(
    page.locator('.toast-error .toast-title', { hasText: 'That image could not be added' })
  ).toBeVisible()
  await expect(
    page.locator('.toast-error .toast-desc', { hasText: 'SVG images are not supported. Use PNG, JPEG, WebP, or GIF.' })
  ).toBeVisible()
  await expect(body.locator('img')).toHaveCount(1)
  expect(readdirSync(join(hearth.dataDir, 'attachments', note.id))).toHaveLength(1)
  await session.close()

  const second = await hearth.launch()
  const page2 = second.first
  await waitForLibrary(page2)
  const card2 = cardWithText(page2, 'Sunset photo')
  await expect(card2.locator('.card-badge[title="Has images"]')).toHaveCount(1)
  await card2.locator('.card-select').click()
  await expect(page2.locator('.workspace .ws-title')).toHaveValue('Sunset photo')
  const img2 = workspaceEditor(page2).locator('img')
  await expect(img2).toHaveCount(1)
  await expect(img2).toHaveAttribute('src', src)
  await expect
    .poll(() =>
      img2.evaluate((element) => {
        const image = element as HTMLImageElement
        return image.complete ? image.naturalWidth : 0
      })
    )
    .toBe(96)
  await expect(page2.locator('.workspace .ws-meta')).toContainText('1 image')
})

test('deletes notes after confirmation, cleans up attachments, and never reseeds an empty shelf', async ({ hearth }) => {
  const { first: page } = await hearth.launch()
  await waitForLibrary(page)
  await waitForWorkspace(page)

  await createNoteFromLibrary(page)
  await page.locator('.workspace .ws-title').fill('Throwaway')
  const png = await testPng(32, 32)
  await page.locator('.workspace input[type="file"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: png })
  const saved = await waitForState(
    hearth.dataDir,
    (state) => {
      const note = state.notes.find((item) => item.title === 'Throwaway')
      return !!note && note.content.includes('<img')
    },
    'throwaway note saved with its image'
  )
  const throwaway = must(saved.notes.find((note) => note.title === 'Throwaway'), 'the throwaway note')
  const folder = join(hearth.dataDir, 'attachments', throwaway.id)
  await expect.poll(() => existsSync(folder)).toBe(true)

  const more = page.locator('.ws-actions button[aria-label="More note actions"]')
  await more.click()
  const menu = page.locator('.menu[role="menu"]')
  await expect(menu.getByRole('menuitem', { name: 'About Hearth' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Open data folder' })).toBeVisible()
  await menu.getByRole('menuitem', { name: 'Delete note' }).click()

  const confirm = page.locator('dialog.confirm-dialog[open]')
  await expect(confirm).toBeVisible()
  await expect(confirm.locator('.modal-title')).toHaveText('Delete this note?')
  await expect(confirm.locator('.modal-copy')).toContainText('“Throwaway”')
  const cancel = confirm.getByRole('button', { name: 'Cancel' })
  await expect(cancel).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.confirm-dialog[open]')).toHaveCount(0)
  expect(noteByTitle(hearth.dataDir, 'Throwaway')).toBeTruthy()
  expect(existsSync(folder)).toBe(true)

  await more.click()
  await page.locator('.menu[role="menu"]').getByRole('menuitem', { name: 'Delete note' }).click()
  await page.locator('dialog.confirm-dialog[open] .btn-danger').click()
  await expect(page.locator('.toast-success .toast-title', { hasText: 'Note deleted' })).toBeVisible()
  await expect(page.locator('.toast-success .toast-desc')).toContainText(
    '“Throwaway” and its images were removed from this PC.'
  )
  await waitForState(
    hearth.dataDir,
    (state) => !state.notes.some((note) => note.id === throwaway.id),
    'throwaway removed from notes.json'
  )
  await expect.poll(() => existsSync(folder)).toBe(false)

  // The neighbouring note slides into the workspace.
  await expect(page.locator('.workspace .ws-title')).toHaveValue(WELCOME_TITLE)
  await expect(page.locator('.note-card')).toHaveCount(1)

  // Delete the last note too: the shelf is empty and the welcome note is not re-seeded.
  await more.click()
  await page.locator('.menu[role="menu"]').getByRole('menuitem', { name: 'Delete note' }).click()
  await page.locator('dialog.confirm-dialog[open] .btn-danger').click()
  await expect(page.locator('.empty-nook')).toBeVisible()
  await expect(page.locator('.empty-nook h2')).toHaveText('No notes yet')
  await expect(page.locator('.shelf-empty-title')).toHaveText('No notes yet')
  await expect(page.locator('.note-card')).toHaveCount(0)
  const empty = await waitForState(hearth.dataDir, (state) => state.notes.length === 0, 'all notes removed')
  expect(empty.settings.seeded).toBe(true)
  expect(empty.settings.lastSelectedNoteId).toBeNull()

  // Starting over from the empty state creates one fresh note, not the welcome note.
  await page.locator('.empty-nook .btn-primary', { hasText: 'Write your first note' }).click()
  await expect(page.locator('.workspace .ws-title')).toHaveValue('')
  await expect(page.locator('.workspace .ws-title')).toBeFocused()
  await page.locator('.workspace .ws-title').fill('Fresh start')
  const restarted = await waitForState(
    hearth.dataDir,
    (state) => state.notes.some((note) => note.title === 'Fresh start'),
    'first new note saved'
  )
  expect(restarted.notes).toHaveLength(1)
  expect(restarted.notes.some((note) => note.title === WELCOME_TITLE)).toBe(false)
  await expect(page.locator('.workspace .ws-meta .save-status')).toHaveText('Saved')
})

test('recovers from a corrupt notes.json with the backup and keeps the damaged file', async ({ hearth }) => {
  const session = await hearth.launch()
  const page = session.first
  await waitForLibrary(page)
  await waitForWorkspace(page)
  await createNoteFromLibrary(page)
  await page.locator('.workspace .ws-title').fill('Keep me')
  await waitForState(
    hearth.dataDir,
    (state) => state.notes.some((note) => note.title === 'Keep me'),
    'note saved before corruption'
  )
  await session.close()

  const dataFile = join(hearth.dataDir, 'notes.json')
  const backupFile = join(hearth.dataDir, 'notes.backup.json')
  expect(existsSync(backupFile)).toBe(true)
  const backup = JSON.parse(readFileSync(backupFile, 'utf8')) as PersistedState
  expect(backup.notes.some((note) => note.title === 'Keep me')).toBe(true)
  const damaged = '{ "version": 1, "notes": ['
  writeFileSync(dataFile, damaged, 'utf8')

  const second = await hearth.launch()
  const page2 = second.first
  await waitForLibrary(page2)
  const banner = page2.locator('.recovery-banner')
  await expect(banner).toBeVisible()
  await expect(banner).toContainText(
    'Hearth restored your notes from the last good backup. The unreadable file was kept as notes.corrupt-'
  )

  const corruptFiles = readdirSync(hearth.dataDir).filter((name) => /^notes\.corrupt-.*\.json$/.test(name))
  expect(corruptFiles).toHaveLength(1)
  expect(readFileSync(join(hearth.dataDir, corruptFiles[0]), 'utf8')).toBe(damaged)


  const recovered = readState(hearth.dataDir)
  expect(recovered.notes.map((note) => note.id)).toEqual(backup.notes.map((note) => note.id))
  expect(recovered.settings.seeded).toBe(true)
  await expect(page2.locator('.note-card')).toHaveCount(backup.notes.length)

  // The recovered notebook is usable again: the backup's last-selected note
  // (the one being edited before the crash) is open, and the banner can be dismissed.
  expect(backup.settings.lastSelectedNoteId).toBe(must(backup.notes.find((note) => note.title === 'Keep me'), 'Keep me in backup').id)
  await expect(page2.locator('.workspace .ws-title')).toHaveValue('Keep me')
  await banner.getByRole('button', { name: 'Dismiss recovery notice' }).click()
  await expect(page2.locator('.recovery-banner')).toHaveCount(0)
})
