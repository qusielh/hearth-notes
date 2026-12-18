# Hearth Notes — Product and Build Plan

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-18 @ `369956c` (source, tests, and measured performance on the built app; the packaged v0.1.0 evidence from 2026-12-17 remains the release record)
- **Audience:** the owner, maintainers, and agents
- **Related:** [`INDEX.md`](INDEX.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DECISIONS.md`](DECISIONS.md), [`STATE.md`](STATE.md), [`PERFORMANCE.md`](PERFORMANCE.md)

This document began as the build contract for Hearth Notes, a native Windows desktop notes application, and records every surface and behaviour so that nothing is left to improvisation. It was reconciled on 2026-12-17 to the implemented behaviour at `34df856`: the palette is the muted blue-grey "mist" family (ADR-0003), the IPC list matches `src/shared/channels.ts`, UI copy matches the components, and test figures match the verified run. It was reconciled again on 2026-12-18 to the unreleased `dev` work at `369956c`: neutral copy, integer 1 px edges, deferred editor serialization, prewarmed floating windows, the fade merge-back with the library cache, the 28-channel IPC contract, the invisible E2E mode with a virtual cursor, and measured performance in `PERFORMANCE.md` (ADR-0008 to ADR-0011). Section 13 keeps the packaged v0.1.0 verification from the code tree at `e9a0b15` as dated history. Implementation truth lives in `STATE.md`; measured results live in `PERFORMANCE.md`; rationale lives in `DECISIONS.md`.

## 1. Product definition

Hearth is a private, local-first notebook with a dark, slightly cool blue-grey interface. A note is written in a rich editor, coloured and outlined like a card on a desk, and can be lifted out of the library into its own always-available window. Closing the library does not quit Hearth: the tray and any floating notes remain. The app is a native Windows desktop application, not a web page in a chrome box.

Hearth is not a website, not an Electron-wrapped remote page, and not a synced service. It has no account, no telemetry, no network calls for content, and no cloud dependency.

## 2. Experience principles

1. **Uncluttered by default.** Dark, muted blue-grey surfaces, one accent family, soft radii, gentle motion, no visual noise.
2. **The writing is the hero.** Chrome recedes; typography is legible; toolbar labels stay out of the way until needed.
3. **Safe by construction.** Autosave, atomic JSON writes, last-good backup, flush-on-close, and one editor per note.
4. **Native where it matters.** Windows title-bar overlay controls, taskbar grouping, taskbar preview titles and icons, jump list, Start-menu entry, tray, Alt-Tab identity, and Snap Layouts.
5. **No hidden dead ends.** Destructive actions ask first; failures explain themselves and offer a next step.
6. **Local and portable.** One data folder holds the JSON notebook and image attachments; copying that folder is a complete backup.

## 3. Visual system

### 3.1 Typography

- **UI and note body:** Nunito Variable, a rounded sans-serif with strong legibility. This is the default UI and body font.
- **Display, note titles, editor headings:** Fraunces Variable, an editorial serif used sparingly for titles and headings.
- Fonts are bundled locally through Fontsource packages. There is no runtime font download.
- Base editor size is 17px with 1.75 line height; titles are fluid but capped around 42px. Minimum body size is never below 14px.
- Inline code and code blocks use `Cascadia Code`, `Consolas`, then monospace fallbacks.

### 3.2 Colour tokens

The dark "mist" theme is fixed for v0.1.0 and defined in `src/renderer/src/styles/tokens.css`.

| Token | Value | Use |
|---|---|---|
| `--bg-0` | `#0f1318` | outermost window base |
| `--bg-1` | `#151b22` | sidebar and raised chrome |
| `--bg-2` | `#1c242d` | cards, inputs, popovers |
| `--bg-3` | `#26313d` | hover and selected chrome |
| `--ink` | `#e9eef4` | primary text |
| `--ink-soft` | `#bfcbd7` | secondary text |
| `--ink-muted` | `#8797a8` | metadata and placeholders |
| `--line` | `rgba(214, 226, 240, 0.12)` | separators |
| `--line-strong` | `rgba(214, 226, 240, 0.22)` | stronger borders |
| `--accent` | `#7f97b0` | primary muted blue-grey action and focus |
| `--accent-strong` | `#a3b9cf` | hover and active marks |
| `--accent-soft` | `rgba(127, 151, 176, 0.16)` | soft accent wash |
| `--accent-ink` | `#0d141c` | text on accent surfaces |
| `--danger` | `#e58b7f` | delete and destructive confirmation |
| `--ok` | `#a9d3ae` | saved and positive status |

### 3.3 Note tones

Every note has a tone that tints its card and editor room. Each tone supplies a background gradient, card surface, border colour, accent, a broad window colour, and a native title-bar overlay base in `TONE_META` (`src/shared/tones.ts`) so window controls blend with the note.

| Key | Name | Description |
|---|---|---|
| `mist` | Mist | Blue-grey |
| `rose` | Rosewood | Dusty pink |
| `sage` | Sage | Muted green |
| `sky` | Rain Sky | Muted blue |
| `lavender` | Lavender | Soft violet |
| `clay` | Terracotta | Warm terracotta |
| `cocoa` | Cocoa | Dark brown |
| `moon` | Moon | Neutral grey |

The descriptions are plain colour names. The picker tooltip reads `<Name> — <description>`, and the panel footer reads `The tone tints the card, editor, and window controls.` with a `Done` button. `mist` is the cool blue-grey neutral; `clay` and `cocoa` remain the two warm tones by design.

Tones are dark, not pastel cards. Contrast for primary text stays at accessible levels on every tone. Tones never encode meaning by colour alone: each swatch has a name and tooltip. The seeded welcome note is pinned and uses `mist`. When a new note is created without an explicit tone, main picks `NOTE_COLORS[notes.length % 8]`, so an empty shelf yields `mist` and a shelf holding the welcome note yields `rose` for the next created note; the cycle continues as notes are added.

### 3.4 Note outlines

The outline style applies to the note card and the editor frame.

- **Soft** — `1 px solid border`; a 1 px solid tone border. Default.
- **Stitched** — `1 px dashed border`; a 1 px dashed stronger-tone border.
- **Double** — `3 px double border`; a 3 px double stronger-tone border.
- **Bare** — `No border`; the border is transparent while spacing and shadow remain.

The picker shows a preview swatch per outline with the description as its tooltip. Borders and the outline-text stroke use integer 1 px values so edges align to device pixels instead of blurring across fractional pixels, and the CSS font-smoothing and `text-rendering` hints were removed so Chromium rasterises text natively.

### 3.5 Shape, depth, and motion

- Radii: 14px for controls, 20px for cards, 26px for the editor well, 999px for chips.
- Shadows are soft and cool-black (`rgba(3, 6, 10, ...)`), never harsh pure black.
- Motion is 120–220ms with ease-out; `prefers-reduced-motion: reduce` disables transforms and smooth scrolling.
- Focus rings are 2px accent rings with 2px offset, always visible for keyboard users.
- Scrollbars are thin, cool-toned, and styled in WebKit/Chromium. They stay out of the way.

### 3.6 Background atmosphere

The library uses layered radial gradients over the dark blue-grey base. No animated background, no particles, no noise images. A subtle static grain can be drawn with a CSS gradient if it remains crisp at 100% scaling.

## 4. App surfaces

### 4.1 Native identity and Windows integration

Hearth must look like Hearth everywhere Windows shows it.

| Surface | Treatment |
|---|---|
| Executable (`Hearth.exe`) | Embedded multi-size `.ico` generated from `resources/icon.svg` |
| Installer and uninstaller | Same `.ico` via electron-builder |
| Desktop and Start-menu shortcut | Name `Hearth`, same icon, AppUserModelID `com.qusie.hearth` |
| Taskbar button | Bundled icon, grouped under the same AppUserModelID |
| Taskbar hover preview / Alt-Tab | Window title (`Hearth` or `<note title> — Hearth`) and Hearth icon |
| Window itself | Our icon in the custom title bar; native overlay controls at top right |
| System tray | Simplified mug glyph readable on dark and light taskbars; tooltip `Hearth Notes` |
| Notifications | Notifications use the Hearth app identity; the first hide-to-tray notice is shown once |
| Jump list | `New note` (`--new-note`) and `Open Hearth` tasks, registered only when packaged on Windows |
| Start-menu search | Finds the installed `Hearth` app shortcut with icon and correct name |
| About | In-app About dialog repeats the icon, name, version, and data-folder location |

Settings that enforce this:

- `app.setName('Hearth')` before reading userData.
- `app.setAppUserModelId('com.qusie.hearth')` on Windows before ready.
- `BrowserWindow.icon` points to the bundled 256px icon for every window.
- Window titles update when a floating note's title changes.
- Installer uses `createStartMenuShortcut`, `createDesktopShortcut`, and `shortcutName: Hearth`.

There is no browser tab strip, address bar, or web chrome. The HTML file has no favicon link; each native window receives `icon: appIcon` (bundled `resources/icon.png`), and the packaged app uses the embedded `build/icon.ico` for the executable, installer, and shortcuts. The product is an `.exe`.

### 4.2 Library window (main window)

Default size 1240×800, minimum 940×620. Remember bounds and maximised state. A hidden 52px title bar is used with native Windows overlay controls.

**Top bar**

- Left: Hearth brand mark and wordmark `Hearth`. There is no subtitle or tagline.
- Centre: search field with a magnifier icon, placeholder `Search notes and text`, accessible label `Search notes`, and a `Ctrl F` hint (replaced by a clear button while a query is present).
- Right: `New note` button with a plus icon and a `Ctrl N` hint, then safe space for the native window controls.
- The empty regions drag the window; inputs and buttons do not.

**Sidebar (fixed shelf column)**

- Header: filter chips `All` (total note count) and `Pinned` (pinned count). There is no separate "Your notes" heading.
- Scrollable note card shelf, pinned first then most recently updated.
- Every card shows title, plain-text excerpt, relative update time, a pin marker if pinned, an image marker if the note contains images, a `Floating` label if it has its own window, a sibling Float icon button (focuses the window when already floating), and a drag affordance.
- Empty shelf: `No notes yet` / `Create a note to get started.`
- No search results: `Nothing matches` / `No notes contain “<query>”.` and a `Show all notes` action.
- Pinned filter empty: `Nothing pinned yet` / `Pin a note from its workspace to keep it at the top of the shelf.` and `Show all notes`.
- Footer: `Drag a card out to float it` plus an About Hearth (info) button.
- Card hover, selected, dragging, floating, and focus states are all distinct.

**Editor pane**

- If no notes: mug illustration, `No notes yet`, the paragraph `Write lists, plans, and notes in the editor. Add images, links, colours, outlines, and highlights, then float a note into its own window when you want it beside other work.`, `Write your first note`, and `About Hearth`.
- If a note is selected and not floating: the note workspace.
- If the selected note is floating: a placeholder reading `“<title>” is floating` with the explanation `This note is open in its own window, so the library is not editing it. Bring it back whenever you would like to work on it here again.` plus `Focus note window` and `Bring back to library` actions. The library never edits a floating note concurrently and drops its editor when a note floats; if a bring-back is refused because the floating window could not close, the library also drops any cached copy handed over by `notes:returned`.
- If no note is selected: `Pick a note from the shelf`, the paragraph `Choose a card on the left to read and edit it here, or start a new note.`, and a `New note` action. While loading: `Opening note…` / `Preparing note…`. If loading fails: `This note could not be opened` with `Try again`.
- If the selected note was deleted: selection moves to the next available note in the visible sorted list, else the previous one, else the empty state.

**Note workspace header**

- Title input: borderless, large Fraunces, placeholder `Untitled note`, single-line with horizontal scroll, `dir="auto"`, 200-character limit.
- Meta row: tone dot, `Edited <relative time>`, live save status (`Saved`, `Saving…`, `Unsaved changes`, or `Couldn't save` with `Retry`), word count, and image count when images are present.
- Actions: pin/unpin (`Pin`/`Pinned`), `Customise` (tone and outline popover), `Float note` (busy label `Floating…`; saves first, then opens its own window; hovering or focusing it prewarms a hidden window shell), and the overflow menu (`More note actions`) containing `About Hearth`, `Open data folder`, and `Delete note`.

**Toolbar**

A sticky, horizontally scrollable two-row-safe toolbar sits above the editor. On wide windows it fits in one row. Groups are separated by thin dividers:

1. Undo, Redo.
2. Block style menu: Paragraph, Heading 1, Heading 2, Heading 3.
3. Bold, Italic, Underline, Strikethrough, Inline code.
4. Text colour palette; Highlight palette; Outline text mark.
5. Bullet list, Numbered list, Checklist, Quote, Code block, Divider.
6. Insert/edit link; Insert image; Clear formatting.

Every button has an `aria-label`, an accessible name, an active state, and a tooltip with the shortcut where one exists.

**Editor well**

- A centred column with comfortable measure (max-width 780px), padding, and the selected tone background.
- The outline style applies to the well border.
- Images are inserted in the document flow, rounded, bounded to column width, with subtle borders and shadows.
- A footer line under the document is not present; the word count and save status live in the workspace meta row (the editor footer and its tagline were removed).
- The editor scrolls independently of the toolbar.

### 4.3 Floating note window

Default size 470×640, minimum 360×460, remembers its last bounds per note. It has its own taskbar entry and a meaningful title.

**Prewarm and promotion**

- Hovering, focusing, or starting a card drag on a Float control calls `notes:prewarm-window` for a note that is not already floating. Main keeps at most one hidden shell (`PREWARM_TTL_MS = 15000`): a real `BrowserWindow` with bounds, tone background/overlay, role, and guards that loads `?window=note&id=<id>&prewarm=1`. It is not shown, is not in the floating list, saves no bounds, and broadcasts nothing.
- The shell subscribes to `notes:window-start` and invokes `notes:window-ready`. When the user actually floats the note, `openNoteWindow` promotes the shell: it applies fresh bounds and metadata, delivers the freshly read note through `notes:window-start`, and reveals the window only after the renderer reports `notes:window-ready` with the note rendered (1500 ms safety fallback).
- The prewarm is cancelled on an inside drop, drag end, failed save/float, note deletion, hiding the library, quit, 15 s expiry, or replacement by a newer prewarm. A failed prewarm is ignored; a later Float click creates a normal window. Promotion reuses the loaded shell rather than creating a second window.
- Without a prewarm, the window is created normally and shown on `ready-to-show`.

**Title bar (48px, hidden native bar with overlay controls)**

- Left: mini Hearth mark and small label `Floating note`; the whole bar is draggable.
- Right before the native controls: `Always on top` toggle (pin icon, pressed state), `More` menu, and safe spacing for native controls. Minimise and close are native.
- Native overlay colour matches the note tone so the controls do not sit on a mismatched stripe.

**Content**

- Compact title input, same Fraunces style, with `Edited <relative time>`, a `Tone · Outline` label (for example `Mist · Soft`), image count when present, and the `Customise` popover.
- The same rich toolbar, horizontally scrollable in a slim sticky strip.
- The same editor well, without the giant header, filling the rest of the window.
- Footer: save status with `Retry` on failure, word count, and an `Open library` button.
- Note actions menu: `Open Hearth`, `Bring note back to library`, `Delete note`.
- Window entrance and exit are opacity-only animations; `prefers-reduced-motion` removes them.
- Closing the window flushes pending edits, closes the window, removes the floating entry, and keeps Hearth alive in the tray and library state. If the library is hidden, it stays hidden. `Ctrl+W` saves and closes; `Ctrl+N` saves and opens a new floating note. If a save fails, the window stays open with `Couldn't save` and a toast tells the user to retry.
- `Bring note back to library` saves, sends `notes:closing` so the window fades out over 130 ms (`NOTE_EXIT_MS = 140`), flushes again, hands the fresh saved note to the library through `notes:returned`, then closes the window with an event-based wait (`closeNoteWindowAndWait`: `closed` versus the renderer's `will-prevent-unload` refusal, `NOTE_CLOSE_SETTLE_MS = 1500`). The library selects that note and renders it immediately without an `Opening note…` placeholder. If the window refuses to close, it stays open, main rebroadcasts `floating:changed` so the library drops the cached copy, and the library reports `This note could not be saved, so its window is still open. Retry the save there, then bring it back again.`

Floating windows are unique per note. Opening an already floating note focuses its existing window.

### 4.4 Tray and background lifecycle

- Hearth uses `Tray` with `resources/tray.png` (and 2x asset), tooltip `Hearth Notes`.
- Left-click (or double-click where delivered) opens/focuses the library.
- Context menu:
  - `Open Hearth`
  - `New note` (creates a fresh note and opens it directly as a floating window for quick capture)
  - `Floating notes` submenu listing open notes by title; choosing one focuses it; a disabled `No floating notes` item appears otherwise
  - separator
  - `Quit Hearth`
- The native window close button on the library hides it to the tray rather than quitting and cancels any hidden prewarm shell. The first time this happens, show one native notification explaining that Hearth keeps running in the tray (copy in section 4.4); remember that it was shown.
- If no windows are visible, Hearth remains in the tray. `Quit Hearth` is the only path that exits normally.
- `Quit Hearth` cancels any hidden prewarm shell, flushes every window through the `window:flush-request` / `window:flush-done` handshake (up to 1.5 s per window in parallel), waits for the store write queue, force-destroys remaining windows, destroys the tray, and calls `app.quit()`. If a flush fails, a native error dialog offers `Keep Hearth open` (default) or `Quit anyway`; `app.on('before-quit')` routes every guarded quit path through the same `requestQuit()` flow.
- The first hide shows one native notification titled `Hearth is running in the tray` with the body `Click the tray icon to reopen the library. Floating notes stay open; right-click the tray icon to quit Hearth.`; the hint state is remembered in `trayHintShown` and is suppressed under `HEARTH_E2E=1`.
- Clicking the tray icon (or double-clicking) while the library is open brings it to front; if minimised, restores it. The tray `Floating notes` submenu lists open notes by title (truncated to 42 characters) and focuses the chosen window; it shows a disabled `No floating notes` item when none are open.

### 4.5 Dialogs and overlays

- **Link dialog** (native `<dialog>`): title `Add a link` in insert mode and `Edit link` in edit mode; URL field (`Web address`, placeholder `https://example.com`, hint `http, https, and mailto links are allowed.`), optional `Link text (optional)` field (placeholder `Leave empty to show the address`) only when inserting at a bare cursor, inline validation errors in `.field-error[role="alert"]`, `Cancel`, and `Add link` / `Save link`. In edit mode it also offers `Remove link` and `Open`. It opens on `Ctrl+K` or the toolbar link button. Inserting at a bare cursor uses the label when given, otherwise the URL as the link text, and clears stored marks so following typing does not extend the link.
- **Delete confirmation** (native `<dialog>`): title `Delete this note?`, names the note in `“Title” will be removed from this PC, along with any images attached to it. This cannot be undone.`, explains attachments are removed, focuses `Cancel` initially, has a destructive `Delete note` button (busy label `Deleting…`), shows errors inline with `role="alert"`, and cancels on `Escape`.
- **About dialog**: Hearth mark, `Hearth`, `Version <x>`, the paragraph `A local-first notebook for Windows. Notes and images are stored in one folder on this PC; Hearth has no account, no telemetry, and makes no network calls for note content.`, the `Data folder` label with the path, `Open data folder`, and `Close` (initial focus).
- **Recovery banner**: appears in the library when the store loaded from backup or started fresh, shows the store's notice text, an `Open data folder` action, and a `Dismiss recovery notice` button.
- **Popovers and menus** (block style, text colour, highlight, tone/outline, overflow menus): close on outside pointer-down and `Escape`, restore focus to their trigger; button labels carry accessible names.
- **Toasts**: bottom-centre `toast-region` with `aria-live="polite"`, max three visible, default duration 4200ms and error duration 6000ms, optional action button (for example `Retry`).
- **Drag-out hint**: while a card is being dragged, a floating pill at the bottom reads `Drop outside Hearth to float this note` and changes to `Release to float this note` when the pointer leaves the window.
- **Empty-library hints**: dropping non-image files onto the library shows the toast `Drop images onto the editor` with `Images can only be added inside the writing area of a note.`

## 5. Rich text specification

| Feature | Behaviour | Shortcut |
|---|---|---|
| Paragraph, H1–H3 | Block style menu; Markdown input rules (`# `, `## `, `### `) | — |
| Bold / Italic / Underline / Strike | Toggle marks, active toolbar state | `Ctrl B` / `Ctrl I` / `Ctrl U` / `Ctrl Shift S` |
| Inline code / Code block | Inline monospace mark and a monospace block | `Ctrl E` / toolbar for code block |
| Bullet / Numbered list | Standard nested lists | Markdown input rules |
| Checklist | Interactive checkboxes; checked items dim and strike | — |
| Quote | Tone-tinted left rule, italic serif feel | Markdown `> ` |
| Divider | Horizontal rule | Markdown `---` |
| Text colour | Seven readable cool/soft colours plus reset to default | — |
| Highlight | Eight translucent marker colours plus remove | `Ctrl Shift H` |
| Outline text | Character mark that draws a stroked glyph in the current text colour; toggles on/off | `Ctrl Shift O` |
| Link | Validate and normalise URL; render `target=_blank`; `Ctrl+Click` opens in default browser; `Ctrl K` edits | `Ctrl K` |
| Images | Upload/paste/drop, convert, store as attachment, insert | — |
| Clear formatting | Removes marks on selection and turns blocks to paragraph | — |

### 5.1 Text colour palette

Default reset (removes the text-style mark) plus Mist `#8ea7bf`, Rose `#f0a3ad`, Sage `#a9d3ae`, Sky `#9cc7ea`, Lavender `#c5b4f2`, Peach `#f3b58f`, Chalk `#fff7ec`. Every colour must remain legible on all eight dark tones. Highlight backgrounds use eight translucent colours (Mist, Rose, Sage, Sky, Lavender, Peach, Butter, and Sea glass) plus a remove action, so text stays readable.

### 5.2 Outline text mark

A custom Tiptap mark renders `<span data-outline="true">`. The CSS sets `-webkit-text-fill-color: transparent`, `-webkit-text-stroke-width: 1px`, and `-webkit-text-stroke-color: currentColor` (on the span and its descendants), so the glyph edge reads as outlined in whatever text colour is active on every tone. The mark is included in saved HTML, copy/paste within the app, and undo/redo; `Ctrl Shift O` toggles it.

### 5.3 Links

- Accepted schemes: `http:`, `https:`, `mailto:` only.
- Input without a scheme gets `https://` when it looks like a host or `www.` address.
- `mailto:` requires a syntactically valid email address.
- `javascript:`, `data:`, `file:`, `vbscript:`, `blob:`, `about:`, `chrome:`, `chrome-extension:`, `ms-msdt:`, `shell:`, and unknown schemes are rejected with a specific inline message (for example `That link type is not allowed. Use an http, https, or mailto link.`).
- Links are never opened inside Electron. Main validates the scheme again before calling `shell.openExternal`.
- Autolink and link-on-paste are enabled. Pasted remote images are not accepted by the custom image extension.
- Hover title on a rendered link: `Ctrl+click to open`.

### 5.4 Images

- Sources: file picker, paste from clipboard, drag-and-drop onto the editor. Multiple files are processed in order.
- Remote `<img>` tags in pasted HTML are not kept: the custom `LocalImage` extension accepts only `hearth-asset://local/<noteId>/<uuid>.<ext>` sources and renders everything else as `Image unavailable` without requesting it.
- Accepted input MIME types: PNG, JPEG, WebP, GIF. SVG is intentionally rejected because it can carry script.
- PNG/JPEG/WebP are decoded with `createImageBitmap`, scaled to fit within 1800×1800, and encoded as WebP at quality 0.86, with JPEG fallback if WebP encoding fails.
- GIFs up to 8MB are stored unchanged so animation survives; larger GIFs are rejected with a clear message.
- Input files over 25MB are rejected before decoding. Final upload bytes are capped at 15MB in main as a second guard.
- Images are stored at `<userData>/attachments/<noteId>/<uuid>.<ext>` and referenced as `hearth-asset://local/<noteId>/<filename>`.
- The custom protocol serves only files inside the attachments directory, validates note and file names, returns correct MIME types and `Cache-Control: no-cache`, and returns 404 for missing files.
- Each inserted image gets alt text from the filename without extension.
- If an image upload fails, the note is unchanged and a toast explains why.
- Deleting a note removes its attachment folder. Startup garbage collection removes attachment files no longer referenced by their note and folders for notes that no longer exist.
- Typing never rewrites image bytes to the notes JSON.

### 5.5 Save behaviour

- Edits set local state to `Unsaved changes`, then debounce 450ms and call `notes:update`.
- Editor serialization (`getHTML`/`getText`), clamping, and word/image counts are deferred 140ms after the last edit (`SERIALIZE_DEBOUNCE_MS`) and flushed synchronously before any save, blur, close, return, hide, unmount, or discard, so the deferral never changes the saved content.
- Concurrent edit bursts are serialised; only one update is in flight at a time, and further edits merge and run after it.
- `Saved` appears only after main confirms the JSON write.
- On failure, the pending patch is restored, status shows `Couldn't save`, and Retry calls save immediately. The next edit also retries.
- Switching notes, detaching, returning to library, blurring the window, hiding the library, and every close/quit path call `saveNow()` or the main flush handshake.
- Empty content is normalised to `<p></p>`.
- Main clamps title to 200 characters, plain text to 40,000 characters, and content to 20MB. Oversized patches are rejected.

## 6. Data model and persistence

### 6.1 Files

```
%APPDATA%\Hearth\
  notes.json               current state
  notes.json.tmp           transient atomic-write file
  notes.backup.json        last-known-good copy
  attachments\
    <noteId>\
      <uuid>.webp|jpg|png|gif
```

Tests and development can override the data directory with `HEARTH_USER_DATA` before paths are read. The test-only switches `HEARTH_E2E=1` (suppresses the first-hide tray notification) and `HEARTH_TEST_INVISIBLE=1` (honored only with `HEARTH_E2E=1`; transparent, click-through, non-focusable windows plus a virtual main-process cursor) never apply in normal use and are documented in `DEVNOTES.md`.

### 6.2 Schema

```ts
interface PersistedState {
  version: 1
  notes: Note[]
  settings: {
    libraryBounds?: { x: number; y: number; width: number; height: number }
    libraryMaximized: boolean
    lastSelectedNoteId: string | null
    trayHintShown: boolean
    seeded: boolean
  }
}

interface Note {
  id: string                 // crypto.randomUUID()
  title: string
  content: string            // Tiptap HTML, asset URLs for images
  plainText: string          // editor.getText(), used for excerpts/search/word count
  color: NoteColor           // mist | rose | sage | sky | lavender | clay | cocoa | moon
  outline: NoteOutline       // soft | stitched | double | bare
  pinned: boolean
  createdAt: string          // ISO timestamp
  updatedAt: string          // ISO timestamp
  alwaysOnTop: boolean
  bounds?: { x: number; y: number; width: number; height: number }
}
```

Summaries sent to the library omit `content`, `alwaysOnTop`, and `bounds`, and add `hasImages`.

### 6.3 Store rules

- `NotesStore` is a pure Node class with no Electron imports so it can be unit-tested.
- All mutations happen on the main process only. Renderers request changes through validated IPC.
- Writes use temp-file + backup-copy + atomic rename. Writes are queued and coalesced; a newer state never overtakes an older one.
- On load: valid `notes.json` wins; otherwise a valid `notes.backup.json` is restored with a user-visible recovery notice; otherwise the damaged file is renamed `notes.corrupt-<timestamp>.json`, a fresh state is started, and a notice is shown.
- A missing state on first run seeds one welcome note unless `seeded` is already true. Deleting every note never re-seeds.
- `updatedAt` changes for title, content, plain text, tone, and outline. Pin, always-on-top, and window-bounds changes do not bump it.
- Lists sort pinned first, then `updatedAt` descending, then id for deterministic ties.
- Window bounds are clamped to the nearest visible display when a window is created. Off-screen coordinates are corrected.
- `lastSelectedNoteId` is remembered and falls back to the first note when invalid.

## 7. Window and process architecture

### 7.1 Main process responsibilities

- Single-instance lock. A second launch focuses/restores the library or opens the requested note, then exits.
- Owns `NotesStore`, `Attachments`, window registry, tray, jump list, protocol handler, native notifications, and all external-link opening.
- Tracks exactly one library window, a `Map<noteId, BrowserWindow>` of floating notes, and at most one hidden prewarm shell (15 s TTL) that is promoted on Float and cancelled on drag-in, drag end, failed save/float, delete, library hide, quit, expiry, or replacement.
- Broadcasting: after create/update/delete, sends fresh summaries (`notes:changed`) to every live window; `floating:changed` sends the list of open note ids. Deleting a floating note schedules a forced window destroy about 60 ms after the delete IPC result so the caller can receive it and a stale `beforeunload` guard cannot strand the window.
- Enforces single-writer: the library cannot update a floating note; a floating window can only update its own note.
- Returning a note to the library flushes, fades the floating window for 130 ms through `notes:closing`, flushes again, hands the fresh note to the library through `notes:returned`, and closes the window with event-based detection (`closeNoteWindowAndWait`: `closed` versus `will-prevent-unload`, 1500 ms safety). A refused close keeps the window open and triggers a `floating:changed` rebroadcast so the library drops the cached copy.
- Provides a flush handshake: main sends `window:flush-request`; renderer runs `saveNow()` and always replies `window:flush-done`; main waits up to 1500ms.
- Handles close policy: library `close` is prevented and hidden; note `close` is prevented until flushed, then closed and awaited via `closeNoteWindowAndWait`; quit sets `isQuitting` after flushing all windows and the store.
- Updates native title, always-on-top state, and the Windows title-bar overlay colour (`applyNoteWindowMeta`) when a floating note is updated.

### 7.2 Preload bridge

A context-isolated, sandboxed preload exposes one frozen `window.hearth` object. It contains only named methods for the operations in this plan; no raw `ipcRenderer`, `fs`, `path`, or shell is exposed. Every listener registration returns an unsubscribe function. Channel names are constants shared by main and preload.

### 7.3 Renderer routes

One Vite renderer is used by two window modes chosen by query string:

- `?window=library` renders `LibraryWindow`. Main always loads the library with this query.
- `?window=note&id=<uuid>` renders `NoteWindow`. A prewarm shell uses `?window=note&id=<uuid>&prewarm=1`; it renders an empty tone backdrop, subscribes to `notes:window-start`, and reports readiness through `notes:window-ready`.
- Any other URL falls back to the library.

Both import the same design tokens, editor, toolbar, appearance popover, dialogs, and save hook. There is no router and no page navigation.

### 7.4 Command-line and jump-list behaviour

- `--note=<id>` or `--note <id>` opens only that floating note window (plus tray, no library), if the note exists. Invalid ids fall back to the library.
- `--new-note` creates a note and opens it as a floating window. Used by the jump-list task and tray.
- No arguments opens the library.
- In dev, the same arguments after the Vite entry work. Packaged `Hearth.exe` is the primary target.

## 8. IPC contract

Channel names are the constants in `src/shared/channels.ts` (`IPC`). There are 28 channels: 20 `invoke` handlers, 1 renderer-to-main send, and 7 main-to-renderer events.

| Channel | Direction | Purpose | Validation / notes |
|---|---|---|---|
| `app:bootstrap` | invoke | Summaries, settings, floating ids, version, recovery notice | Both roles; `notice` is returned only to the library |
| `app:info` | invoke | App name, version, and `userData` path for About | No role check; returns only name/version/dataPath |
| `app:open-data-folder` | invoke | Reveal the `userData` folder in Explorer | No role check; reads no note content |
| `notes:get` | invoke | Full note by id | Role checked; a note window may read only its own id |
| `notes:create` | invoke | Create a note in the library | Library only; optional colour must be in `NOTE_COLORS`, else main picks the next tone |
| `notes:update` | invoke | Validated patch, flush, broadcast | Role + `requireEditableNote` + `sanitizePatch`; library rejected while the note floats |
| `notes:delete` | invoke | Remove note, attachments, prewarm, and floating window | Library or that note's own window; cancels any prewarm; floating window force-destroyed ~60 ms after the IPC result |
| `notes:detach-from-drag` | invoke | Float a dragged note if the cursor is outside the library | Library only; main checks `currentCursorPoint()` (real OS cursor, or test-only `__hearthE2ECursor`) against the library bounds; inside cancels any prewarm and returns false |
| `notes:prewarm-window` | invoke | Create or replace the single hidden 15 s prewarm shell for a note | Library only; note must exist, must not be floating, and must not already be prewarmed; no broadcast, no bounds saved; a failed prewarm is ignored |
| `notes:cancel-prewarm` | invoke | Destroy the hidden prewarm shell for a note | Library only; ignored for other roles and unknown ids |
| `notes:window-ready` | invoke | Shell subscribed, or promoted note committed | Note-role only; marks the sender's own prewarm ready or reveals the sender's own promoted window; library senders are ignored |
| `notes:open-window` | invoke | Focus an existing window, promote the prewarm shell, or create a floating window | Library only; note must exist |
| `notes:focus-window` | invoke | Focus an existing floating window | Any registered role; throws if the window is gone |
| `notes:return-to-library` | invoke | Save, fade, close the floating window, hand the fresh note to the library, show the library | Note's own window or library; throws `This note could not be saved, so its window is still open. Retry the save there, then bring it back again.` if the window refuses to close after a failed save; rebroadcasts `floating:changed` on refusal |
| `notes:create-floating` | invoke | Create a note and open it as a floating window | Any registered role; used by tray and `Ctrl N` |
| `library:set-selected` | invoke | Persist `lastSelectedNoteId` | Library only; ignores unknown ids and non-string values; `null` clears the selection |
| `library:open` | invoke | Show/focus the library | Any registered role |
| `attachments:save` | invoke | Write image bytes for a note | Role + `requireEditableNote`; MIME whitelist, 15 MB max, UUID path; returns the `hearth-asset://` URL |
| `open-external` | invoke | Open a validated URL in the default browser | Role checked; `normalizeLinkUrl` re-run in main; only http/https/mailto reach `shell.openExternal` |
| `window:close` | invoke | Programmatic close for the current window | Any registered role; library hides to tray, note flushes then closes |
| `window:flush-done` | send (renderer→main) | Acknowledge a flush request | No payload; resolves only the pending flush entry keyed by `event.sender.id` |
| `notes:changed` | main→renderer | Fresh `NoteSummary[]` after any mutation | Sent to every live window |
| `floating:changed` | main→renderer | Array of open floating note ids | Sent to every live window |
| `window:flush-request` | main→renderer | Save immediately before close/quit | Renderer always acknowledges through `window:flush-done`, including on failure |
| `library:select-note` | main→renderer | Focus a specific note in the library | Library only; sent after tray, return-to-library, or launch selection |
| `notes:window-start` | main→renderer | Deliver the fresh `Note` to a promoted note window | Sent only to the promoted note renderer |
| `notes:returned` | main→renderer | Hand the fresh saved `Note` to the library cache during bring-back | Sent only to the library window |
| `notes:closing` | main→renderer | Fade the floating window out before closing on bring-back | Sent only to the closing note renderer |

All invokes except `app:info` and `app:open-data-folder` validate their sender through `requireRole` (18 of 20): the sender must be a known app `webContents`, and operations are scoped to that window's role. Handler errors are thrown as ordinary errors and shown in the UI; no stack traces cross the bridge.

## 9. Keyboard shortcuts

| Scope | Shortcut | Action |
|---|---|---|
| Library | `Ctrl N` | New note in library |
| Library | `Ctrl F` | Focus search |
| Library search | `Escape` | Clear a non-empty search term |
| Floating | `Ctrl N` | Save and create a new floating note |
| Floating | `Ctrl W` | Flush and close the floating window |
| Editor | `Ctrl S` | Flush save immediately |
| Editor | `Ctrl K` | Insert or edit link |
| Editor | `Ctrl B` / `Ctrl I` / `Ctrl U` | Bold / italic / underline |
| Editor | `Ctrl Shift S` | Strikethrough |
| Editor | `Ctrl E` | Inline code |
| Editor | `Ctrl Shift H` | Toggle highlight |
| Editor | `Ctrl Shift O` | Toggle outline text |
| Editor | `Ctrl Z` / `Ctrl Shift Z` | Undo / redo |
| Dialogs/popovers | `Escape` | Cancel or close and return focus |

## 10. Edge cases and failure handling

### 10.1 Notes

- Empty title: cards and window titles use `Untitled note`; the title input stays empty with placeholder.
- Deleting the active note selects the next note in the visible sorted list (pinned first, then updated), else the previous, else empty state.
- Deleting a floating note from the library or from its own window removes the note and its attachments; main then force-destroys the floating window about 60 ms after the delete IPC result so a stale `beforeunload` guard cannot keep a window for deleted data.
- Rapid note switching flushes the old draft before loading the new one.
- Search is case-insensitive over title and `plainText`, trims whitespace, and matches substrings. The `Pinned` filter and search combine.
- Very long titles scroll horizontally in the input and clamp to one line in cards.

### 10.2 Floating notes

- Dragging a card and releasing outside the library opens its window at the cursor, clamped to the work area. Releasing inside does not detach, does not select a different note, and cancels any prewarm for that note.
- Dragging the already-selected note with unsaved edits saves before detaching; a failed save cancels the prewarm and leaves the note in the library.
- Clicking Float or dragging a note that is already floating focuses its existing window.
- Hovering, focusing, or starting a drag on a Float control prewarms one hidden shell, which is reused on Float and revealed only after the note renders (1500 ms safety reveal). The shell expires after 15 s and is cancelled on save/float failure, delete, library hide, quit, or replacement; a prewarm failure never blocks floating.
- Bring-back flushes, fades the floating window for 130 ms, flushes again, hands the fresh note to the library cache, and closes the window. If the floating renderer refuses the close because its save failed, the window stays open, the library drops the cached copy, and the caller reports `This note could not be saved, so its window is still open. Retry the save there, then bring it back again.` A close that is refused or hits the 1500 ms safety wait resolves as a refusal.
- A floating window on a disconnected monitor is re-placed on the nearest available display when opened.
- Bounds smaller than the minimum are enlarged. Negative or NaN values are rejected.
- If the note's tone changes, the editor updates `body.dataset.tone` and main updates the native title, always-on-top state, and overlay colour through `applyNoteWindowMeta`.
- Closing all notes leaves the tray, library state, and tray-resident process alive.
- The `closed` handler removes the window from `noteWindows` (or clears a prewarm/start entry), clears its timers, and broadcasts `floating:changed` only for a floating window. A crashed renderer is not recovered automatically; the window must be closed and reopened, and the gap is tracked in `DEVNOTES.md` `[inferred]`.

### 10.3 Data and images

- Disk full / permission failure: IPC rejects, renderer shows `Couldn't save` with Retry; in-memory state remains usable.
- Corrupt JSON: recovery from backup with notice; if both fail, corrupt file preserved with timestamp and fresh state starts.
- Missing image file: protocol returns 404; broken image alt text remains; note still opens.
- Oversized/unsupported image: toast with reason; no placeholder inserted.
- Image with transparency keeps alpha through WebP.
- Multi-image paste inserts in clipboard order.
- Removing an image from a note does not immediately delete the file; startup GC removes the orphan on next launch. This avoids deleting an attachment during undo of the delete.
- Unicode titles, emoji, Arabic, and RTL text render with the bundled fallback stack. The layout is LTR UI; text inside editor follows Unicode bidi naturally. `dir="auto"` is applied to titles, excerpts, and editor paragraphs where feasible.

### 10.4 Window and OS

- Second launch never creates a second library; it restores/focuses the existing one.
- `--note` with an unknown id opens the library instead of failing silently.
- If tray creation fails, the current code does not catch it `[inferred]`: startup would reject before the library opens, and there is no fallback app menu because `Menu.setApplicationMenu(null)` is set. Tracked in `DEVNOTES.md`.
- If the notification API is unavailable or denied, hiding still works and the hint is not retried indefinitely.
- App quit during pending autosave uses the flush handshake, then waits for `store.flush()`.
- System shutdown follows Electron's normal close path; the 1500 ms flush timeout prevents hanging the session. The exact behaviour on Windows shutdown is `[unknown]` because it has not been exercised.

## 11. Security and privacy

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` for all renderers.
- No remote content is loaded. The production build injects `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' hearth-asset: data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'` through the build-only `productionCsp()` plugin in `electron.vite.config.ts`. The development server needs inline scripts and a websocket, so the policy is applied to packaged builds only.
- Navigation and `window.open` are denied. Only validated http/https/mailto URLs reach `shell.openExternal`.
- Attachment paths are generated in main; user input never becomes a path component except the validated note UUID from the store.
- Custom protocol path traversal is rejected by resolving the final path and checking it stays inside the attachment root.
- No secrets, tokens, telemetry, or network calls exist. `notes.json` and attachments never leave the machine.
- Role-scoped IPC covers all 20 invoke handlers except `app:info` and `app:open-data-folder`; prewarm and cancel-prewarm are library-only, `notes:window-ready` is note-role only, and `notes:window-start`, `notes:returned`, and `notes:closing` are sent only to the involved renderer. Prewarm holds at most one hidden shell for 15 s, saves nothing, and is never listed as a floating window.
- The test-only `HEARTH_E2E=1` and `HEARTH_TEST_INVISIBLE=1` hooks (invisible mode is honored only with both) are never set in normal use; invisible mode adds transparent, click-through, non-focusable windows and a virtual main-process cursor without changing roles, bounds, navigation guards, or IPC validation.
- External links warn by their nature: the destination opens in the default browser, outside Hearth.

## 12. Performance targets

Measured results are in [`PERFORMANCE.md`](PERFORMANCE.md) (2026-12-18 @ `369956c`, built `out/` app on one Windows development machine; method, runs, tradeoffs, and gaps are recorded there). Summary: typing in a 320-paragraph note has a worst frame of 33.2 ms median and 0 frames over 50 ms in 3 of 3 runs (baseline 100.0 ms median, 1 frame over 50 ms in 3 of 3); search worst frame 16.9 ms; bringing a floating note back showed an `Opening note…` placeholder in 0 of 3 runs (baseline 3 of 3) with a 130 ms fade; a deliberate 300-600 ms hover before clicking Float reached the title bar in 285-395 ms against 682-950 ms without a prewarm. The targets below are goals; each is marked with its measurement status:

- Cold start to visible library on a typical laptop: under 2.5s packaged. `[unverified]` - the packaged app was not timed.
- Typing latency: no perceptible delay for notes under 50k words; toolbar active state updates within one frame. `[measured 2026-12-18 for a ~5,800-word note]` - the worst typing frame stayed at 33.2 ms median with no frames over 50 ms; a 50k-word note was not measured.
- Save debounce 450ms; small text writes complete well under 100ms. `[unverified for write latency]` - the 450 ms debounce is implemented and verified by E2E; disk write timing on a large notebook was not measured.
- Image processing yields to the UI and caps output at 1800px/WebP, keeping notes fast and attachments bounded. `[design characteristic; not timed]`
- Library list does not load image bytes or full HTML; only text summaries. `[verified by types and code]`
- Search remains responsive at 2,000 notes. `[unverified]` - search was measured only with 49 notes; a search in the 320-paragraph dataset took a 16.9 ms worst frame.
- No background polling; timers are limited to the save debounce (450 ms), deferred serialization (140 ms), fade/exit waits (130/140 ms), bounds-save debounce (400 ms), prewarm TTL (15 s), flush/close-settle timeouts (1500 ms), the 60 ms delete destroy, toast durations, and the 30 s relative-time clock that pauses while hidden.

## 13. Testing and verification plan

### Re-verified on 2026-12-18 @ `369956c` (unreleased `dev` work)

1. **Typecheck and unit tests:** `npm run build` passed `npm run typecheck` and 28 Vitest tests across `tests/shared.test.ts` (12), `tests/store.test.ts` (12), and `tests/attachments.test.ts` (4). They cover URL normalisation/validation and dangerous-scheme blocking, link safety, title clamps, excerpts, sorting, summaries, bounds fitting, launch argument parsing, store CRUD, `updatedAt` rules, tone cycling and legacy `honey` to `mist` migration, persistence across reopen, backup recovery, corrupt-file preservation, no re-seed after deletion, clamping, serialised burst updates, and attachment save/traversal rejection/removal/GC.
2. **Production build:** `npm run build` passed the electron-vite production build from the same tree.
3. **Electron end-to-end (Playwright, invisible mode):** `npx playwright test` passed 19 tests in 1.1 minutes against the built app in `out/`, each with an isolated `HEARTH_USER_DATA` folder, `HEARTH_E2E=1`, and `HEARTH_TEST_INVISIBLE=1`. Windows render at full rate with real bounds but are transparent, click-through, non-focusable, and absent from the taskbar; drag and hover use the virtual main-process cursor (`__hearthE2ECursor`) rather than the real OS pointer, and hidden prewarm shells (`__hearthPrewarm`) are filtered from window listings. `tests/e2e/library.spec.ts` (9 tests) covers fresh start/welcome note/sandbox/CSP, About, formatting persistence, link validation/edit/remove, pin/filter/search/shortcuts, tone/outline persistence across relaunch, neutral copy assertions (no brand subtitle or editor footer, `Welcome to Hearth`, empty-state headings), image WebP storage/rejection/reload, delete with attachment cleanup and no re-seed, and corrupt JSON recovery. `tests/e2e/windows.spec.ts` (10 tests) covers float/edit/hide-to-tray/reopen, shelf float/focus/return, drag-out with a prewarm shell created at drag-start and cancelled on an inside drop, prewarm promotion without a leftover marker, `Ctrl+W` flush, `--note=<id>`, `--new-note` + `Ctrl+N`, unknown id fallback, second-instance handoff, deleting a floating note, bring-back with zero loading placeholders in two flows, and the failed-save close guard (`This note could not be saved, so its window is still open.`). Assertions use DOM, persisted JSON, and main-process window state; traces, videos, and screenshots are disabled.
4. **Performance:** measured with scratch Playwright harnesses (deleted after transcription) against the built `out/` app in invisible mode; method, datasets, three-run baselines, results, tradeoffs, the reverted hover-intent experiment, and unmeasured paths are in [`PERFORMANCE.md`](PERFORMANCE.md). Typing worst frame 100.0 ms median (3 of 3 runs over 50 ms) to 33.2 ms (0 of 3); search worst frame 50.1 ms to 16.9 ms; return placeholder 3 of 3 to 0 of 3; hovered float title bar 285-395 ms against 682-950 ms cold; no long tasks in any final run.
5. **Docs sync audit:** `README.md`, `STATE.md`, `INDEX.md`, `WORKLOG.md`, `DECISIONS.md` (ADR-0008 to ADR-0011), `ARCHITECTURE.md`, `PERFORMANCE.md`, `DEVNOTES.md`, `SECURITY.md`, `AGENTS.md`, and this plan agree with the code at `369956c`; `RELEASES.md` remains the unchanged v0.1.0 release record. The documentation commit for this record carries the result.

### Verified on 2026-12-17 at `34df856` (source) and `e9a0b15` (packaged v0.1.0 build from the same source tree)

1. **Typecheck:** `npm run typecheck` passed.
2. **Unit tests (Vitest):** `npm test` passed 28 tests across `tests/shared.test.ts` (12), `tests/store.test.ts` (12), and `tests/attachments.test.ts` (4). They cover URL normalisation/validation and dangerous-scheme blocking, link safety, title clamps, excerpts, sorting, summaries, bounds fitting, launch argument parsing, store CRUD, `updatedAt` rules, tone cycling and legacy `honey` → `mist` migration, persistence across reopen, backup recovery, corrupt-file preservation, no re-seed after deletion, clamping, serialised burst updates, and attachment save/traversal rejection/removal/GC.
3. **Production build:** `npm run build` passed typecheck, unit tests, and the electron-vite production build.
4. **Electron end-to-end (Playwright):** `npm run test:e2e` passed 19 tests in 1.1 minutes against the built app in `out/` with an isolated `HEARTH_USER_DATA` folder and `HEARTH_E2E=1` (this 2026-12-17 run predates invisible mode and used visible windows). `tests/e2e/library.spec.ts` (9 tests) covers fresh start/welcome note/sandbox/CSP, About, formatting persistence, link validation/edit/remove, pin/filter/search/shortcuts, tone/outline persistence across relaunch, image WebP storage/rejection/reload, delete with attachment cleanup and no re-seed, and corrupt JSON recovery. `tests/e2e/windows.spec.ts` (10 tests) covers float/edit/hide-to-tray/reopen, shelf float/focus/return, drag-out, `Ctrl+W` flush, `--note=<id>`, `--new-note` + `Ctrl+N`, unknown id fallback, second-instance handoff, deleting a floating note, and the failed-save close guard. Assertions use DOM, persisted JSON, and main-process window state; traces, videos, and screenshots are disabled.
5. **Drag-out behaviour (historical):** covered by the real Electron E2E test using a synthetic drag plus the real OS cursor moved outside the library window via PowerShell `SetCursorPos`; it passed at `34df856`. Since 2026-12-18 the drag-out test uses the virtual main-process cursor instead.
6. **Packaging:** `npm run dist` ran the build then failed inside electron-builder `26.18.0` while downloading Electron from GitHub release assets (connection timeouts on the build machine). The installer was built without changing project config using `npx electron-builder --win "-c.electronDist=<repo>\node_modules\electron\dist"` with `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`; the command exited 0 and signing was skipped because no certificate is configured. Output: `dist/Hearth-Setup-0.1.0.exe` (128,367,676 bytes, SHA-256 `D736DE40074C6B1C9AE4DA398D1A3539CA6A10A262F1102FA9D4FAA91C230842`, ProductName `Hearth`, FileDescription `A cozy, local-first notes app for Windows.`, ProductVersion `0.1.0`, Company `Qusie`) and `dist/win-unpacked/Hearth.exe` (251,237,376 bytes, SHA-256 `1217B8AFB2450F8845274C471237E3C6AA93BD2FA8518DE6461AF3358967B842`, ProductName `Hearth`, FileDescription `Hearth`, ProductVersion `0.1.0.0`, Company `Qusie`). Both carry an extracted 32×32 icon whose centre pixel is R=169 G=188 B=208 A=255. `dist/win-unpacked/resources/app.asar` contains `out/main/index.js`, `out/preload/index.js`, and the built renderer assets; `dist/win-unpacked/resources/resources/` holds `icon.png`, `tray.png`, and `tray@2x.png`. Launching the unpacked app with an isolated `HEARTH_USER_DATA` folder seeded the pinned `Welcome to your nook` note (`mist`), showed a visible `Hearth` window with a non-zero `WM_GETICON`, hid to tray on library close while the process stayed alive (`trayHintShown: true` persisted), opened a floating `Untitled note — Hearth` (`rose`) on a second-instance `--new-note` (exit 0), and opened `Welcome to your nook — Hearth` on `--note=<id>` (exit 0) alongside it. Not verified: executing the installer, Start-menu/desktop shortcuts, uninstaller, jump-list and tray-icon visuals, Windows shutdown, and clean-machine install. The full record is in `RELEASES.md`.
7. **Docs sync audit (v0.1.0 record):** README, STATE, WORKLOG, DECISIONS, ARCHITECTURE, RELEASES, DEVNOTES, SECURITY, AGENTS, and this plan agreed with the v0.1.0 code and verified outputs; the v0.1.0 release-documentation commit records the result. The 2026-12-18 audit is recorded in the subsection above.

## 14. Delivery artefacts

- Source repository at `C:\Users\Qusie\Desktop\Code Projects\CLI projects\hearth-notes`. `main` is the v0.1.0 release at `1d4e80c` (tag `v0.1.0`, 2026-12-17); `dev` carries the unreleased 2026-12-18 work at `369956c` plus its documentation commit.
- Windows installer: `dist/Hearth-Setup-0.1.0.exe` (built locally, unsigned, gitignored, not uploaded to a GitHub Release). It is the 2026-12-17 v0.1.0 build and does not contain the 2026-12-18 changes.
- Generated icons: `build/icon.ico`, `build/icon.png`, `resources/icon.png`, `resources/tray.png`, `resources/tray@2x.png`.
- Complete docs set in `docs/`, project rules in `AGENTS.md`, user guide in `README.md`.

## 15. Out of scope for v0.1.0

- Cloud sync, accounts, mobile apps, and collaboration.
- Light theme, custom accent picker, font picker, or per-note font size.
- Note folders/tags, reminders, Markdown export, PDF/print, and version history.
- Auto-update, GitHub Release asset publishing, and code signing. The source repository is public, but the installer is built locally, is unsigned, and is not uploaded by CI.
- Drawing or freehand ink.
- Rich tables and embeds. Pasted tables degrade to supported content.

These exclusions are deliberate to keep v0.1.0 coherent and reliable. Each is a candidate for a later ADR rather than hidden scope.
