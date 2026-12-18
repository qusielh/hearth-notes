# Architecture

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-18 @ `369956c` (source, tests, and measured performance on the built app; packaged evidence remains the v0.1.0 record)
- **Audience:** maintainers and agents
- **Related:** [`INDEX.md`](INDEX.md), [`STATE.md`](STATE.md), [`DECISIONS.md`](DECISIONS.md), [`SECURITY.md`](SECURITY.md), [`PERFORMANCE.md`](PERFORMANCE.md)

## Overview

Hearth is a single Electron application with three processes:

- **Main** (`src/main/index.ts`) is the authority for windows, tray, jump list, notifications, protocol handling, external URLs, and IPC. It imports two focused modules: `NotesStore` (`src/main/store.ts`) for the notebook JSON and `AttachmentStore` (`src/main/attachments.ts`) for image files.
- **Preload** (`src/preload/index.ts`) runs sandboxed and context-isolated, exposing only a frozen `window.hearth` object built from the shared channel constants.
- **Renderer** (`src/renderer/`) is one React application bundled by Vite. Query parameters choose the window role: `?window=library` renders `LibraryWindow`; `?window=note&id=<id>` renders `NoteWindow`; any other URL falls back to the library. Both roles share the editor configuration, toolbar, appearance popover, dialogs, toasts, save-status component, and CSS tokens.

There is no server, no router, no remote page, and no network dependency for content. Notes persist as a version 1 JSON document under `%APPDATA%\Hearth\`, and images live in `attachments\` under the same folder, served to renderers only through the custom `hearth-asset://` scheme.

## Components

| Component | Responsibility | Location |
|---|---|---|
| Main entry | App identity (`Hearth`, `com.qusie.hearth`), single-instance lock, lifecycle, window creation/tracking, tray, jump list, notifications, protocol registration, IPC handlers, navigation guards, flush/quit flow | `src/main/index.ts` |
| Notes store | Pure Node repository: load with backup/corruption recovery, welcome-note seeding, create/update/delete, clamping, settings, bounds persistence, debounced serialised atomic writes | `src/main/store.ts` |
| Attachment store | Validate/write image files under `attachments\<noteId>\<uuid>.<ext>`, resolve `hearth-asset` URLs safely, remove note folders, garbage-collect unreferenced files | `src/main/attachments.ts` |
| Preload bridge | Expose the narrow frozen `window.hearth` API (27 named methods: 20 invoke and 7 subscriptions); wrap IPC invoke/on/removeListener; always acknowledge flush requests | `src/preload/index.ts`, `src/preload/hearth.d.ts` |
| Shared domain | Types (`Note`, `NoteSummary`, `AppSettings`, `HearthApi`, `IPC`, tone/outline metadata), link normalisation, attachment URL rules, title/plain-text clamps, sorting, excerpts, bounds validation and work-area fitting, launch argument parsing | `src/shared/*.ts` |
| Renderer shell | Query-string routing between library and note windows; toast provider | `src/renderer/src/App.tsx`, `main.tsx`, `ui/Toast.tsx` |
| Library window | Shelf with `All`/`Pinned` filters, deferred search, memoized cards and workspace, drag-out detachment and prewarm intent, cached merge-back copies, boot/empty/placeholder/error states with neutral copy, recovery banner, workspace hosting, About dialog, shortcuts | `src/renderer/src/components/LibraryWindow.tsx`, `NoteCard.tsx` |
| Note workspace | Title input, meta row (edited time, save status, word/image counts), pin, `Customise` popover, `Float note`, overflow menu (`About Hearth`, `Open data folder`, `Delete note`), toolbar, editor well, delete confirmation | `src/renderer/src/components/NoteWorkspace.tsx` |
| Floating note window | Normal windows load one note by id; a prewarmed shell subscribes to `notes:window-start` and reports `notes:window-ready` once the promoted note commits; fades out on `notes:closing` during merge-back; tone-aware title bar with always-on-top toggle and Note actions; compact title/meta; shared toolbar/editor; footer with save status, word count, `Open library`; `Ctrl+W` / `Ctrl+N`; error screen | `src/renderer/src/components/NoteWindow.tsx` |
| Editor stack | Tiptap StarterKit (headings 1-3, history 100), underline, text style/colour, multicolour highlight, link (validated protocols), task list/item, placeholder, custom `TextOutline` mark, `LocalImage` extension, `TrailingParagraph`; `shouldRerenderOnTransaction: false` | `src/renderer/src/hooks/useNoteEditor.ts`, `src/renderer/src/editor/extensions.ts` |
| Toolbar and dialogs | Undo/redo, block style, inline formatting, text colour and highlight popovers, outline text, lists/checklist/quote/code block/divider, link dialog, insert image, clear formatting; toolbar active state from one `useEditorState` selector; native `<dialog>` modals with initial-focus handling; popover menus | `src/renderer/src/editor/Toolbar.tsx`, `LinkDialog.tsx`, `AppearancePopover.tsx`, `src/renderer/src/ui/*` |
| Save/draft hooks | Debounced serialised save queue, retry/discard, flush subscription, beforeunload guard, window drop guard; `useNoteSurface` defers serialization, clamping, and word/image counts by 140 ms and flushes them synchronously through `useNoteDraft`'s `beforeFlush`, `hasDeferredChanges`, and `onDiscard`; `useNow` pauses while hidden | `src/renderer/src/hooks/useNoteDraft.ts`, `useNoteSurface.ts`, `useWindowDropGuard.ts`, `useNow.ts` |
| Image pipeline | Validate MIME/size, decode via `createImageBitmap`, scale within 1800 px, encode WebP/JPEG fallback or keep GIF, pass bytes to main, insert attachment URL | `src/renderer/src/lib/image.ts`, `useImageInsertion.ts` |
| Styling and identity | Cool-slate design tokens, eight tone token sets, four outline styles, layout CSS, Hearth SVG mark/mug illustration | `src/renderer/src/styles/*.css`, `components/HearthMark.tsx`, `resources/*`, `build/*` |
| Build and packaging | electron-vite main/preload/renderer builds with production CSP plugin; electron-builder NSIS x64 config; icon generation script | `electron.vite.config.ts`, `electron-builder.yml`, `scripts/make-icons.mjs` |
| Tests | Vitest unit tests for shared rules, store, attachments; serial Playwright Electron suite and helpers | `tests/*.test.ts`, `tests/e2e/*` |

## Data flow

### Startup

1. `app.setName('Hearth')`. If `HEARTH_USER_DATA` is set, it is resolved and created and `app.setPath('userData', ...)` runs before anything reads paths.
2. On Windows, `app.setAppUserModelId('com.qusie.hearth')`; `registerSchemesAsPrivileged` marks `hearth-asset` as standard, secure, fetch-capable, and streaming.
3. Single-instance lock: if not acquired, `app.quit()`. Otherwise `second-instance` hands argv to `handleLaunchArgs`; `window-all-closed` is a deliberate no-op.
4. After ready: load `icon.png`, construct `NotesStore(dataDir)` and `await store.load()`, construct `AttachmentStore(dataDir)`, call `registerAttachmentProtocol()` (must be after ready in Electron 45), start `attachments.collectGarbage(store.getAllNotes())` in the background, clear the application menu, register IPC, create the tray, set up the packaged Windows jump list, then handle launch arguments.
5. `parseLaunchArgs(argv)` yields `{ noteId?, newNote }`. A known `--note=<id>`/`--note <id>` opens only that floating note window; `--new-note` creates a note and opens it floating; otherwise `showLibrary()` opens the library. A pending second-instance argv received before startup completes is queued and handled once the store exists.

### Editing and saving

```
Renderer draft (useNoteDraft)
  title input / pinned / color / outline -> immediate local state + serialised update queue
  editor onUpdate (HTML + plainText)     -> debounce 450ms, then queue update
        |
        | window.hearth.updateNote(id, patch)  (IPC notes:update)
        v
Main handler: requireRole -> requireEditableNote -> sanitizePatch
  -> store.updateNote -> await store.flush() -> applyNoteWindowMeta -> broadcastNotes
        |
        | store.writeAtomic: notes.json.tmp -> copy notes.json to notes.backup.json
        |                    -> rename tmp over notes.json (one 50ms retry)
        v
Renderer receives NoteSummary result; status becomes "Saved" only after this resolves
```

- Concurrent edit bursts are serialised: at most one `notes:update` is in flight per renderer draft, further edits merge into a pending patch and run after. On failure, the failed patch stays pending, the status becomes `Couldn't save` with `Retry`, and the next edit retries.
- `updatedAt` changes only for `title`, `content`, `plainText`, `color`, and `outline`. `pinned`, `alwaysOnTop`, and window bounds are saved without touching `updatedAt`, so the shelf never reorders for window chores.
- After a mutation, main sends `notes:changed` with fresh `NoteSummary[]` (no `content`, `alwaysOnTop`, or `bounds`; adds `hasImages`) to every live window, and updates the tray's `Floating notes` submenu.
- The library's `NoteWorkspace` and the floating `NoteWindow` both subscribe to `onFlushRequest`; when main sends `window:flush-request`, they `await draft.saveNow()`, and preload guarantees `window:flush-done` is sent in `finally` even if the save rejects.
- `useNoteSurface` defers editor serialization, clamping, and word/image counts by 140 ms (`SERIALIZE_DEBOUNCE_MS`); saving, blurring, closing, unmounting, or discarding flushes the deferred work synchronously first (`beforeFlush`, `hasDeferredChanges`, `onDiscard`), so the deferral never changes what is written. The editor sets `shouldRerenderOnTransaction: false` and the toolbar reads active state through one `useEditorState` selector (ADR-0008).

### Floating note lifecycle

1. **Prewarm (`notes:prewarm-window`):** hovering or focusing a Float control (shelf card button or workspace `Float note`) or starting a card drag calls prewarm through the library-only channel. Main keeps at most one hidden shell (`createPrewarmedWindow` cancels any existing prewarm; `PREWARM_TTL_MS = 15000`): a real `BrowserWindow` with bounds, minimums, tone background/overlay, role `{kind:'note', noteId}`, guards, and marker `__hearthPrewarm`, loading `?window=note&id=<id>&prewarm=1`. It is not in `noteWindows`, is not shown, and broadcasts nothing. The shell subscribes to `notes:window-start` and then invokes `notes:window-ready`; main marks the entry ready. A failed prewarm is ignored. The shell is cancelled on an inside drop, drag-end or save/float failure, delete, `hideLibrary`, quit, TTL expiry, or replacement by a newer prewarm (`notes:cancel-prewarm` exposes cancellation to the library renderer).
2. **From library workspace (`Float note`):** renderer saves first; on success calls `notes:open-window` (`requireRole` library-only, note must exist). On failure it cancels the prewarm, toasts, and does not float.
3. **From shelf card (`Float <title>`):** focuses an existing window if already floating; otherwise saves the selected draft if the card is selected, then calls `notes:open-window` (cancelling the prewarm if that save fails).
4. **Promotion:** `openNoteWindow` focuses an existing window in `noteWindows` if present, otherwise calls `promotePrewarmedWindow` when a shell exists for the note. Promotion removes the shell marker, registers the window in `noteWindows`, applies the fresh note's bounds (at the cursor for drag-out) and native metadata, and sends the freshly read note through `notes:window-start`. Main reveals the window only after the renderer reports `notes:window-ready` after committing the note DOM, with a 1500 ms safety timer that delivers the note and reveals anyway if the renderer stalls. With no prewarm, `createNoteWindow` creates a normal window and shows it on `ready-to-show`.
5. **From drag-out:** the library sets a custom `application/x-hearth-note` drag type. During drag it tracks pointer position and shows `Drop outside Hearth to float this note` or `Release to float this note`. On drop outside the library, the renderer calls `notes:detach-from-drag`; main independently checks `currentCursorPoint()` (the real OS cursor, or `__hearthE2ECursor` in invisible E2E mode) against the library bounds and returns `false` if inside (cancelling any prewarm). If outside, it opens the note window near the cursor, clamped to the nearest display's work area. A synthetic or cancelled drag inside does not detach.
6. **Window creation (`createNoteWindow`):** computes bounds from the note's saved bounds (clamped to 360×460 minimum, 2000 px maximum, fitted to visible work areas; defaults 470×640 beside the library or centred on the primary display), creates a BrowserWindow with `title: "<displayTitle> — Hearth"`, tone-specific `backgroundColor` and `titleBarOverlay` (48 px, tone overlay colour, `#e9eef4` symbols), registers role `{kind:'note', noteId}`, attaches guards, sets always-on-top, loads `?window=note&id=<id>`, and broadcasts `floating:changed`.
7. **Focus/minimise:** opening an already floating note restores it if minimized, shows, and focuses it. Tray `Floating notes` and `notes:focus-window` do the same.
8. **Metadata sync:** `applyNoteWindowMeta` updates native title, always-on-top, and Windows title-bar overlay whenever `notes:update` succeeds; the renderer also sets `document.title` and `body.dataset.tone` from the draft.
9. **Bounds persistence:** `move`/`resize` debounce 400 ms then call `saveNoteBoundsNow` (skips minimized/maximized windows and bounds under 200×200) and update the note in the store without bumping `updatedAt`. Library bounds/maximised state are saved the same way (400 ms; skip minimized/maximized/hidden). Prewarm shells do not save bounds.
10. **Closing:** native close is intercepted unless `isQuitting` or the window is in `allowClose`. Standard close calls `closeNoteWindow`: save bounds, flush via handshake, then `closeNoteWindowAndWait(win)`; the note id is removed from `closingNotes` when the renderer's `beforeunload` guard refuses and the window stays open. The wait resolves on `closed` (true), `will-prevent-unload` (false), or a 1500 ms safety timeout (`NOTE_CLOSE_SETTLE_MS`), removes its listeners, and clears `allowClose` on refusal. The `closed` handler removes the map entry (or prewarm/start entries), clears timers, broadcasts `floating:changed`, and the app stays alive.
11. **Bring back to library:** renderer saves, then calls `notes:return-to-library` (the note's own window or library). Main saves bounds, flushes the note window, sends `notes:closing` so the renderer adds `.is-closing` and fades the window out over 130 ms while main waits `NOTE_EXIT_MS = 140`, flushes again, sends the fresh note to the library cache through `notes:returned`, then closes the window with `closeNoteWindowNow`. If the window refuses to close, main broadcasts `floating:changed` (the library drops the cached copy) and throws `This note could not be saved, so its window is still open. Retry the save there, then bring it back again.`. On success `showLibrary(noteId)` selects the already-loaded note.
12. **Delete:** `notes:delete` validates role (library or the same note window), deletes from the store, cancels any prewarm, flushes, removes the note's attachment folder, broadcasts notes, and if a floating window exists schedules `forceCloseNoteWindow(noteId)` after 60 ms so the IPC result reaches the caller and a stale `beforeunload` guard cannot strand a window for deleted data.
13. **Return to library from the library:** the library never loads editor HTML for a floating note (`selectedIsFloating`). The library caches a note handed over by `notes:returned` in `returnedNotesRef`; `applyFloating` drops a cached copy (and any loaded copy) when the note is still listed as floating, so a refused close never shows a stale note. A normal return therefore renders the saved note immediately with no loading placeholder. Whenever selection is empty or the note floats, `LibraryWindow` clears `loadedNote`, so selecting a note not in the cache re-fetches its latest saved content.

### Images

1. Picker, paste, or drop yields `File` objects; `imageFilesFromDataTransfer` filters clipboard/drop items to accepted image types (remote images in HTML are not accepted by `LocalImage`).
2. `useImageInsertion` processes files sequentially: validate MIME in PNG/JPEG/WebP/GIF and input size ≤25 MB; GIF ≤8 MB passes through unchanged; other types decode via `createImageBitmap`, are scaled to fit 1800 px, drawn to a canvas, and encoded to `image/webp` at quality 0.86 (if that yields no blob, retry as `image/jpeg` 0.9).
3. The renderer sends bytes over `attachments:save`; main validates sender role and editability, MIME, and final byte length ≤15 MB, generates a UUID filename, verifies the resolved path stays under the attachments root, and writes the file exclusively under `attachments\<noteId>\`. It returns the `hearth-asset://local/<noteId>/<uuid>.<ext>` URL.
4. The editor inserts an image node with alt text derived from the filename. Failures are reported in a toast and no placeholder is inserted; a note is never left with a half-saved image reference.
5. At render, `protocol.handle('hearth-asset')` parses the URL (host `local`, exactly two path parts, UUID note/file names, allowed extension), resolves the file only under the attachments root, and serves it with `Content-Type`, `Content-Length`, and `Cache-Control: no-cache`; anything else or a missing file returns 404. `LocalImage` renders `Image unavailable` for invalid/missing sources.
6. Startup garbage collection deletes attachment folders whose note id is invalid or no longer exists, and files in a live note's folder that are not referenced by `extractAttachmentFiles(note.content)`. Removing an image from a note leaves the file until the next startup so undo is safe.

### Tray, shortcut arguments, and quit

- Tray tooltip is `Hearth Notes`; click and double-click call `showLibrary()`. Context menu: `Open Hearth`, `New note` (`createFloatingNote`), `Floating notes` submenu (live note titles truncated at 42 characters, or disabled `No floating notes`), separator, `Quit Hearth` (`requestQuit`).
- First library hide marks `trayHintShown` and (unless `HEARTH_E2E=1` or notifications are unsupported) shows a silent notification titled `Hearth is running in the tray` with the body `Click the tray icon to reopen the library. Floating notes stay open; right-click the tray icon to quit Hearth.`
- Packaged Windows builds set a jump list with `New note` (`--new-note`) and `Open Hearth` tasks.
- Any `before-quit` not already prepared by `requestQuit` is prevented, then `requestQuit()` runs. It flushes all windows and the store; on failure it shows a blocking native error dialog with `Keep Hearth open` (default/cancel) or `Quit anyway`. On success it marks `quitPrepared` and `isQuitting`, force-destroys remaining windows, destroys the tray, and calls `app.quit()`.

## Invariants

- **Single writer per note.** The library cannot update or attach images to a note that has a floating window, and a floating note window can only update/delete/attach to its own note. Breaking this would allow two editors to overwrite each other.
- **One floating window per note.** `noteWindows` is keyed by note id; opening an already floating note returns the existing window. The tray `Floating notes` list and `floating:changed` snapshots derive from this map.
- **Only main touches paths, files, or external URLs.** Renderers never receive filesystem paths; attachment files are reachable only through validated `hearth-asset://local/<uuid>/<uuid>.<ext>` URLs. Breaking this would expose the machine to a compromised renderer.
- **`Saved` means on disk.** The status becomes `Saved` only after the `notes:update` promise resolves following `store.flush()`. A failed write keeps pending patches and shows `Couldn't save` with `Retry`.
- **Writes are atomic and ordered.** One store write queue; each write writes a temp file, copies the previous main file to backup (ignoring backup-copy failure so saving can continue), and renames the temp file over `notes.json` with one 50 ms retry. A newer state never overtakes an older one.
- **Deleting every note never re-seeds.** The welcome note is seeded only when `!settings.seeded && notes.length === 0`; `seeded` is set and saved on first load. Only a truly fresh state without `seeded` gets the welcome note.
- **Missing or corrupt data never silently disappears.** A damaged main file is renamed to `notes.corrupt-<stamp>.json` before a backup restore or fresh start; a recovery notice is shown in the library banner.
- **Updated time means content or appearance changed.** `updatedAt` bumps only for title, content, plainText, color, and outline; geometry and pin/always-on-top changes do not reorder the shelf.
- **HTML is parsed through the Tiptap schema.** Saved note HTML is loaded into Tiptap, which keeps only known nodes/marks/attributes; links are restricted to http/https/mailto and image `src` is restricted to validated attachment URLs. CSP forbids inline/remote scripts.
- **No navigation or new web windows.** `will-navigate` is always prevented; `setWindowOpenHandler` always returns `{ action: 'deny' }`; validated URLs are handed to `shell.openExternal` instead of opening inside Electron. `<webview>` attachment is prevented globally.
- **Library close hides; only `Quit Hearth` (or OS shutdown) exits normally.** `window-all-closed` is a no-op while not quitting, and tray/note windows keep the process alive.

## Failure modes

| Failure | Symptom | Detection | Recovery |
|---|---|---|---|
| `notes.json` unparseable or structurally invalid | Library opens from backup with banner `Hearth restored your notes from the last good backup...` | `NotesStore.load` parse failure; E2E "recovers from a corrupt notes.json..." | Backup loaded; damaged file preserved as `notes.corrupt-<stamp>.json`; recovered state rewritten to main and backup. |
| Both main and backup unreadable | Banner `Hearth could not read notes.json, so the damaged file was kept as ... A fresh notebook was started.` (or generic fresh-start notice if main was missing/corrupt) | `NotesStore.load` fallback path; `tests/store.test.ts` | Damaged file preserved, fresh state seeded with welcome note; user can inspect data folder. |
| Disk write fails (disk full, permissions) | `Couldn't save` with `Retry`; delete/float/new-note actions refuse to destroy unsaved edits; quit dialog offers `Keep Hearth open` / `Quit anyway` | `tests/e2e/windows.spec.ts` ("a failed save keeps a floating note open...") and `tests/store.test.ts` | Free space/fix permissions and Retry; keep the app open rather than discarding; note window stays open when return-to-library fails. |
| Image insertion fails (bad type, too large, decode error, write error) | Error toast; note unchanged; no placeholder | `tests/e2e/library.spec.ts` ("rejects other files"), `tests/attachments.test.ts` | Convert/resize image or fix folder permissions and retry. |
| Missing attachment file or invalid asset URL | `Image unavailable` placeholder for that image; note still opens | E2E/unit tests on `LocalImage` and protocol; runtime 404 | Restore the file from backup under the same note id/filename. |
| Note window's renderer refuses `beforeunload` close | `returnToLibrary` throws `This note could not be saved, so its window is still open. Retry the save there, then bring it back again.` and shows a toast; the window stays open; the library drops the cached copy when `floating:changed` still lists the note | `closeNoteWindowAndWait` resolves false on `will-prevent-unload`; E2E failed-save guard | Save/retry in the floating window, then bring back again. |
| Prewarmed shell fails to load, expires, or is cancelled | No user-visible error; the hidden shell is destroyed and a later Float click creates a normal window | 15 s TTL, cancellation paths, and `tests/e2e/windows.spec.ts` prewarm assertions | No user action needed. |
| Note deleted while its floating window is open | Prewarm (if any) is cancelled, floating window is destroyed ~60 ms after the delete IPC; shelf updates; `floating:changed` broadcasts | `tests/e2e/windows.spec.ts` ("deleting a floating note closes its window...") | No user action needed; the note and its attachments are gone. |
| Off-screen or absurd saved bounds (monitor removed) | Window opens on a visible work area instead of off-screen | `tests/shared.test.ts` (`fits off-screen windows into a work area`); `computeNoteBounds` | `fitBoundsToWorkArea` moves/resizes to nearest display. |
| Second launch while running | Second process exits; first instance focuses/opens the requested note/library | `tests/e2e/windows.spec.ts` ("a second launch hands its arguments...") | No user action needed. |
| Unknown `--note` id | Library opens instead of failing silently | `tests/e2e/windows.spec.ts` ("an unknown --note id falls back to the library") | No user action needed. |
| Renderer process crashes `[inferred]` | Blank window; no automatic reload | No `render-process-gone` handler exists in `src/main/index.ts` | Close and reopen the window; tracked in `DEVNOTES.md`. |
| Tray creation throws `[inferred]` | Startup rejects before any window opens; no fallback exit menu | `createTray` is unguarded and `Menu.setApplicationMenu(null)` is set | Not reproduced; tracked in `DEVNOTES.md`. |
| Save invoked before store load in second instance | Launch arguments queued in `pendingSecondArgs` until `store` exists | `handleLaunchArgs` guard | Handled once `start()` completes. |

## External dependencies

All runtime dependencies are bundled through Vite/electron-vite; fonts are bundled locally, and the app makes no network calls for content.

| Dependency | Why it is needed | Version | Risk / license |
|---|---|---|---|
| `electron` | Native Windows shell: BrowserWindow, Tray, Notification, protocol, jump list, single-instance lock | `45.8.1` (devDependency, packaged runtime) | Large runtime; must track security releases. MIT. |
| `react`, `react-dom` | Renderer UI | `19.3.1` | Mature; keep in step with `@types/react`. MIT. |
| `@tiptap/*` (core, pm, react, starter-kit, underline, text-style, color, highlight, image, link, placeholder, task-list, task-item) | Schema-based rich-text editor and custom marks | `2.27.3` | HTML parsing and command surface must stay schema-restricted; keep patched. MIT. |
| `lucide-react` | UI icons | `^0.468.0` | Tree-shakeable; icon names could change on major update. ISC. |
| `@fontsource-variable/nunito`, `@fontsource-variable/fraunces` | Bundled UI/display fonts, no runtime font downloads | `5.3.1`, `5.3.2` | SIL OFL-1.1 requires preserving license notices when redistributing fonts. |
| `electron-vite`, `vite`, `@vitejs/plugin-react` | Build tooling and production CSP injection | `6.0.0`, `8.4.4`, `6.3.1` | Build-time only; MIT. |
| `electron-builder` | NSIS x64 installer and unpacked Windows build; embeds `build/icon.ico` and extra resources | `26.18.0` | Build-time; download of NSIS tools may require network during first `dist`. MIT. |
| `sharp`, `png-to-ico` | Icon generation script only (`npm run icons`) | `0.35.6`, `3.0.2` | Build-time only; sharp ships native binaries in dev environment. Apache-2.0 / MIT. |
| `typescript`, `@types/*` | Type checking | `^5.9.3`, `^24.0.0`, `^19.0.0` | Dev only. Apache-2.0 / MIT. |
| `vitest` | Unit test runner | `5.1.2` | Dev only. MIT. |
| `@playwright/test` | Electron E2E harness | `^1.50.0` | Dev only; installed version resolved via lockfile. Apache-2.0. |

## Security boundaries

Detailed threat analysis and controls are in [`SECURITY.md`](SECURITY.md). The short version:

- **Untrusted:** note HTML loaded from `notes.json`, pasted/dropped clipboard or file content, link URLs, command-line arguments, IPC messages, and any dropped files. All are validated or parsed through a restricted schema.
- **Trusted:** the packaged `out/` bundle, `src/main`, `src/preload`, and the local data folder on the user's machine. There is no remote server, no auth token, and no secret storage.
- **Renderer isolation:** sandboxed, context-isolated, no Node integration, frozen API, CSP without inline or remote scripts in production, navigation and window-open denied, webview attachment denied.
- **Main validation:** role check on 18 of the 20 invoke handlers; the exceptions are `app:info` (returns only the app name, version, and `userData` path) and `app:open-data-folder` (opens the `userData` folder in Explorer). The 28 shared channels are 20 invoke handlers, 1 renderer-to-main send (`window:flush-done`, which resolves only the pending flush entry for the sender's `webContents.id`), and 7 main-to-renderer events (`notes:changed`, `floating:changed`, `window:flush-request`, `library:select-note`, `notes:window-start`, `notes:returned`, `notes:closing`). Prewarm is library-only, single-slot, and invisible until promotion; `notes:window-ready` is note-role only; `notes:window-start`, `notes:closing`, and `notes:returned` target only the role described in the lifecycle above. Editability check on updates and image saves; patch field/type validation; URL scheme validation before `shell.openExternal`; attachment UUID/extension/path checks; jump-list and overlay failures are cosmetic and caught so they cannot break startup.
- **Data at rest:** `notes.json` and images are plain files readable by the Windows user account; Hearth does not add encryption. Anyone with access to the Windows profile or a copied data folder can read them.

## Performance characteristics

Measured results, method, spread, tradeoffs, and unmeasured paths are in [`PERFORMANCE.md`](PERFORMANCE.md). On 2026-12-18 at `369956c` (built `out/`, one Windows host): typing in a 320-paragraph note had a worst frame of 33.2 ms median with 0 frames over 50 ms (baseline 100.0 ms median, 3 of 3 runs over 50 ms); search worst frame 16.9 ms; returning a floating note showed a placeholder in 0 of 3 runs (baseline 3 of 3) with a 130 ms fade; a hovered float reached its title bar in 285-395 ms against 682-950 ms cold. `PLAN.md` section 12 targets remain goals except where a measurement is recorded in `PERFORMANCE.md`. Known design characteristics:

- **Startup:** main loads and parses one JSON file; attachment GC runs in the background without awaiting; the library requests summaries only (`NoteSummary[]` excludes full HTML, always-on-top, and bounds), then loads the selected note's full HTML on demand. Images are never loaded into the shelf; cards show an image marker via `hasImages` derived from HTML.
- **Typing:** editor updates are local React/Tiptap state; serialization, clamping, and counts are deferred 140 ms and flushed before any save, close, blur, unmount, or discard; persistence is debounced (450 ms after typing) and writes at most one request in flight per draft. Undo history depth is 100. Measured above.
- **Floating and return:** one hidden prewarm shell (15 s TTL, at most one) is created on hover, focus, or drag-start; promotion reveals after the renderer commits the note (`notes:window-ready`, 1500 ms safety). Return waits 140 ms for the 130 ms fade and hands the fresh note to the library cache so no placeholder renders. Measured above.
- **Search and sort:** shelf search is a case-insensitive substring filter over title and `plainText`, deferred with `useDeferredValue(query)`; `NoteCard` and `NoteWorkspace` are memoized; sorting is pinned-first then `updatedAt` descending. Measured only with 49 notes; 2,000 notes is not measured.
- **Save cost:** every accepted patch rewrites the whole `notes.json` (bounded to 20 MB content per note) via temp file and backup copy. A large notebook will increase write time; this is the main scaling limit of ADR-0002 and write latency at scale is not measured.
- **Images:** bounded at 1800 px WebP for PNG/JPEG/WebP, 8 MB for GIF, 15 MB final attachment. Encoding runs in the renderer with `createImageBitmap`/canvas asynchronously and sequentially per file.
- **Background work:** no polling. Timers are limited to the 450 ms save debounce, 140 ms deferred serialization, 130 ms/140 ms fade/exit wait, 400 ms bounds-save debounce, 15 s prewarm TTL, 1500 ms flush and close-settle timeouts, 60 ms post-delete window destroy, and toast auto-dismiss durations. The 30 s relative-time clock pauses while its window is hidden.

## Testing strategy

| Layer | Tool | What it covers | What it does not cover |
|---|---|---|---|
| Shared domain unit tests | Vitest (`tests/shared.test.ts`, 12 tests) | URL normalisation and scheme blocking, link guard, attachment URL build/parse/rejection, attachment HTML extraction, title clamps, excerpts/word counts, sorting, summaries, bounds validation and work-area fitting, launch argument parsing | Electron integration |
| Store unit tests | Vitest (`tests/store.test.ts`, 12 tests) | Welcome seeding, CRUD and sorting, `updatedAt` rules, tone cycling and validation, persistence across reload, legacy `honey` → `mist` migration, backup restore, corrupt preservation and fresh start, no re-seed after deletion, clamping, serialised burst updates and flush | UI interactions |
| Attachment unit tests | Vitest (`tests/attachments.test.ts`, 4 tests) | Save bytes and resolve URL, reject bad MIME/empty/invalid id/traversal URLs, remove a note folder, GC unreferenced files and orphan folders | Renderer image encoding |
| Library E2E | Playwright Electron (`tests/e2e/library.spec.ts`, 9 tests) | Fresh start/welcome note/sandbox/CSP, About dialog, formatting save to disk and shelf card update, link validation/add with label/edit/remove, pin/filter/search/keyboard shortcuts, tone and outline persistence across relaunch, neutral copy assertions (no brand subtitle or editor footer, empty-state headings, welcome title), image WebP storage + rejection + reload, delete confirmation/attachment cleanup/no re-seed, corrupt JSON recovery | Visual appearance, screen readers, non-English locales, 2,000-note scale, real OS pointer |
| Windows E2E | Playwright Electron (`tests/e2e/windows.spec.ts`, 10 tests) | Float/edit/hide to tray/reopen, shelf float + minimize/focus + return via menu, drag-out through the virtual main-process cursor (hidden prewarm shell at drag-start, cancellation on inside drop, promotion clears the prewarm marker), `Ctrl+W` flush, `--note=<id>`, `--new-note` + `Ctrl+N`, unknown id fallback, single-instance handoff, delete floating note, bring-back without a loading placeholder in two flows, failed-save close guard (`This note could not be saved, so its window is still open.` and the floating-window error) | Real OS pointer drag, packaged installer, jump list, tray menu clicks, Windows shutdown, multi-monitor hot-unplug, high-DPI scaling |
| Manual / release checks | Human + recorded evidence | 2026-12-17 v0.1.0 build from `e9a0b15`: `electron-builder` produced `dist/Hearth-Setup-0.1.0.exe` and `dist/win-unpacked/Hearth.exe`; verified ProductName/ProductVersion/Company metadata, extracted 32×32 cool blue-grey icon, `app.asar` contents (`out/main`, `out/preload`, renderer assets), and extraResources (`icon.png`, `tray.png`, `tray@2x.png`); launched the unpacked app with an isolated `HEARTH_USER_DATA` folder and confirmed seeded pinned `Welcome to your nook` (`mist`), visible `Hearth` window with `WM_GETICON`, close-hides-to-tray with process alive and `trayHintShown: true` persisted, second-instance `--new-note` opening `Untitled note — Hearth` (`rose`), and `--note=<id>` opening `Welcome to your nook — Hearth` alongside it | Executing the installer (Start-menu/desktop shortcuts, install directory, run-after-finish, uninstaller), visual tray icon, taskbar/Alt-Tab icons, jump-list contents, Windows shutdown, clean-machine install, visual acceptance by the owner (not performed for v0.1.0) |

Test commands: `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`. At `369956c` on 2026-12-18, all passed: typecheck, 28 unit tests, production build, and 19 E2E tests in 1.1 minutes (the previous full run at `34df856` on 2026-12-17 also passed 28 unit tests and 19 E2E tests). E2E uses a throwaway `HEARTH_USER_DATA` folder per test, `HEARTH_E2E=1`, and `HEARTH_TEST_INVISIBLE=1`, so its windows render at full rate but are transparent, click-through, non-focusable, and absent from the taskbar; drag and hover use the virtual cursor `__hearthE2ECursor`, and hidden prewarm shells (`__hearthPrewarm`) are filtered from window listings. It never touches the developer's real notebook or moves the real pointer.

Packaged build: on the 2026-12-17 build machine, `npm run dist` passed its `npm run build` phase but electron-builder `26.18.0` timed out downloading Electron from GitHub release assets. The installer was built without changing project files by using the npm-installed Electron (`-c.electronDist=<repo>\node_modules\electron\dist`) and `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`; signing was skipped because no certificate was configured. Evidence and gaps are recorded in `RELEASES.md`.

## Extension points

- **New IPC operation:** add the shared types in `src/shared/types.ts`, a channel in `src/shared/channels.ts`, a preload method and declaration, a validated `ipcMain.handle` using `requireRole`/`requireEditableNote`, and tests at the shared/store unit and E2E layers.
- **New editor mark or node:** implement it in `src/renderer/src/editor/extensions.ts` with explicit parse/render rules, wire it into `useNoteEditor.ts` and `Toolbar.tsx`, add CSS using `--tone-*` tokens, and verify round-trip persistence in `tests/e2e/library.spec.ts` and schema safety in `tests/shared.test.ts` where relevant.
- **New note tone or outline:** add the key to `NOTE_COLORS`/`NOTE_OUTLINES` in `src/shared/types.ts`, metadata in `src/shared/tones.ts`, CSS token block in `tokens.css`, welcome-note/outline coverage in `tests/shared.test.ts`/`tests/store.test.ts`, and E2E coverage.
- **New Windows surface or packaging option:** update `src/main/index.ts` and `electron-builder.yml`, then verify with `npm run dist` and a packaged launch against an isolated `HEARTH_USER_DATA`.
- **Where not to add logic:** do not read or write files in the renderer, do not expose raw IPC channels, do not add remote origins to the CSP or navigation guards, and do not let the library edit a floating note.

## Related decisions

- [ADR-0001](DECISIONS.md#adr-0001---electron-react-typescript-and-tiptap-for-a-native-windows-desktop-app) - Electron/React/TypeScript/Tiptap stack.
- [ADR-0002](DECISIONS.md#adr-0002---local-json-notebook-with-backup-copy-and-attachment-folder) - JSON notebook, backup, attachment folder.
- [ADR-0003](DECISIONS.md#adr-0003---muted-blue-grey-mist-identity-replacing-the-warm-honeyamber-palette) - muted blue-grey mist palette.
- [ADR-0004](DECISIONS.md#adr-0004---main-owned-store-role-scoped-ipc-and-sandboxed-renderers) - single writer, role-scoped IPC, sandboxed renderers.
- [ADR-0005](DECISIONS.md#adr-0005---flush-handshake-and-guarded-closequit-lifecycle) - flush handshake and guarded close/quit.
- [ADR-0006](DECISIONS.md#adr-0006---normalize-images-to-webp-and-serve-attachments-over-a-custom-protocol) - image normalisation and `hearth-asset` protocol.
- [ADR-0007](DECISIONS.md#adr-0007---playwright-electron-tests-against-the-built-app-with-isolated-user-data) - Playwright Electron E2E strategy.
- [ADR-0008](DECISIONS.md#adr-0008---defer-editor-serialization-and-remove-per-transaction-re-renders) - deferred editor serialization and scoped toolbar re-renders.
- [ADR-0009](DECISIONS.md#adr-0009---prewarm-floating-windows-and-return-notes-without-a-loading-placeholder) - prewarmed floating windows, fade merge-back, event-based close detection.
- [ADR-0010](DECISIONS.md#adr-0010---run-playwright-e2e-invisibly-with-a-virtual-main-process-cursor) - invisible E2E mode and virtual cursor.
- [ADR-0011](DECISIONS.md#adr-0011---use-neutral-copy-and-integer-clean-edges-in-the-app) - neutral copy and integer edges.
