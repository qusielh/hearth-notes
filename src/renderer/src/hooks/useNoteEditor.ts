import { useRef } from 'react'
import { useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import Link from '@tiptap/extension-link'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Placeholder from '@tiptap/extension-placeholder'
import { normalizeLinkUrl } from '@shared/url'
import { LocalImage, TextOutline, TrailingParagraph } from '../editor/extensions'

interface NoteEditorOptions {
  content: string
  placeholder?: string
  onUpdate: (editor: Editor) => void
  onLinkError: (error: unknown) => void
}

/**
 * One editor configuration shared by the library workspace and floating windows.
 * The editor owns the document; the surrounding draft hook owns persistence.
 */
export function useNoteEditor({
  content,
  placeholder = 'Start writing, or paste a thought…',
  onUpdate,
  onLinkError
}: NoteEditorOptions): Editor {
  const onUpdateRef = useRef(onUpdate)
  const onLinkErrorRef = useRef(onLinkError)
  onUpdateRef.current = onUpdate
  onLinkErrorRef.current = onLinkError

  return useEditor(
    {
      immediatelyRender: true,
      // Typing must not re-render the workspace: the editor view updates itself
      // and the toolbar subscribes to formatting state through useEditorState.
      shouldRerenderOnTransaction: false,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          history: { depth: 100 }
        }),
        Underline,
        TextStyle,
        Color,
        Highlight.configure({ multicolor: true }),
        Link.configure({
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          defaultProtocol: 'https',
          protocols: [{ scheme: 'http' }, { scheme: 'https' }, { scheme: 'mailto' }],
          HTMLAttributes: {
            rel: 'noopener noreferrer nofollow',
            target: '_blank',
            title: 'Ctrl+click to open'
          },
          isAllowedUri: (url, context) => {
            const normalized = normalizeLinkUrl(url)
            return normalized.ok && context.defaultValidate(normalized.url)
          }
        }),
        LocalImage,
        TaskList,
        TaskItem.configure({ nested: true }),
        Placeholder.configure({ placeholder }),
        TextOutline,
        TrailingParagraph
      ],
      content,
      editorProps: {
        attributes: {
          class: 'hearth-prosemirror',
          'aria-label': 'Note body',
          spellcheck: 'true',
          autocapitalize: 'sentences',
          dir: 'auto'
        },
        handleClick: (_view, _pos, event) => {
          if (!(event.ctrlKey || event.metaKey)) {
            return false
          }
          const target = event.target as HTMLElement | null
          const anchor = target?.closest('a')
          if (!anchor) {
            return false
          }
          event.preventDefault()
          const href = anchor.getAttribute('href') ?? ''
          const normalized = normalizeLinkUrl(href)
          if (!normalized.ok) {
            onLinkErrorRef.current(new Error(normalized.error))
            return true
          }
          void window.hearth
            .openExternal(normalized.url)
            .catch((error: unknown) => onLinkErrorRef.current(error))
          return true
        }
      },
      onUpdate: ({ editor }) => {
        onUpdateRef.current(editor)
      }
    },
    []
  )
}
