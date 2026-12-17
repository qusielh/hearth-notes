import { Extension, Mark, mergeAttributes } from '@tiptap/core'
import Image from '@tiptap/extension-image'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { parseAttachmentUrl } from '@shared/attachments'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textOutline: {
      /** Toggles the outlined-glyph mark on the current selection or stored marks. */
      toggleTextOutline: () => ReturnType
    }
  }
}

/**
 * Outlined text is a real mark (not a CSS class on the whole note) so it can be
 * toggled per phrase, copied within the editor, undone, and saved as
 * <span data-outline="true">.
 */
export const TextOutline = Mark.create({
  name: 'textOutline',
  inclusive: true,

  parseHTML() {
    return [{ tag: 'span[data-outline="true"]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes({ 'data-outline': 'true' }, HTMLAttributes), 0]
  },

  addCommands() {
    return {
      toggleTextOutline:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name)
    }
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-O': () => this.editor.commands.toggleTextOutline()
    }
  }
})

/**
 * Images may only come from Hearth's own attachment protocol. Remote, data:,
 * file:, and SVG sources are dropped during parsing, and rendering refuses any
 * source that does not pass the shared attachment URL validator.
 */
export const LocalImage = Image.extend({
  parseHTML() {
    return [
      {
        tag: 'img[src]',
        getAttrs: (element) => {
          const image = element as HTMLImageElement
          const src = image.getAttribute('src') ?? ''
          if (!parseAttachmentUrl(src)) {
            return false
          }
          return {
            src,
            alt: image.getAttribute('alt') ?? '',
            title: image.getAttribute('title')
          }
        }
      }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    const src = typeof HTMLAttributes.src === 'string' ? HTMLAttributes.src : ''
    if (!parseAttachmentUrl(src)) {
      return ['span', { class: 'missing-image' }, 'Image unavailable']
    }
    return ['img', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes)]
  }
})

/**
 * Block atoms such as images and rules at the very end of a document leave no
 * place for a caret after them. A trailing empty paragraph keeps the note
 * writable after an image without a custom click target.
 */
export const TrailingParagraph = Extension.create({
  name: 'trailingParagraph',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('hearth-trailing-paragraph'),
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((transaction) => transaction.docChanged)) {
            return null
          }
          const { doc, schema, tr } = newState
          if (doc.childCount === 0 || doc.lastChild?.type === schema.nodes.paragraph) {
            return null
          }
          return tr.insert(doc.content.size, schema.nodes.paragraph.create())
        }
      })
    ]
  }
})
