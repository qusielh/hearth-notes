import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'
import { useToast } from '../ui/Toast'
import { errorMessage } from '../lib/errors'
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  LoaderCircle,
  Minus,
  Palette,
  Pilcrow,
  Quote,
  Redo2,
  SquareCode,
  Strikethrough,
  Type,
  Underline,
  Undo2
} from 'lucide-react'
import { Popover } from '../ui/Popover'
import { Menu, type MenuAction } from '../ui/Menu'
import { LinkDialog } from './LinkDialog'

interface ToolbarProps {
  editor: Editor
  onPickImage: () => void
  insertingImages: boolean
}

const TEXT_COLORS = [
  { name: 'Mist', value: '#8ea7bf' },
  { name: 'Rose', value: '#f0a3ad' },
  { name: 'Sage', value: '#a9d3ae' },
  { name: 'Sky', value: '#9cc7ea' },
  { name: 'Lavender', value: '#c5b4f2' },
  { name: 'Peach', value: '#f3b58f' },
  { name: 'Chalk', value: '#fff7ec' }
] as const

const HIGHLIGHTS = [
  { name: 'Mist', value: 'rgba(142, 167, 191, 0.34)' },
  { name: 'Rose', value: 'rgba(240, 163, 173, 0.32)' },
  { name: 'Sage', value: 'rgba(169, 211, 174, 0.3)' },
  { name: 'Sky', value: 'rgba(156, 199, 234, 0.3)' },
  { name: 'Lavender', value: 'rgba(197, 180, 242, 0.32)' },
  { name: 'Peach', value: 'rgba(243, 181, 143, 0.32)' },
  { name: 'Butter', value: 'rgba(246, 217, 138, 0.32)' },
  { name: 'Sea glass', value: 'rgba(134, 214, 204, 0.28)' }
] as const

/** Compares hex and rgb()/rgba() attribute values regardless of browser normalisation. */
function normalizeColor(value: string): string {
  const raw = value.trim().toLowerCase().replace(/\s+/g, '')
  const hex = /^#([0-9a-f]{6})$/.exec(raw)
  if (hex) {
    const number = parseInt(hex[1], 16)
    return `rgb(${(number >> 16) & 255},${(number >> 8) & 255},${number & 255})`
  }
  return raw
}

/**
 * Tiptap's focus() command waits for the next animation frame. After a popover
 * or menu option is clicked, focus sits on a control that is about to unmount,
 * so a keystroke arriving before that frame would land outside the editor.
 * Focusing the editable synchronously as well keeps the next key in the note.
 */
function refocusEditor(editor: Editor): void {
  editor.view.dom.focus({ preventScroll: true })
}

interface ToolButtonProps {
  label: string
  title: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
  buttonRef?: RefObject<HTMLButtonElement | null>
  hasPopup?: 'menu' | 'dialog'
  expanded?: boolean
}

function ToolButton({
  label,
  title,
  active,
  disabled,
  onClick,
  children,
  buttonRef,
  hasPopup,
  expanded
}: ToolButtonProps): React.JSX.Element {
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`tool-btn${active ? ' is-active' : ''}`}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      aria-haspopup={hasPopup}
      aria-expanded={expanded}
      title={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Divider(): React.JSX.Element {
  return <span className="tool-divider" role="separator" aria-orientation="vertical" />
}

interface ToolbarState {
  headingLevel: 0 | 1 | 2 | 3
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  code: boolean
  highlight: boolean
  textOutline: boolean
  bulletList: boolean
  orderedList: boolean
  taskList: boolean
  blockquote: boolean
  codeBlock: boolean
  link: boolean
  textColor: string
  highlightColor: string
  canUndo: boolean
  canRedo: boolean
}

const IDLE_TOOLBAR_STATE: ToolbarState = {
  headingLevel: 0,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  code: false,
  highlight: false,
  textOutline: false,
  bulletList: false,
  orderedList: false,
  taskList: false,
  blockquote: false,
  codeBlock: false,
  link: false,
  textColor: '',
  highlightColor: '',
  canUndo: false,
  canRedo: false
}

/**
 * Formatting state is read through useEditorState, so the toolbar alone
 * re-renders when the selection or marks change. With
 * shouldRerenderOnTransaction: false, the note surface stays still while typing.
 */
function selectToolbarState(editor: Editor): ToolbarState {
  const headingLevel = editor.isActive('heading', { level: 1 })
    ? 1
    : editor.isActive('heading', { level: 2 })
      ? 2
      : editor.isActive('heading', { level: 3 })
        ? 3
        : 0
  return {
    headingLevel,
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    code: editor.isActive('code'),
    highlight: editor.isActive('highlight'),
    textOutline: editor.isActive('textOutline'),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    taskList: editor.isActive('taskList'),
    blockquote: editor.isActive('blockquote'),
    codeBlock: editor.isActive('codeBlock'),
    link: editor.isActive('link'),
    textColor: String(editor.getAttributes('textStyle').color ?? ''),
    highlightColor: String(editor.getAttributes('highlight').color ?? ''),
    canUndo: editor.can().chain().focus().undo().run(),
    canRedo: editor.can().chain().focus().redo().run()
  }
}

interface LinkDialogState {
  open: boolean
  mode: 'insert' | 'edit'
  initialUrl: string
  hasSelection: boolean
}

/**
 * The formatting toolbar shared by the library workspace and floating notes.
 * Buttons suppress mousedown focus so the editor selection survives every click.
 */
export function Toolbar({ editor, onPickImage, insertingImages }: ToolbarProps): React.JSX.Element {
  const { toast } = useToast()
  const [blockOpen, setBlockOpen] = useState(false)
  const [colorOpen, setColorOpen] = useState(false)
  const [highlightOpen, setHighlightOpen] = useState(false)
  const [linkDialog, setLinkDialog] = useState<LinkDialogState>({
    open: false,
    mode: 'insert',
    initialUrl: '',
    hasSelection: false
  })

  const blockRef = useRef<HTMLButtonElement>(null)
  const colorRef = useRef<HTMLButtonElement>(null)
  const highlightRef = useRef<HTMLButtonElement>(null)

  const {
    headingLevel,
    bold,
    italic,
    underline,
    strike,
    code,
    highlight,
    textOutline,
    bulletList,
    orderedList,
    taskList,
    blockquote,
    codeBlock,
    link,
    textColor,
    highlightColor,
    canUndo,
    canRedo
  } = useEditorState({
    editor,
    selector: ({ editor: current }) => selectToolbarState(current)
  }) ?? IDLE_TOOLBAR_STATE

  const blockActions: MenuAction[] = [
    {
      id: 'paragraph',
      label: 'Paragraph',
      checked: headingLevel === 0,
      onSelect: () => {
        editor.chain().focus().setParagraph().run()
        refocusEditor(editor)
      }
    },
    {
      id: 'h1',
      label: 'Heading 1',
      checked: headingLevel === 1,
      onSelect: () => {
        editor.chain().focus().toggleHeading({ level: 1 }).run()
        refocusEditor(editor)
      }
    },
    {
      id: 'h2',
      label: 'Heading 2',
      checked: headingLevel === 2,
      onSelect: () => {
        editor.chain().focus().toggleHeading({ level: 2 }).run()
        refocusEditor(editor)
      }
    },
    {
      id: 'h3',
      label: 'Heading 3',
      checked: headingLevel === 3,
      onSelect: () => {
        editor.chain().focus().toggleHeading({ level: 3 }).run()
        refocusEditor(editor)
      }
    }
  ]

  const openLinkDialog = useCallback((): void => {
    const { from, to } = editor.state.selection
    const editing = editor.isActive('link')
    setLinkDialog({
      open: true,
      mode: editing ? 'edit' : 'insert',
      initialUrl: editing ? String(editor.getAttributes('link').href ?? '') : '',
      hasSelection: from !== to
    })
  }, [editor])

  // Ctrl/Cmd+K is registered once per toolbar; the editor is keyed per note.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openLinkDialog()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [openLinkDialog])

  const closeLinkDialog = (): void => setLinkDialog((current) => ({ ...current, open: false }))

  const submitLink = (url: string, label: string): void => {
    if (linkDialog.mode === 'edit') {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
    } else if (linkDialog.hasSelection) {
      editor.chain().focus().setLink({ href: url }).run()
    } else {
      const text = label || url
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text,
          marks: [{ type: 'link', attrs: { href: url } }]
        })
        .run()
      // Without this, typing right after the new link would extend it (autolink is inclusive).
      editor.view.dispatch(editor.state.tr.setStoredMarks([]))
    }
    closeLinkDialog()
  }

  return (
    <>
      <div
        className="toolbar"
        role="toolbar"
        aria-label="Formatting"
        onWheel={(event) => {
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            event.currentTarget.scrollLeft += event.deltaY
          }
        }}
      >
        <div className="tool-group">
          <ToolButton label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => editor.chain().focus().undo().run()}>
            <Undo2 size={17} />
          </ToolButton>
          <ToolButton label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => editor.chain().focus().redo().run()}>
            <Redo2 size={17} />
          </ToolButton>
        </div>

        <Divider />

        <div className="tool-group">
          <ToolButton
            label="Block style"
            title="Block style"
            buttonRef={blockRef}
            hasPopup="menu"
            expanded={blockOpen}
            onClick={() => setBlockOpen((open) => !open)}
          >
            {headingLevel === 1 ? <Heading1 size={17} /> : headingLevel === 2 ? <Heading2 size={17} /> : headingLevel === 3 ? <Heading3 size={17} /> : <Pilcrow size={17} />}
            <ChevronDown size={13} className="tool-caret" />
          </ToolButton>
          <Menu open={blockOpen} onClose={() => setBlockOpen(false)} anchorRef={blockRef} actions={blockActions} label="Block style" align="start" />
        </div>

        <Divider />

        <div className="tool-group">
          <ToolButton label="Bold" title="Bold (Ctrl+B)" active={bold} onClick={() => editor.chain().focus().toggleBold().run()}>
            <Bold size={17} />
          </ToolButton>
          <ToolButton label="Italic" title="Italic (Ctrl+I)" active={italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
            <Italic size={17} />
          </ToolButton>
          <ToolButton label="Underline" title="Underline (Ctrl+U)" active={underline} onClick={() => editor.chain().focus().toggleUnderline().run()}>
            <Underline size={17} />
          </ToolButton>
          <ToolButton label="Strikethrough" title="Strikethrough (Ctrl+Shift+S)" active={strike} onClick={() => editor.chain().focus().toggleStrike().run()}>
            <Strikethrough size={17} />
          </ToolButton>
          <ToolButton label="Inline code" title="Inline code (Ctrl+E)" active={code} onClick={() => editor.chain().focus().toggleCode().run()}>
            <Code size={17} />
          </ToolButton>
        </div>

        <Divider />

        <div className="tool-group">
          <ToolButton
            label="Text colour"
            title="Text colour"
            buttonRef={colorRef}
            hasPopup="dialog"
            expanded={colorOpen}
            onClick={() => setColorOpen((open) => !open)}
          >
            <Palette size={17} />
            <span className="tool-color-bar" style={{ background: textColor || 'var(--ink)' }} aria-hidden="true" />
          </ToolButton>
          <Popover open={colorOpen} anchorRef={colorRef} onClose={() => setColorOpen(false)} label="Text colour" align="start">
            <div className="palette">
              <div className="palette-heading">Text colour</div>
              <div className="swatch-grid">
                {TEXT_COLORS.map((swatch) => {
                  const active = textColor !== '' && normalizeColor(textColor) === normalizeColor(swatch.value)
                  return (
                    <button
                      key={swatch.value}
                      type="button"
                      className="text-swatch"
                      aria-label={`Text colour: ${swatch.name}`}
                      aria-pressed={active}
                      title={swatch.name}
                      onClick={() => {
                        editor.chain().focus().setColor(swatch.value).run()
                        refocusEditor(editor)
                        setColorOpen(false)
                      }}
                    >
                      <span className="swatch-dot" style={{ background: swatch.value }} aria-hidden="true" />
                      <span className="swatch-name">{swatch.name}</span>
                      {active ? <Check size={13} aria-hidden="true" /> : null}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="palette-reset"
                onClick={() => {
                  // unsetColor() leaves a textStyle mark with color: null behind,
                  // which would save empty <span> wrappers around later text.
                  // Colour is the only textStyle attribute here, so drop the mark.
                  editor.chain().focus().unsetMark('textStyle').run()
                  refocusEditor(editor)
                  setColorOpen(false)
                }}
              >
                Use default text colour
              </button>
            </div>
          </Popover>

          <ToolButton
            label="Highlight"
            title="Highlight (Ctrl+Shift+H)"
            buttonRef={highlightRef}
            hasPopup="dialog"
            expanded={highlightOpen}
            active={highlight}
            onClick={() => setHighlightOpen((open) => !open)}
          >
            <Highlighter size={17} />
          </ToolButton>
          <Popover open={highlightOpen} anchorRef={highlightRef} onClose={() => setHighlightOpen(false)} label="Highlight colour" align="start">
            <div className="palette">
              <div className="palette-heading">Highlight</div>
              <div className="swatch-grid">
                {HIGHLIGHTS.map((swatch) => {
                  const active = highlightColor !== '' && normalizeColor(highlightColor) === normalizeColor(swatch.value)
                  return (
                    <button
                      key={swatch.value}
                      type="button"
                      className="text-swatch"
                      aria-label={`Highlight: ${swatch.name}`}
                      aria-pressed={active}
                      title={swatch.name}
                      onClick={() => {
                        editor.chain().focus().unsetHighlight().setHighlight({ color: swatch.value }).run()
                        refocusEditor(editor)
                        setHighlightOpen(false)
                      }}
                    >
                      <span className="swatch-dot swatch-highlight" style={{ background: swatch.value }} aria-hidden="true">
                        Aa
                      </span>
                      <span className="swatch-name">{swatch.name}</span>
                      {active ? <Check size={13} aria-hidden="true" /> : null}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="palette-reset"
                onClick={() => {
                  editor.chain().focus().unsetHighlight().run()
                  refocusEditor(editor)
                  setHighlightOpen(false)
                }}
              >
                Remove highlight
              </button>
            </div>
          </Popover>

          <ToolButton
            label="Outline text"
            title="Outline text (Ctrl+Shift+O)"
            active={textOutline}
            onClick={() => editor.chain().focus().toggleTextOutline().run()}
          >
            <Type size={17} />
          </ToolButton>
        </div>

        <Divider />

        <div className="tool-group">
          <ToolButton label="Bullet list" title="Bullet list" active={bulletList} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List size={17} />
          </ToolButton>
          <ToolButton label="Numbered list" title="Numbered list" active={orderedList} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered size={17} />
          </ToolButton>
          <ToolButton label="Checklist" title="Checklist" active={taskList} onClick={() => editor.chain().focus().toggleTaskList().run()}>
            <ListChecks size={17} />
          </ToolButton>
          <ToolButton label="Quote" title="Quote" active={blockquote} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
            <Quote size={17} />
          </ToolButton>
          <ToolButton label="Code block" title="Code block" active={codeBlock} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
            <SquareCode size={17} />
          </ToolButton>
          <ToolButton label="Divider" title="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
            <Minus size={17} />
          </ToolButton>
        </div>

        <Divider />

        <div className="tool-group">
          <ToolButton label="Add or edit link" title="Link (Ctrl+K)" active={link} onClick={openLinkDialog}>
            <Link2 size={17} />
          </ToolButton>
          <ToolButton label="Insert image" title="Insert image" disabled={insertingImages} onClick={onPickImage}>
            {insertingImages ? <LoaderCircle size={17} className="spin" /> : <ImagePlus size={17} />}
          </ToolButton>
          <ToolButton
            label="Clear formatting"
            title="Clear formatting"
            onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          >
            <Eraser size={17} />
          </ToolButton>
        </div>
      </div>

      <LinkDialog
        open={linkDialog.open}
        mode={linkDialog.mode}
        initialUrl={linkDialog.initialUrl}
        hasSelection={linkDialog.hasSelection}
        onCancel={closeLinkDialog}
        onSubmit={submitLink}
        onRemove={() => {
          editor.chain().focus().extendMarkRange('link').unsetLink().run()
          closeLinkDialog()
        }}
        onOpen={(url) => {
          void window.hearth.openExternal(url).catch((error: unknown) => {
            toast({
              tone: 'error',
              title: 'That link could not be opened',
              description: errorMessage(error, 'Windows could not open your browser.')
            })
          })
          closeLinkDialog()
        }}
      />
    </>
  )
}
