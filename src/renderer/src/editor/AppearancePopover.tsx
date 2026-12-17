import { useRef, useState } from 'react'
import { Check, ChevronDown, Palette } from 'lucide-react'
import { NOTE_COLORS, NOTE_OUTLINES, type NoteColor, type NoteOutline } from '@shared/types'
import { OUTLINE_META, TONE_META } from '@shared/tones'
import { Popover } from '../ui/Popover'

interface AppearancePopoverProps {
  tone: NoteColor
  outline: NoteOutline
  onTone: (tone: NoteColor) => void
  onOutline: (outline: NoteOutline) => void
}

/** Tone and outline picker shared by the library workspace and floating windows. */
export function AppearancePopover({
  tone,
  outline,
  onTone,
  onOutline
}: AppearancePopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="ws-action-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Tone and outline"
        onClick={() => setOpen((current) => !current)}
      >
        <Palette size={15} aria-hidden="true" />
        <span>Customise</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      <Popover open={open} anchorRef={triggerRef} onClose={() => setOpen(false)} label="Customise note" align="end" className="appearance-popover">
        <div className="appearance-panel">
          <div className="palette-heading">Note tone</div>
          <div className="tone-grid" role="group" aria-label="Note tone">
            {NOTE_COLORS.map((key) => {
              const active = key === tone
              const label = TONE_META[key].label
              return (
                <button
                  key={key}
                  type="button"
                  className="tone-option"
                  data-tone={key}
                  aria-label={`Tone: ${label}`}
                  aria-pressed={active}
                  title={`${label} — ${TONE_META[key].description}`}
                  onClick={() => onTone(key)}
                >
                  <span className="tone-swatch" aria-hidden="true">
                    <span className="tone-swatch-dot" />
                  </span>
                  <span className="tone-name">{label}</span>
                  {active ? <Check size={13} aria-hidden="true" /> : null}
                </button>
              )
            })}
          </div>

          <div className="palette-heading">Outline</div>
          <div className="outline-grid" role="group" aria-label="Note outline">
            {NOTE_OUTLINES.map((key) => {
              const active = key === outline
              const label = OUTLINE_META[key].label
              return (
                <button
                  key={key}
                  type="button"
                  className="outline-option"
                  aria-label={`Outline: ${label}`}
                  aria-pressed={active}
                  title={OUTLINE_META[key].description}
                  onClick={() => onOutline(key)}
                >
                  <span
                    className="outline-preview outlined"
                    data-tone={tone}
                    data-outline={key}
                    aria-hidden="true"
                  />
                  <span className="outline-name">{label}</span>
                  {active ? <Check size={13} aria-hidden="true" /> : null}
                </button>
              )
            })}
          </div>
          <div className="appearance-foot">
            <span>The tone tints the card, editor, and window controls.</span>
            <button type="button" className="palette-reset" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        </div>
      </Popover>
    </>
  )
}
