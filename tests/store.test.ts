import { existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NotesStore } from '../src/main/store'

let dataDir: string

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'hearth-store-'))
})

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true })
})

function fakeClock() {
  let tick = 0
  return () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++))
}

function fakeIds() {
  let counter = 0
  return () =>
    `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`
}

async function freshStore() {
  const store = new NotesStore(dataDir, { now: fakeClock(), id: fakeIds() })
  await store.load()
  return store
}

describe('NotesStore', () => {
  it('seeds one welcome note on first run and writes it to disk', async () => {
    const store = await freshStore()
    const summaries = store.listSummaries()
    expect(summaries).toHaveLength(1)
    expect(summaries[0].title).toBe('Welcome to your nook')
    expect(summaries[0].pinned).toBe(true)
    expect(summaries[0].color).toBe('mist')
    expect(summaries[0].hasImages).toBe(false)
    expect(existsSync(join(dataDir, 'notes.json'))).toBe(true)
    const raw = JSON.parse(await readFile(join(dataDir, 'notes.json'), 'utf8'))
    expect(raw.version).toBe(1)
    expect(raw.settings.seeded).toBe(true)
  })

  it('creates, edits, sorts, and deletes notes', async () => {
    const store = await freshStore()
    const [welcome] = store.listSummaries()
    store.updateNote(welcome.id, { pinned: false })
    const created = store.createNote()
    store.updateNote(created.id, {
      title: 'Rainy evening',
      content: '<p>Tea and a book.</p>',
      plainText: 'Tea and a book.'
    })
    const second = store.createNote({ title: 'Second thought' })
    await store.flush()

    const beforePin = store.listSummaries()
    expect(beforePin[0].id).toBe(second.id)
    store.updateNote(created.id, { pinned: true })
    const pinned = store.listSummaries()
    expect(pinned[0].id).toBe(created.id)
    expect(pinned[0].title).toBe('Rainy evening')
    expect('content' in pinned[0]).toBe(false)

    const removed = store.deleteNote(second.id)
    expect(removed.id).toBe(second.id)
    expect(store.listSummaries()).toHaveLength(2)
    expect(() => store.getNote(second.id)).toThrow('Note not found')
    await store.flush()
  })

  it('only bumps updatedAt for content and appearance, not for pin or window geometry', async () => {
    let tick = 0
    const store = new NotesStore(dataDir, {
      now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)),
      id: fakeIds()
    })
    await store.load()
    const note = store.createNote({ title: 'Timing' })
    const originalUpdatedAt = note.updatedAt

    const pinned = store.updateNote(note.id, { pinned: true })
    expect(pinned.updatedAt).toBe(originalUpdatedAt)

    store.setNoteBounds(note.id, { x: 20, y: 30, width: 470, height: 640 })
    expect(store.getNote(note.id).updatedAt).toBe(originalUpdatedAt)
    expect(store.getNote(note.id).bounds).toEqual({ x: 20, y: 30, width: 470, height: 640 })

    const recoloured = store.updateNote(note.id, { color: 'sage', outline: 'stitched' })
    expect(recoloured.updatedAt).not.toBe(originalUpdatedAt)
    expect(recoloured.color).toBe('sage')
    expect(recoloured.outline).toBe('stitched')
    await store.flush()
  })

  it('cycles through tones for new notes and rejects unknown appearance values', async () => {
    const store = await freshStore()
    const next = store.createNote()
    expect(next.color).toBe('rose')
    expect(() => store.updateNote(next.id, { color: 'neon' as never })).toThrow('Unknown note colour')
    expect(() => store.updateNote(next.id, { outline: 'dotted' as never })).toThrow('Unknown note outline')
    await store.flush()
  })

  it('persists notes and settings across a reload', async () => {
    const store = await freshStore()
    const note = store.createNote({ title: 'Persisted' })
    store.updateNote(note.id, {
      content: '<p>Hello <strong>there</strong></p>',
      plainText: 'Hello there',
      color: 'sky'
    })
    store.updateSettings({ libraryBounds: { x: 10, y: 20, width: 1200, height: 800 }, libraryMaximized: true })
    store.updateSettings({ lastSelectedNoteId: note.id })
    await store.flush()

    const reopened = new NotesStore(dataDir)
    await reopened.load()
    const loaded = reopened.getNote(note.id)
    expect(loaded.title).toBe('Persisted')
    expect(loaded.content).toBe('<p>Hello <strong>there</strong></p>')
    expect(loaded.color).toBe('sky')
    expect(reopened.getSettings().libraryMaximized).toBe(true)
    expect(reopened.getSettings().lastSelectedNoteId).toBe(note.id)
  })

  it('loads legacy honey notes as the mist tone', async () => {
    const store = await freshStore()
    const welcome = store.listSummaries()[0]
    store.updateNote(welcome.id, { title: 'Saved before the palette change' })
    await store.flush()
    const file = join(dataDir, 'notes.json')
    const raw = JSON.parse(await readFile(file, 'utf8'))
    raw.notes[0].color = 'honey'
    await writeFile(file, JSON.stringify(raw), 'utf8')

    const reopened = new NotesStore(dataDir)
    await reopened.load()
    const loaded = reopened.getNote(welcome.id)
    expect(loaded.title).toBe('Saved before the palette change')
    expect(loaded.color).toBe('mist')
  })

  it('restores the last good backup when notes.json is damaged', async () => {
    const store = await freshStore()
    const note = store.listSummaries()[0]
    store.updateNote(note.id, { title: 'Good state' })
    await store.flush()
    // The next successful write copies "Good state" into notes.backup.json.
    store.updateNote(note.id, { title: 'Newer state' })
    await store.flush()

    await writeFile(join(dataDir, 'notes.json'), '{ this is not json', 'utf8')

    const recovered = new NotesStore(dataDir)
    await recovered.load()
    expect(recovered.recoveryNotice).toContain('last good backup')
    expect(recovered.getNote(note.id).title).toBe('Good state')
    const raw = JSON.parse(await readFile(join(dataDir, 'notes.json'), 'utf8'))
    expect(raw.notes[0].title).toBe('Good state')
  })

  it('preserves both damaged files and starts a fresh notebook with a notice', async () => {
    await writeFile(join(dataDir, 'notes.json'), 'not json', 'utf8')
    await writeFile(join(dataDir, 'notes.backup.json'), 'also not json', 'utf8')
    const store = new NotesStore(dataDir)
    await store.load()
    expect(store.recoveryNotice).toContain('fresh notebook')
    expect(store.listSummaries()).toHaveLength(1)
    const files = await readdir(dataDir)
    expect(files.some((name) => name.startsWith('notes.corrupt-'))).toBe(true)
    expect(JSON.parse(await readFile(join(dataDir, 'notes.json'), 'utf8')).notes).toHaveLength(1)
  })

  it('never re-seeds after the owner deletes every note', async () => {
    const store = await freshStore()
    for (const note of store.listSummaries()) {
      store.deleteNote(note.id)
    }
    await store.flush()

    const reopened = new NotesStore(dataDir)
    await reopened.load()
    expect(reopened.listSummaries()).toHaveLength(0)
    expect(reopened.getSettings().seeded).toBe(true)
  })

  it('clamps oversized fields and empties content safely', async () => {
    const store = await freshStore()
    const note = store.createNote({ title: 'x'.repeat(500) })
    expect(note.title).toHaveLength(200)
    const emptied = store.updateNote(note.id, { content: '   ', plainText: 'y'.repeat(50_000) })
    expect(emptied.content).toBe('<p></p>')
    expect(emptied.plainText).toHaveLength(40_000)
    await store.flush()
  })

  it('serialises bursty updates and flushes everything', async () => {
    const store = await freshStore()
    const id = store.listSummaries()[0].id
    for (let index = 0; index < 25; index += 1) {
      store.updateNote(id, { title: `Draft ${index}`, plainText: `Body ${index}` })
    }
    await store.flush()
    const raw = JSON.parse(await readFile(join(dataDir, 'notes.json'), 'utf8'))
    expect(raw.notes[0].title).toBe('Draft 24')
    expect(raw.notes[0].plainText).toBe('Body 24')
  })
})
