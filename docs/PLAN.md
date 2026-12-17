# Hearth Notes — Product and Build Plan

- **Profile:** personal
- **Status:** planned
- **Last verified:** 2026-12-17 @ pending commit
- **Audience:** the owner and future maintainers
- **Related:** `ARCHITECTURE.md`, `DECISIONS.md`, `STATE.md`

This document is the build contract for Hearth Notes, a native Windows desktop notes application. It records every surface and behaviour before implementation so that nothing is left to improvisation. Implementation truth lives in `STATE.md`; rationale lives in `DECISIONS.md`.

## 1. Product definition

Hearth is a private, local-first notebook with a warm dark room for the eyes. A note is written in a rich editor, coloured and outlined like a card on a desk, and can be lifted out of the library into its own always-available window. Closing the library does not quit Hearth: the tray and any floating notes remain. The app should feel like a desk lamp at night, not like a web page in a chrome box.

Hearth is not a website, not an Electron-wrapped remote page, and not a synced service. It has no account, no telemetry, no network calls for content, and no cloud dependency.

## 2. Experience principles

1. **Calm by default.** Dark warm surfaces, one accent family, soft radii, gentle motion, no visual noise.
2. **The writing is the hero.** Chrome recedes; typography is legible; toolbar labels stay out of the way until needed.
3. **Safe by construction.** Autosave, atomic JSON writes, last-good backup, flush-on-close, and one editor per note.
4. **Native where it matters.** Windows title-bar overlay controls, taskbar grouping, taskbar preview titles and icons, jump list, Start-menu entry, tray, Alt-Tab identity, and Snap Layouts.
5. **No hidden dead ends.** Destructive actions ask first; failures explain themselves and offer a next step.
6. **Local and portable.** One data folder holds the JSON notebook and image attachments; copying that folder is a complete backup.

## 3. Visual system

### 3.1 Typography

- **UI and note body:** Nunito Variable, a rounded, friendly sans with strong legibility. This is the default cozy font.
- **Display, note titles, editor headings:** Fraunces Variable, a soft warm serif used sparingly for personality.
- Fonts are bundled locally through Fontsource packages. There is no runtime font download.
- Base editor size is 17px with 1.75 line height; titles are fluid but capped around 42px. Minimum body size is never below 14px.
- Inline code and code blocks use `Cascadia Code`, `Consolas`, then monospace fallbacks.

### 3.2 Colour tokens

The dark theme is fixed for v0.1.0.

| Token | Value | Use |
|---|---|---|
| `--bg-0` | `#140f0c` | outermost window base |
| `--bg-1` | `#1b1410` | sidebar and raised chrome |
| `--bg-2` | `#241b15` | cards, inputs, popovers |
| `--bg-3` | `#2f231b` | hover and selected chrome |
| `--ink` | `#f5eadf` | primary text |
| `--ink-soft` | `#c9b8a9` | secondary text |
| `--ink-muted` | `#958273` | metadata and placeholders |
| `--line` | `rgba(248, 224, 194, 0.12)` | separators |
| `--accent` | `#e7ae6c` | primary warm action and focus |
| `--accent-strong` | `#f6c98a` | hover and active marks |
| `--danger` | `#e58b7f` | delete and destructive confirmation |

### 3.3 Note tones

Every note has a tone that tints its card and editor room. Each tone supplies a background gradient, card surface, border colour, accent, and native title-bar overlay base so window controls blend with the note.

| Key | Name | Mood |
|---|---|---|
| `honey` | Honey | amber lamp light, default for a first note |
| `rose` | Rosewood | dusty pink and warm clay |
| `sage` | Sage | quiet garden green |
| `sky` | Rain Sky | muted blue evening |
| `lavender` | Lavender | soft violet dusk |
| `clay` | Terracotta | baked earth and ember |
| `cocoa` | Cocoa | deep chocolate, almost neutral |
| `moon` | Moon | cool parchment grey |

Tones are dark, not pastel cards. Contrast for primary text stays at accessible levels on every tone. Tones never encode meaning by colour alone: each swatch has a name and tooltip.

### 3.4 Note outlines

The outline style applies to the note card and the editor frame.

- **Soft** — a single warm 1px border with a subtle inset highlight. Default.
- **Stitched** — a dashed border that reads like sewn fabric.
- **Double** — a double-line frame for a “special” note.
- **Bare** — no border, only the tone gradient and shadow.

### 3.5 Shape, depth, and motion

- Radii: 14px for controls, 20px for cards, 26px for the editor well, 999px for chips.
- Shadows are soft and warm-black, never harsh pure black.
- Motion is 120–220ms with ease-out; `prefers-reduced-motion: reduce` disables transforms and smooth scrolling.
- Focus rings are 2px accent rings with 2px offset, always visible for keyboard users.
- Scrollbars are thin, warm, and styled in WebKit/Chromium. They stay out of the way.

### 3.6 Background atmosphere

The library uses layered radial gradients suggesting a lamp glow against a dark wall. No animated background, no particles, no noise images. A subtle static grain can be drawn with a CSS gradient if it remains crisp at 100% scaling.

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
| Jump list | `New note` and `Open Hearth` tasks |
| Start-menu search | Finds the installed `Hearth` app shortcut with icon and correct name |
| About | In-app About dialog repeats the icon, name, version, and data-folder location |

Settings that enforce this:

- `app.setName('Hearth')` before reading userData.
- `app.setAppUserModelId('com.qusie.hearth')` on Windows before ready.
- `BrowserWindow.icon` points to the bundled 256px icon for every window.
- Window titles update when a floating note's title changes.
- Installer uses `createStartMenuShortcut`, `createDesktopShortcut`, and `shortcutName: Hearth`.

There is no browser tab strip, address bar, favicon requirement, or web chrome. The HTML `<link rel="icon">` is still present so the development renderer has a valid icon while debugging, but the product is an `.exe`.

### 4.2 Library window (main window)

Default size 1240×800, minimum 940×620. Remember bounds and maximised state. A hidden 52px title bar is used with native Windows overlay controls.

**Top bar**

- Left: Hearth brand mark and wordmark, with a tiny “your nook” subtitle on wide windows.
- Centre: search field with a magnifier icon, placeholder `Search your notes`, and a `Ctrl F` hint.
- Right: `New note` button (accent, pen/spark icon), then safe space for the native window controls.
- The empty regions drag the window; inputs and buttons do not.

**Sidebar (316px default, fixed)**

- Header: “Your notes” with count, and a filter chip row: `All` and `Pinned`.
- Scrollable note card shelf, pinned first then most recently updated.
- Every card shows title, one-line-to-three-line excerpt, relative update time, a pin marker if pinned, an image marker if the note contains images, an explicit `Float` icon button, and a drag affordance on hover.
- Empty shelf: a small mug illustration, “Nothing steeping yet”, and a `Write a note` button.
- No search results: “No notes match ‘…’” with a clear-search action.
- Footer hint: `Drag a note out of the window to let it float.` plus a small tray-status dot.
- Card hover, selected, dragging, and focus states are all distinct.

**Editor pane**

- If no notes: warm empty state with mug illustration, “Your nook is quiet”, supporting copy, and `Write your first note`.
- If a note is selected and not floating: the note workspace.
- If the selected note is floating: a calm placeholder explaining that the note lives in its own window, with `Focus note window` and `Bring back to library` actions. The library never edits a floating note concurrently.
- If selected note was deleted: selection moves to the next available note or empty state.

**Note workspace header**

- Title input: borderless, large Fraunces, placeholder `Untitled note`, single-line with horizontal scroll.
- Meta row: tone dot, `Edited <relative time>`, live save status (`Saved`, `Saving…`, `Unsaved changes`, or `Couldn't save` with Retry), word count, and image count.
- Actions: pin/unpin, `Customise` (tone and outline popover), `Float note` (open in its own window), and overflow menu (`Delete note`).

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
- A footer line under the document shows `Written with care · stored on this PC` and a word count echo on mobile-sized narrow panes.
- The editor scrolls independently of the toolbar.

### 4.3 Floating note window

Default size 470×640, minimum 360×460, remembers its last bounds per note. It has its own taskbar entry and a meaningful title.

**Title bar (48px, hidden native bar with overlay controls)**

- Left: mini Hearth mark and small label `Floating note`; the whole bar is draggable.
- Right before the native controls: `Always on top` toggle (pin icon, pressed state), `More` menu, and safe spacing for native controls. Minimise and close are native.
- Native overlay colour matches the note tone so the controls do not sit on a mismatched stripe.

**Content**

- Compact title input, same Fraunces style.
- The same rich toolbar, horizontally scrollable in a slim sticky strip.
- The same editor well, without the giant header, filling the rest of the window.
- Footer: word count and save status, plus a small `Open library` text button.
- More menu: `Open Hearth`, `Bring note back to library`, `Delete note`.
- Closing the window flushes pending edits, removes the floating entry, and keeps Hearth alive in the tray and library state. If the library is hidden, it stays hidden.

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
- The native window close button on the library hides it to the tray rather than quitting. The first time this happens, show one native notification explaining that Hearth is still in the tray; remember that it was shown.
- If no windows are visible, Hearth remains in the tray. `Quit Hearth` is the only path that exits normally.
- `Quit Hearth` flushes every window (up to 1.5s each), waits for the store write queue, destroys windows, and calls `app.quit()`.
- Clicking the tray icon while the library is open brings it to front; if minimised, restores it.

### 4.5 Dialogs and overlays

- **Link dialog** (native `<dialog>`): URL field, optional label field when inserting at a bare cursor, inline validation, `Remove link` when editing an existing link, `Open` when editing, `Cancel`, `Add link`/`Save link`. `Ctrl K` opens it.
- **Delete confirmation** (native `<dialog>`): names the note, explains attachments are removed, default focus is Cancel, destructive button is styled danger. `Escape` cancels.
- **About dialog**: icon, `Hearth`, version, one-line description, data-folder path, `Open data folder`, `Close`.
- **Popovers** (block style, text colour, highlight, tone/outline, overflow, tray-like menus): close on outside pointer-down and `Escape`, restore focus to their trigger.
- **Toasts**: bottom-centre, max three visible, auto-dismiss 4s, error toasts may include a retry action. Announced with `aria-live="polite"`.
- **Drag-out hint**: while a card is being dragged, a floating pill at the bottom reads `Drop outside Hearth to float this note` and changes when the pointer leaves the window.

## 5. Rich text specification

| Feature | Behaviour | Shortcut |
|---|---|---|
| Paragraph, H1–H3 | Block style menu; Markdown input rules (`# `, `## `, `### `) | — |
| Bold / Italic / Underline / Strike | Toggle marks, active toolbar state | `Ctrl B` / `Ctrl I` / `Ctrl U` / `Ctrl Shift S` (Tiptap default) |
| Inline code / Code block | Monospace, warm chip or block | Tiptap defaults |
| Bullet / Numbered list | Standard nested lists | Markdown input rules |
| Checklist | Interactive checkboxes; checked items dim and strike | — |
| Quote | Warm left rule, italic serif feel | Markdown `> ` |
| Divider | Horizontal rule | Markdown `---` |
| Text colour | Eight warm readable colours plus reset to default | — |
| Highlight | Eight translucent marker colours plus remove | `Ctrl Shift H` (Tiptap default) |
| Outline text | Mark with accent glyph outline and dark halo; toggles on/off | — |
| Link | Validate and normalise URL; render `target=_blank`; `Ctrl+Click` opens in default browser; `Ctrl K` edits | `Ctrl K` |
| Images | Upload/paste/drop, convert, store as attachment, insert | — |
| Clear formatting | Removes marks on selection and turns blocks to paragraph | — |

### 5.1 Text colour palette

Warm cream (default reset), Honey `#f4c37a`, Rose `#f0a3ad`, Sage `#a9d3ae`, Sky `#9cc7ea`, Lavender `#c5b4f2`, Peach `#f3b58f`, Chalk `#fff7ec`. Every colour must remain legible on all eight dark tones. Highlight backgrounds are translucent so text stays readable.

### 5.2 Outline text mark

A custom Tiptap mark renders `<span data-outline="true">`. CSS draws a 0.6px accent `-webkit-text-stroke` plus a 1px dark multi-direction `text-shadow` halo, so the glyph edge reads as outlined on every tone. The mark is included in saved HTML, copy/paste within the app, and undo/redo.

### 5.3 Links

- Accepted schemes: `http:`, `https:`, `mailto:`.
- Input without a scheme gets `https://` when it looks like a host or `www.` address.
- `javascript:`, `data:`, `file:`, `vbscript:`, and unknown schemes are rejected with an inline message.
- Links are never opened inside Electron. Main validates the scheme again before calling `shell.openExternal`.
- Autolink and link-on-paste are enabled. Pasted remote images are not accepted by the custom image extension.
- Hover title on a rendered link: `Ctrl+click to open`.

### 5.4 Images

- Sources: file picker, paste from clipboard, drag-and-drop onto the editor. Multiple files are processed in order.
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

Tests and development can override the data directory with `HEARTH_USER_DATA` before paths are read. This is the only environment override.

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
  color: NoteColor           // honey | rose | sage | sky | lavender | clay | cocoa | moon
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
- Tracks exactly one library window and a `Map<noteId, BrowserWindow>` of floating notes.
- Broadcasting: after create/update/delete, sends fresh summaries to every live window; `floating:changed` sends the list of open note ids; `note:removed` tells a floating window its note is gone.
- Enforces single-writer: the library cannot update a floating note; a floating window can only update its own note.
- Provides a flush handshake: main sends `window:flush-request`; renderer runs `saveNow()` and always replies `window:flush-done`; main waits up to 1500ms.
- Handles close policy: library `close` is prevented and hidden; note `close` is prevented until flushed, then closed; quit sets `isQuitting` after flushing all windows and the store.
- Updates native title-bar overlay colour when a floating note's tone changes (`win.setTitleBarOverlay`).

### 7.2 Preload bridge

A context-isolated, sandboxed preload exposes one frozen `window.hearth` object. It contains only named methods for the operations in this plan; no raw `ipcRenderer`, `fs`, `path`, or shell is exposed. Every listener registration returns an unsubscribe function. Channel names are constants shared by main and preload.

### 7.3 Renderer routes

One Vite renderer is used by two window modes chosen by query string:

- `?window=library` renders `LibraryWindow`.
- `?window=note&id=<uuid>` renders `NoteWindow`.

Both import the same design tokens, editor, toolbar, appearance popover, dialogs, and save hook. There is no router and no page navigation.

### 7.4 Command-line and jump-list behaviour

- `--note=<id>` or `--note <id>` opens only that floating note window (plus tray, no library), if the note exists. Invalid ids fall back to the library.
- `--new-note` creates a note and opens it as a floating window. Used by the jump-list task and tray.
- No arguments opens the library.
- In dev, the same arguments after the Vite entry work. Packaged `Hearth.exe` is the primary target.

## 8. IPC contract

| Channel | Direction | Purpose | Validation / notes |
|---|---|---|---|
| `app:bootstrap` | invoke | summaries, settings, floating ids, version, notice | library and note windows |
| `notes:get` | invoke | full note by id | id must be known |
| `notes:create` | invoke | create note | optional colour, title; main picks default tone |
| `notes:update` | invoke | validated patch + flush | rejects if note is floating and caller is library |
| `notes:delete` | invoke | remove note, close its floating window | caller must be library or that note's window |
| `notes:preview` | invoke | generate title/content defaults for tray new note | not needed; reuse create |
| `notes:detach-from-drag` | invoke | float dragged note if cursor is outside library bounds | main reads `screen.getCursorScreenPoint()` |
| `notes:open-window` | invoke | focus or create floating window | optional cursor/offset placement |
| `notes:focus-window` | invoke | focus existing floating window | |
| `notes:return-to-library` | invoke | flush, close floating window, show library, select note | called after renderer save |
| `notes:set-bounds` | invoke | persist note window bounds without touching updatedAt | validated numbers |
| `library:select-note` | main→renderer | focus a specific note in library | after tray/return-to-library/command line |
| `notes:create-floating` | invoke | create new note and open floating window | Ctrl N in a note or tray |
| `attachments:save` | invoke | write image bytes for a note | MIME whitelist, 15MB max, note must exist |
| `open-external` | invoke | open validated http/https/mailto URL in default browser | scheme checked in main |
| `app:open-data-folder` | invoke | reveal userData folder | no arguments |
| `app:info` | invoke | version and data path for About | no secrets |
| `window:close` | invoke | programmatic close for current window | follows close policy |
| `window:minimize` | invoke | minimise current window | |
| `window:flush-done` | send | acknowledgement of flush request | resolves main waiter |
| `notes:changed` | main→renderer | updated summaries | |
| `floating:changed` | main→renderer | array of floating ids | |
| `note:removed` | main→renderer | current floating note was deleted | window closes after renderer handles it |
| `note:tone-changed` | main→renderer (note) | update overlay and tone if changed elsewhere | normally local |
| `library:command` | main→renderer | `focus-search`, `new-note` | |
| `window:flush-request` | main→renderer | save immediately | renderer always acknowledges |
| `window:maximized-changed` | main→renderer | optional UI state | if custom controls are added later |

All invokes validate their sender: the sender must be a known app `webContents` and operations are scoped to that window's role. Handler errors are thrown as ordinary errors and shown in the UI; no stack traces cross the bridge.

## 9. Keyboard shortcuts

| Scope | Shortcut | Action |
|---|---|---|
| Library | `Ctrl N` | New note in library |
| Library | `Ctrl F` | Focus search |
| Floating | `Ctrl N` | New floating note |
| Editor | `Ctrl S` | Flush save immediately |
| Editor | `Ctrl K` | Insert or edit link |
| Editor | `Ctrl B` / `Ctrl I` / `Ctrl U` | Bold / italic / underline |
| Editor | `Ctrl Z` / `Ctrl Shift Z` | Undo / redo |
| Editor | `Ctrl Shift H` | Toggle highlight |
| Dialogs/popovers | `Escape` | Close without changes |
| Note window | `Ctrl W` | Flush and close the floating window |

## 10. Edge cases and failure handling

### 10.1 Notes

- Empty title: cards and window titles use `Untitled note`; the title input stays empty with placeholder.
- Deleting the active note selects the next note in the visible sorted list (pinned first, then updated), else the previous, else empty state.
- Deleting a floating note from the library closes its window after the store mutation. Deleting from the floating window uses the note window's own confirmation and closes itself.
- Rapid note switching flushes the old draft before loading the new one.
- Search is case-insensitive over title and plain text, trims whitespace, and matches substrings. Pinned filter and search combine.
- Very long titles scroll horizontally in the input and clamp to one line in cards.

### 10.2 Floating notes

- Dragging a card and releasing outside the library opens its window at the cursor, clamped to the work area. Releasing inside does not detach and does not accidentally select a different note.
- Dragging the already-selected note with unsaved edits saves before detaching.
- Clicking Float or dragging a note that is already floating focuses its existing window.
- A floating window on a disconnected monitor is re-placed on the nearest available display when opened.
- Bounds smaller than the minimum are enlarged. Negative or NaN values are rejected.
- If the note's tone changes, the overlay controls recolour to match.
- Closing all notes leaves the tray and library state alive.
- If a note window's renderer crashes, main removes it from the floating map on `closed`, broadcasts, and does not quit.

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
- If tray creation fails, log it; library close still hides, and the app can be quit by opening the library and choosing Quit from the About/Settings area. A fallback `Quit Hearth` menu item exists in the app menu of last resort.
- If the notification API is unavailable or denied, hiding still works and the hint is not retried indefinitely.
- App quit during pending autosave uses the flush handshake, then waits for `store.flush()`.
- System shutdown follows Electron's normal close path; the flush timeout prevents hanging the session.

## 11. Security and privacy

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` for all renderers.
- No remote content is loaded. CSP allows only local scripts, bundled styles/fonts, `hearth-asset:` and `data:`/`blob:` images, and dev-server websocket connections in development.
- Navigation and `window.open` are denied. Only validated http/https/mailto URLs reach `shell.openExternal`.
- Attachment paths are generated in main; user input never becomes a path component except the validated note UUID from the store.
- Custom protocol path traversal is rejected by resolving the final path and checking it stays inside the attachment root.
- No secrets, tokens, telemetry, or network calls exist. `notes.json` and attachments never leave the machine.
- External links warn by their nature: the destination opens in the default browser, outside Hearth.

## 12. Performance targets

- Cold start to visible library on a typical laptop: under 2.5s packaged.
- Typing latency: no perceptible delay for notes under 50k words; toolbar active state updates within one frame.
- Save debounce 450ms; small text writes complete well under 100ms.
- Image processing yields to the UI and caps output at 1800px/WebP, keeping notes fast and attachments bounded.
- Library list does not load image bytes or full HTML; only text summaries.
- Search remains responsive at 2,000 notes (simple substring filter, memoised and input-debounced if needed).
- No background polling; only window move/resize debounce and store writes.

## 13. Testing and verification plan

1. **Typecheck:** `npm run typecheck`.
2. **Unit tests (Vitest):** URL normalisation/validation; link safety; title normalisation; sorting; store CRUD; window-bounds updates do not bump updatedAt; persistence across reopen; backup recovery; corrupt-file preservation; attachment path validation/GC helpers.
3. **Production build:** `npm run build` (typecheck + tests + electron-vite build).
4. **Electron end-to-end (Playwright):** launch the built app with an isolated `HEARTH_USER_DATA` folder; verify welcome note loads, create note, type title/body, formatting marks (bold, highlight, outline, colour), link insertion validation, image insertion via file chooser, save persistence, search, pin, tone/outline change, float button, edit in note window, independent title/icon surfaces, close library hides to tray (window hidden, app process alive), reopen library, delete, and data across relaunch. Avoid screenshots; assert through DOM and window state.
5. **Drag-out behaviour:** E2E pointer drag released outside library bounds if automation delivers it; otherwise a focused integration check of `detach-if-outside` plus manual verification is recorded honestly as remaining manual coverage.
6. **Packaging:** `npm run dist`; confirm `dist/Hearth-Setup-0.1.0.exe` exists, verify embedded version/product info and icon resources; launch the packaged app once with an isolated data folder and confirm process/window/tray lifecycle.
7. **Docs sync audit:** README, STATE, WORKLOG, DECISIONS, ARCHITECTURE, RELEASES, DEVNOTES, SECURITY, AGENTS all agree with code and verified outputs.

## 14. Delivery artefacts

- Source repository at `C:\Users\Qusie\Desktop\Code Projects\CLI projects\hearth-notes` on `dev`, promoted to `main` for v0.1.0.
- Windows installer: `dist/Hearth-Setup-0.1.0.exe`.
- Generated icons: `build/icon.ico`, `build/icon.png`, `resources/icon.png`, `resources/tray.png`, `resources/tray@2x.png`.
- Complete docs set in `docs/`, project rules in `AGENTS.md`, user guide in `README.md`.

## 15. Out of scope for v0.1.0

- Cloud sync, accounts, mobile apps, and collaboration.
- Light theme, custom accent picker, font picker, or per-note font size.
- Note folders/tags, reminders, Markdown export, PDF/print, and version history.
- Auto-update and public distribution. The installer is local and private.
- Drawing or freehand ink.
- Rich tables and embeds. Pasted tables degrade to supported content.

These exclusions are deliberate to keep v0.1.0 coherent and reliable. Each is a candidate for a later ADR rather than hidden scope.
