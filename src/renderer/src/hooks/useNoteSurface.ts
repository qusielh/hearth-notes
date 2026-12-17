import { useCallback, useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import { clampPlainText, countWords } from '@shared/note-utils'
import type { Note } from '@shared/types'
import { useNoteDraft, type NoteDraft } from './useNoteDraft'
import { useNoteEditor } from './useNoteEditor'
import { useImageInsertion, type ImageInsertion } from './useImageInsertion'
import { errorMessage } from '../lib/errors'
import { useToast } from '../ui/Toast'

export interface NoteSurface {
  draft: NoteDraft
  editor: Editor
  images: ImageInsertion
  wordCount: number
  imageCount: number
}

/**
 * Serialization (getHTML/getText), clamping, and word/image counting are too
 * expensive to run on every keystroke in a long note. They settle for this long
 * after the last edit; saveNow, retry, blur, close flushes, and unmount call
 * the draft's beforeFlush hook, which serializes synchronously before draining.
 */
const SERIALIZE_DEBOUNCE_MS = 140

function countImages(html: string): number {
  return (html.match(/<img\b/gi) ?? []).length
}

/**
 * Wires the editor, draft persistence, and image insertion for one note. The
 * calling window component is keyed by note id, so switching notes remounts this
 * whole surface and one editor can never be attached to two notes.
 */
export function useNoteSurface(note: Note): NoteSurface {
  const { toast } = useToast()
  const editorRef = useRef<Editor | null>(null)
  const serializeTimerRef = useRef<number | null>(null)
  const hasUnserializedRef = useRef(false)
  const flushContentRef = useRef<() => void>(() => undefined)

  const draft = useNoteDraft(note, {
    beforeFlush: () => flushContentRef.current(),
    hasDeferredChanges: () => hasUnserializedRef.current,
    onDiscard: () => {
      hasUnserializedRef.current = false
      if (serializeTimerRef.current !== null) {
        window.clearTimeout(serializeTimerRef.current)
        serializeTimerRef.current = null
      }
    }
  })

  const [wordCount, setWordCount] = useState(() => countWords(note.plainText))
  const [imageCount, setImageCount] = useState(() => countImages(note.content))

  const flushContent = useCallback((): void => {
    if (serializeTimerRef.current !== null) {
      window.clearTimeout(serializeTimerRef.current)
      serializeTimerRef.current = null
    }
    if (!hasUnserializedRef.current) {
      return
    }
    hasUnserializedRef.current = false
    const current = editorRef.current
    if (!current || current.isDestroyed) {
      return
    }
    const html = current.getHTML()
    const plainText = clampPlainText(current.getText())
    draft.queueContent(html, plainText)
    setWordCount(countWords(plainText))
    setImageCount(countImages(html))
  }, [draft.queueContent])
  flushContentRef.current = flushContent

  const scheduleContent = useCallback((): void => {
    hasUnserializedRef.current = true
    if (serializeTimerRef.current !== null) {
      window.clearTimeout(serializeTimerRef.current)
    }
    serializeTimerRef.current = window.setTimeout(() => {
      serializeTimerRef.current = null
      flushContent()
    }, SERIALIZE_DEBOUNCE_MS)
  }, [flushContent])

  const editor = useNoteEditor({
    content: note.content,
    onUpdate: (current: Editor) => {
      editorRef.current = current
      scheduleContent()
    },
    onLinkError: (error: unknown) => {
      toast({
        tone: 'error',
        title: 'That link could not be opened',
        description: errorMessage(error, 'Only web and email links can be opened.')
      })
    }
  })
  editorRef.current = editor

  const images = useImageInsertion(editor, note.id)

  // The draft's unmount cleanup has already flushed through beforeFlush(); this
  // only drops a still-armed timer when the surface unmounts with nothing pending.
  useEffect(() => {
    return () => {
      if (serializeTimerRef.current !== null) {
        window.clearTimeout(serializeTimerRef.current)
        serializeTimerRef.current = null
      }
    }
  }, [])

  const saveNowRef = useRef(draft.saveNow)
  saveNowRef.current = draft.saveNow

  // Ctrl/Cmd+S flushes immediately instead of waiting for the typing debounce.
  const handleSaveShortcut = useCallback((event: KeyboardEvent): void => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault()
      event.stopPropagation()
      void saveNowRef.current()
    }
  }, [])

  useEffect(() => {
    window.addEventListener('keydown', handleSaveShortcut, true)
    return () => window.removeEventListener('keydown', handleSaveShortcut, true)
  }, [handleSaveShortcut])

  return { draft, editor, images, wordCount, imageCount }
}
