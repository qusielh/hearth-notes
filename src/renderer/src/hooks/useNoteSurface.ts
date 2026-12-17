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
  const draft = useNoteDraft(note)
  const [wordCount, setWordCount] = useState(() => countWords(note.plainText))
  const [imageCount, setImageCount] = useState(() => countImages(note.content))

  const editor = useNoteEditor({
    content: note.content,
    onUpdate: (current: Editor) => {
      const html = current.getHTML()
      const plainText = clampPlainText(current.getText())
      draft.queueContent(html, plainText)
      setWordCount(countWords(plainText))
      setImageCount(countImages(html))
    },
    onLinkError: (error: unknown) => {
      toast({
        tone: 'error',
        title: 'That link could not be opened',
        description: errorMessage(error, 'Only web and email links can be opened.')
      })
    }
  })

  const images = useImageInsertion(editor, note.id)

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
