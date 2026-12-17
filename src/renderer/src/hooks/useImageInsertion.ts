import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import type { Editor } from '@tiptap/react'
import { imageFilesFromDataTransfer, uploadImage } from '../lib/image'
import { errorMessage } from '../lib/errors'
import { useToast } from '../ui/Toast'

export interface ImageInsertion {
  fileInputRef: React.RefObject<HTMLInputElement | null>
  busy: boolean
  openPicker: () => void
  handleFileInputChange: (event: ChangeEvent<HTMLInputElement>) => void
  handlePasteCapture: (event: React.ClipboardEvent<HTMLDivElement>) => void
  handleDropCapture: (event: DragEvent<HTMLDivElement>) => void
  handleDragOver: (event: DragEvent<HTMLDivElement>) => void
}

/**
 * Shared image insertion for picker, paste, and drop. Each file is validated and
 * re-encoded before upload; failures are reported without inserting a placeholder.
 */
export function useImageInsertion(editor: Editor, noteId: string): ImageInsertion {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const insertFiles = useCallback(
    async (files: File[], position?: number): Promise<void> => {
      const images = files.filter(
        (file) => file.type.startsWith('image/') || file.type === 'image/svg+xml'
      )
      if (images.length === 0) {
        toast({
          tone: 'error',
          title: 'Only image files can be added to a note',
          description: 'PNG, JPEG, WebP, and GIF are supported.'
        })
        return
      }

      setBusy(true)
      try {
        if (position !== undefined) {
          editor.chain().focus().setTextSelection(position).run()
        }
        for (const file of images) {
          try {
            const { url, alt } = await uploadImage(noteId, file)
            editor.chain().focus().setImage({ src: url, alt }).run()
          } catch (error) {
            toast({
              tone: 'error',
              title: 'That image could not be added',
              description: errorMessage(error, 'The image could not be saved on this PC.')
            })
          }
        }
      } finally {
        setBusy(false)
      }
    },
    [editor, noteId, toast]
  )

  const openPicker = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFileInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? [])
      // Reset first so choosing the same file twice still fires a change.
      event.target.value = ''
      void insertFiles(files)
    },
    [insertFiles]
  )

  const handlePasteCapture = useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      const files = imageFilesFromDataTransfer(event.clipboardData)
      if (files.length === 0) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      void insertFiles(files)
    },
    [insertFiles]
  )

  const handleDropCapture = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (event.dataTransfer.types.includes('application/x-hearth-note')) {
        return
      }
      const files = imageFilesFromDataTransfer(event.dataTransfer)
      if (files.length === 0) {
        if (event.dataTransfer.files.length > 0) {
          event.preventDefault()
          event.stopPropagation()
          toast({
            tone: 'error',
            title: 'Only image files can be added to a note',
            description: 'PNG, JPEG, WebP, and GIF are supported.'
          })
        }
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const position = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
      void insertFiles(files, position)
    },
    [editor, insertFiles, toast]
  )

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (event.dataTransfer.types.includes('application/x-hearth-note')) {
      return
    }
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  return {
    fileInputRef,
    busy,
    openPicker,
    handleFileInputChange,
    handlePasteCapture,
    handleDropCapture,
    handleDragOver
  }
}
