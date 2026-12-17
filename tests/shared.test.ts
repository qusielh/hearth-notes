import { describe, expect, it } from 'vitest'
import {
  buildAttachmentUrl,
  extractAttachmentFiles,
  isValidAttachmentFile,
  parseAttachmentUrl
} from '../src/shared/attachments'
import {
  clampTitle,
  countWords,
  displayTitle,
  fitBoundsToWorkArea,
  isValidBounds,
  makeExcerpt,
  parseLaunchArgs,
  sortNotes,
  toSummary
} from '../src/shared/note-utils'
import type { Note } from '../src/shared/types'
import { isAllowedExternalUrl, normalizeLinkUrl } from '../src/shared/url'

const NOTE_A = '11111111-1111-4111-8111-111111111111'
const FILE_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp'
const FILE_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png'

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: NOTE_A,
    title: 'A note',
    content: '<p>Hello</p>',
    plainText: 'Hello',
    color: 'honey',
    outline: 'soft',
    pinned: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    alwaysOnTop: false,
    ...overrides
  }
}

describe('normalizeLinkUrl', () => {
  it('normalises bare hosts and www addresses to https', () => {
    expect(normalizeLinkUrl('example.com')).toEqual({ ok: true, url: 'https://example.com/' })
    expect(normalizeLinkUrl('www.example.com/path?q=1')).toEqual({ ok: true, url: 'https://www.example.com/path?q=1' })
    expect(normalizeLinkUrl('localhost:5173')).toEqual({ ok: true, url: 'https://localhost:5173/' })
  })

  it('accepts http, https, and mailto links', () => {
    expect(normalizeLinkUrl('http://example.com/a')).toEqual({ ok: true, url: 'http://example.com/a' })
    expect(normalizeLinkUrl('https://example.com')).toEqual({ ok: true, url: 'https://example.com/' })
    expect(normalizeLinkUrl('mailto:hello@example.com')).toEqual({ ok: true, url: 'mailto:hello@example.com' })
  })

  it('rejects dangerous and unsupported schemes regardless of case or spacing', () => {
    for (const bad of [
      '',
      '   ',
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,hi',
      'file:///C:/Windows/win.ini',
      'vbscript:msgbox(1)',
      'ftp://example.com/file',
      'chrome://settings',
      'just some words',
      'mailto:not-an-address',
      'https://'
    ]) {
      expect(normalizeLinkUrl(bad).ok).toBe(false)
    }
  })

  it('only allows already-normalised URLs through the external-open guard', () => {
    expect(isAllowedExternalUrl('https://example.com/')).toBe(true)
    expect(isAllowedExternalUrl('example.com')).toBe(false)
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false)
  })
})

describe('attachment URLs', () => {
  it('builds and parses exact asset URLs', () => {
    const url = buildAttachmentUrl(NOTE_A, FILE_A)
    expect(url).toBe(`hearth-asset://local/${NOTE_A}/${FILE_A}`)
    expect(parseAttachmentUrl(url)).toEqual({ noteId: NOTE_A, filename: FILE_A })
  })

  it('rejects traversal, query strings, fragments, wrong hosts, and odd files', () => {
    for (const bad of [
      `hearth-asset://local/${NOTE_A}/../secret.webp`,
      `hearth-asset://local/${NOTE_A}/${FILE_A}?x=1`,
      `hearth-asset://local/${NOTE_A}/${FILE_A}#x`,
      `hearth-asset://evil/${NOTE_A}/${FILE_A}`,
      `hearth-asset://local/${NOTE_A}/${FILE_A}.exe`,
      `https://local/${NOTE_A}/${FILE_A}`,
      `hearth-asset://local/${NOTE_A}/${FILE_A}/extra`,
      `hearth-asset://local/not-a-note/${FILE_A}`
    ]) {
      expect(parseAttachmentUrl(bad)).toBeNull()
    }
    expect(isValidAttachmentFile('../../x.webp')).toBe(false)
  })

  it('extracts unique referenced files from note HTML', () => {
    const html = `<p><img src="hearth-asset://local/${NOTE_A}/${FILE_A}"><img src="hearth-asset://local/${NOTE_A}/${FILE_A}"><img src="hearth-asset://local/${NOTE_A}/${FILE_B}"></p>`
    expect(extractAttachmentFiles(html)).toEqual([FILE_A, FILE_B])
    expect(extractAttachmentFiles('<p>none</p>')).toEqual([])
  })
})

describe('note utilities', () => {
  it('clamps titles and supplies a readable fallback', () => {
    expect(clampTitle('Line one\nLine two')).toBe('Line one Line two')
    expect(clampTitle('x'.repeat(250))).toHaveLength(200)
    expect(displayTitle('   ')).toBe('Untitled note')
    expect(displayTitle('  Tea  ')).toBe('Tea')
  })

  it('builds excerpts and word counts from plain text', () => {
    expect(makeExcerpt('  hello\n\nworld  ')).toBe('hello world')
    expect(makeExcerpt('')).toContain('waiting')
    expect(makeExcerpt('word '.repeat(80))).toHaveLength(150)
    expect(countWords('')).toBe(0)
    expect(countWords('one two\nthree')).toBe(3)
  })

  it('sorts pinned first then most recently updated', () => {
    const sorted = sortNotes([
      { id: 'a', pinned: false, updatedAt: '2026-01-03T00:00:00.000Z' },
      { id: 'b', pinned: true, updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'c', pinned: false, updatedAt: '2026-01-02T00:00:00.000Z' }
    ])
    expect(sorted.map((note) => note.id)).toEqual(['b', 'a', 'c'])
  })

  it('summarises notes without shipping full HTML', () => {
    const summary = toSummary(
      makeNote({
        content: `<p><img src="hearth-asset://local/${NOTE_A}/${FILE_A}"></p>`,
        plainText: 'A picture'
      })
    )
    expect(summary.hasImages).toBe(true)
    expect('content' in summary).toBe(false)
    expect('alwaysOnTop' in summary).toBe(false)
    expect('bounds' in summary).toBe(false)
  })

  it('validates bounds and fits off-screen windows into a work area', () => {
    expect(isValidBounds({ x: 0, y: 0, width: 470, height: 640 })).toBe(true)
    expect(isValidBounds({ x: NaN, y: 0, width: 470, height: 640 })).toBe(false)
    expect(isValidBounds({ x: 0, y: 0, width: 100, height: 640 })).toBe(false)

    const workAreas = [{ x: 0, y: 0, width: 1920, height: 1040 }]
    expect(fitBoundsToWorkArea({ x: -3000, y: 50, width: 470, height: 640 }, workAreas)).toEqual({
      x: 0,
      y: 50,
      width: 470,
      height: 640
    })
    expect(fitBoundsToWorkArea({ x: 1800, y: 900, width: 470, height: 640 }, workAreas)).toEqual({
      x: 1450,
      y: 400,
      width: 470,
      height: 640
    })
  })

  it('parses launch arguments from packaged and dev argv shapes', () => {
    expect(parseLaunchArgs(['Hearth.exe', '--note=abc'])).toEqual({ noteId: 'abc', newNote: false })
    expect(parseLaunchArgs(['Hearth.exe', '--note', 'abc'])).toEqual({ noteId: 'abc', newNote: false })
    expect(parseLaunchArgs(['electron.exe', 'C:/app', '--', '--new-note'])).toEqual({
      noteId: undefined,
      newNote: true
    })
    expect(parseLaunchArgs(['Hearth.exe'])).toEqual({ noteId: undefined, newNote: false })
  })
})
