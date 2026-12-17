import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AttachmentStore } from '../src/main/attachments'

const NOTE_A = '11111111-1111-4111-8111-111111111111'
const NOTE_B = '22222222-2222-4222-8222-222222222222'

let dataDir: string
let store: AttachmentStore

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'hearth-attachments-'))
  store = new AttachmentStore(dataDir)
})

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true })
})

describe('AttachmentStore', () => {
  it('saves image bytes and resolves their protocol URL inside the attachment root', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5])
    const saved = await store.save(NOTE_A, bytes, 'image/webp')
    expect(saved.filename).toMatch(/\.webp$/)
    expect(saved.url).toBe(`hearth-asset://local/${NOTE_A}/${saved.filename}`)
    expect(existsSync(join(store.rootDir, NOTE_A, saved.filename))).toBe(true)

    const resolved = store.resolveUrl(saved.url)
    expect(resolved?.mime).toBe('image/webp')
    expect(resolved?.path).toBe(join(store.rootDir, NOTE_A, saved.filename))
  })

  it('rejects wrong MIME types, empty data, invalid notes, and traversal URLs', async () => {
    await expect(store.save(NOTE_A, new Uint8Array([1]), 'image/svg+xml')).rejects.toThrow('Unsupported image type')
    await expect(store.save(NOTE_A, new Uint8Array(), 'image/png')).rejects.toThrow('empty')
    await expect(store.save('../outside', new Uint8Array([1]), 'image/png')).rejects.toThrow('Invalid note id')
    await expect(store.save(NOTE_A, new Uint8Array([1]), 'image/png')).resolves.toBeTruthy()
    expect(store.resolveUrl(`hearth-asset://local/${NOTE_A}/..%2F..%2Fnotes.json`)).toBeNull()
    expect(store.resolveUrl('hearth-asset://local/not-a-note/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp')).toBeNull()
  })

  it('removes a note attachment folder', async () => {
    const saved = await store.save(NOTE_A, new Uint8Array([9, 8, 7]), 'image/png')
    await store.removeNote(NOTE_A)
    expect(existsSync(join(store.rootDir, NOTE_A, saved.filename))).toBe(false)
  })

  it('garbage-collects unreferenced files and orphaned note folders only', async () => {
    const kept = await store.save(NOTE_A, new Uint8Array([1, 1]), 'image/webp')
    const orphanFile = await store.save(NOTE_A, new Uint8Array([2, 2]), 'image/png')
    const orphanNote = await store.save(NOTE_B, new Uint8Array([3, 3]), 'image/jpeg')

    await store.collectGarbage([
      { id: NOTE_A, content: `<p><img src="${kept.url}"></p>` }
    ])

    expect(existsSync(join(store.rootDir, NOTE_A, kept.filename))).toBe(true)
    expect(existsSync(join(store.rootDir, NOTE_A, orphanFile.filename))).toBe(false)
    expect(existsSync(join(store.rootDir, NOTE_B, orphanNote.filename))).toBe(false)
  })
})
