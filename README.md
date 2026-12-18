# Hearth

Hearth is a local-first notebook for Windows. It is a real desktop application built with Electron, React, TypeScript, and Tiptap: a dark, muted blue-grey room where each note is a card with its own tone and outline, and any note can be lifted out of the library into its own floating window. Closing the library hides it to the system tray; it does not quit Hearth or close floating notes.

Hearth is not a website, not a browser wrapped around a remote page, and not a synced service. It has no account system, no telemetry, no cloud dependency, and makes no network requests for your content. Notes and images live in one folder on this PC.

## Why it exists

Most note apps either live in a browser tab or push your writing into someone else's cloud. Hearth was built as the opposite: a native Windows application for thinking and planning that keeps every note, image, and preference in a single readable data folder that you can copy as a backup.

## Status

- **Profile:** `product`
- **Status:** `working` (verified 2026-12-18 @ `369956c` for source and tests; the packaged v0.1.0 evidence from 2026-12-17 remains the release record)
- **Verified on 2026-12-18 @ `369956c`:**
  - `npm run build` passed typecheck, 28 Vitest unit tests across `tests/shared.test.ts`, `tests/store.test.ts`, and `tests/attachments.test.ts`, and the electron-vite production build. `npx playwright test` passed 19 Playwright Electron tests across `tests/e2e/library.spec.ts` (9) and `tests/e2e/windows.spec.ts` (10) against the built app in `out/`, with invisible windows and a virtual cursor.
  - [Measured performance](docs/PERFORMANCE.md): the per-keystroke ~100 ms hitch in a 320-paragraph note is gone (worst typing frame 33.2 ms median, 0 frames over 50 ms), bringing a note back from its floating window shows no loading placeholder (0 of 3 runs), and a deliberate hover halves float time compared with a cold window.
- **Verified on 2026-12-17 for the `v0.1.0` release:**
  - Source tests at `34df856`/`e9a0b15`: `npm run typecheck` passed; `npm test` passed 28 Vitest unit tests across `tests/shared.test.ts`, `tests/store.test.ts`, and `tests/attachments.test.ts`; `npm run build` passed typecheck, unit tests, and the electron-vite production build; `npm run test:e2e` passed 19 Playwright Electron tests across `tests/e2e/library.spec.ts` (9) and `tests/e2e/windows.spec.ts` (10) against the built app in `out/`.
  - Packaged build at `e9a0b15`: electron-builder `26.18.0` produced `dist/Hearth-Setup-0.1.0.exe` (NSIS x64, 128,367,676 bytes, SHA-256 `D736DE40074C6B1C9AE4DA398D1A3539CA6A10A262F1102FA9D4FAA91C230842`; ProductName `Hearth`, ProductVersion `0.1.0`, Company `Qusie`) and `dist/win-unpacked/Hearth.exe` (251,237,376 bytes, SHA-256 `1217B8AFB2450F8845274C471237E3C6AA93BD2FA8518DE6461AF3358967B842`; ProductName `Hearth`, FileDescription `Hearth`, ProductVersion `0.1.0.0`). Both carry the cool blue-grey Hearth icon. `dist/win-unpacked/resources/app.asar` holds `out/main/index.js`, `out/preload/index.js`, and the built renderer assets, with `resources/icon.png`, `tray.png`, and `tray@2x.png` as extraResources.
  - Packaged launch check: launched `dist/win-unpacked/Hearth.exe` against an isolated `HEARTH_USER_DATA` folder. The library opened as a visible `Hearth` window with a window icon and seeded the pinned `Welcome to your nook` note (`mist`); closing the library kept the process alive with zero visible windows and persisted `trayHintShown: true`; a second launch with `--new-note` exited 0 and the first instance opened a floating `Untitled note — Hearth` (`rose`); a third launch with `--note=<welcome-id>` exited 0 and opened `Welcome to your nook — Hearth` alongside it.
  - `v0.1.0` is tagged on `main` at `1d4e80c`; the release contents and full evidence are in [`docs/RELEASES.md`](docs/RELEASES.md). The 2026-12-18 changes are unreleased on `dev`.
- **Known limits:** the installer is not code-signed, so Windows SmartScreen may warn on first launch; the built installer has not been executed, so installation, Start-menu/desktop shortcuts, the uninstaller, and the jump list were not visually inspected (the unpacked app from the same build was launched and checked); the installer is kept locally in `dist/` (gitignored) and no GitHub Release asset was uploaded; the performance numbers in [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) come from one Windows development machine and do not cover the packaged app, low-end hardware, high-DPI, or multi-monitor setups; and the Playwright suite runs with `HEARTH_TEST_INVISIBLE=1`, so it does not exercise real OS pointer motion or visual appearance (see `docs/DEVNOTES.md`).

## Requirements

- **To install and run the packaged app:** Windows 10 or 11, x64. The electron-builder target is an NSIS x64 installer.
- **To run from source:** Windows with Node.js and npm. This repository was developed and verified with Node.js `v24.16.0` and npm `11.13.0`; newer Node.js LTS releases are expected to work but were not tested. `[inferred]`

## Install and run

### Packaged Windows build

The installer is not committed to git. Build it from a checkout, or use the `dist/Hearth-Setup-0.1.0.exe` artifact produced by the v0.1.0 release build on the release machine.

```powershell
npm install
npm run dist
```

`npm run dist` runs the typecheck, unit tests, and production build first, then invokes `electron-builder --win`. The result is `dist/Hearth-Setup-0.1.0.exe` with `appId: com.qusie.hearth`, product name `Hearth`, desktop and Start-menu shortcuts, and the bundled Hearth icon. The v0.1.0 installer is built locally and is not uploaded to GitHub Releases.

On the machine where v0.1.0 was built, electron-builder could not download Electron from GitHub release assets (the connections timed out), so the build was completed without changing project configuration by pointing it at the npm-installed Electron and a binaries mirror:

```powershell
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'https://npmmirror.com/mirrors/electron-builder-binaries/'
npx electron-builder --win "-c.electronDist=$((Resolve-Path 'node_modules\electron\dist').Path)"
```

`npm run dist` remains the normal command on a network that can reach GitHub; see [`docs/RELEASES.md`](docs/RELEASES.md) for the v0.1.0 build record.

Run the installer, choose an install folder if desired, and launch **Hearth** from the Start menu, desktop shortcut, or installed `Hearth.exe`. The installer is unsigned, so Windows may show a SmartScreen warning; choose the option to keep and run it only if you trust the build you made or received.

### From source

```powershell
git clone https://github.com/qusielh/hearth-notes.git
cd hearth-notes
npm install
npm run dev
```

For a production-like local run without packaging the installer:

```powershell
npm run build
npm start
```

`npm start` runs `electron-vite preview`, which loads the built `out/` files through Electron. The development server is only used by `npm run dev`; the production renderer is served from local `out/renderer/index.html` with a strict Content-Security-Policy injected at build time.

## Use Hearth

### A first note, end to end

1. Launch Hearth. On a fresh data folder the library opens with one pinned sample note, **Welcome to Hearth**, which shows highlights, a text colour, outline text, a list, a quote, and the main shortcuts. You can edit it, unpin it, or delete it like any other note.
2. Choose **New note** in the top bar (or press `Ctrl+N`). The new note gets the next tone in the eight-tone cycle and appears on the shelf on the left.
3. Type a title in the large title field and write in the editor well. Formatting is saved automatically after a short pause; the save status reads `Saved` only after the main process confirms the JSON write.
4. Use the toolbar to add structure and style: block style (paragraph, heading 1-3), bold, italic, underline, strikethrough, inline code, text colour, highlight, outline text, bullet/numbered/checklist, quote, code block, divider, links, images, and clear formatting. Text colour and highlight palettes each open from their toolbar button.
5. Click **Customise** in the workspace header to change the note's tone (`Mist`, `Rosewood`, `Sage`, `Rain Sky`, `Lavender`, `Terracotta`, `Cocoa`, `Moon`) and outline (`Soft`, `Stitched`, `Double`, `Bare`). The card, editor well, and floating-window controls all follow the tone.
6. To float a note, click **Float note**, click the float button on a shelf card, or drag a card and release it outside the Hearth library window. The note opens in its own native window with its own taskbar button, title, icon, and trailing native window controls. While it floats, the library shows a placeholder for it and does not edit it concurrently.
7. Close the library with its window close button. Hearth hides to the system tray and floating notes stay open. Click the tray icon, choose **Open Hearth** from its menu, or use the floating note's menu or `Open library` button to bring the library back.

### Rich text and links

- **Text colours:** Mist `#8ea7bf`, Rose `#f0a3ad`, Sage `#a9d3ae`, Sky `#9cc7ea`, Lavender `#c5b4f2`, Peach `#f3b58f`, and Chalk `#fff7ec`, plus **Use default text colour** to remove the mark.
- **Highlights:** Mist, Rose, Sage, Sky, Lavender, Peach, Butter, and Sea glass, plus **Remove highlight**. They are translucent so text stays readable on every tone.
- **Outline text:** a character-level mark that draws an outlined glyph. Press `Ctrl+Shift+O` or use the toolbar button.
- **Links:** press `Ctrl+K` or click the link button. Only `http:`, `https:`, and `mailto:` links are accepted. Bare host names and `www.` addresses get `https://` added; `mailto:` requires a valid email address. When inserting at a bare cursor you can supply optional link text. Editing a link lets you save, open, or remove it. `Ctrl+Click` opens a rendered link in your default browser; Hearth itself never renders remote pages.

### Images

- Insert an image with the toolbar image button, paste it from the clipboard, or drop image files onto the editor.
- Accepted input formats are PNG, JPEG, WebP, and GIF. Input files up to 25 MB are accepted. PNG, JPEG, and WebP are scaled to fit within 1800 px and re-encoded as WebP (quality 0.86, with JPEG fallback); GIFs up to 8 MB are stored unchanged so animation survives. SVG and other image types are rejected, as are GIFs over 8 MB and final attachments over 15 MB.
- Images are written to `attachments\<noteId>\<uuid>.<ext>` and referenced in the note as `hearth-asset://local/<noteId>/<uuid>.<ext>`.
- Removing an image from a note does not immediately delete its file; startup garbage collection removes files no longer referenced by their note, along with folders for notes that no longer exist. Deleting a note removes its attachment folder immediately.
- Remote images in pasted HTML are not kept: the custom image extension only accepts `hearth-asset://local/...` URLs.

### Search, pinning, and the shelf

- The library shelf is ordered with pinned notes first, then most recently updated. Each card shows the title, an excerpt of the plain text, relative update time, a pin marker when pinned, an image marker when the note contains images, and a `Floating` label when the note has its own window.
- The `All` and `Pinned` chips filter the shelf. The search field filters case-insensitively across note titles and plain text. `Ctrl+F` focuses search, and `Escape` clears a non-empty search term. When filters hide every note, **Show all notes** resets both filter and search.
- Pin or unpin a note from its workspace or floating window. Pinning and always-on-top changes do not change a note's `Edited` time; title, content, text, tone, and outline changes do.
- The **About Hearth** dialog shows the app version and the exact data-folder path. The overflow menu (`More note actions`) in a note workspace offers `About Hearth`, `Open data folder`, and `Delete note`.

### Floating note windows

- A note can have at most one floating window. Asking to float a note that is already floating focuses the existing window instead.
- Hovering, focusing, or starting to drag a Float control prewarms a hidden note window for up to 15 seconds, so a deliberate click opens the window faster. A quick click that arrives before the shell is ready still opens normally.
- Each floating window starts at 360×460 minimum, defaults to 470×640, remembers its last bounds per note, and is re-placed onto a visible display's work area if its saved position is off-screen. The library defaults to 1240×800 with a 940×620 minimum and remembers its bounds and maximised state.
- The floating title bar has the Hearth mark and `Floating note` label, an **Always on top** pin toggle, a `Note actions` menu (`Open Hearth`, `Bring note back to library`, `Delete note`), and the native Windows controls coloured to match the note tone.
- The floating footer shows save status, word count, and an **Open library** button. `Ctrl+W` saves and closes the floating window; `Ctrl+N` saves and opens a new floating note for quick capture.
- **Bring note back to library** saves, fades and closes the floating window, and opens the library with that note already loaded, without a loading placeholder. If the last save failed, the note window stays open and the library reports that the note could not be saved.
- Closing a floating window flushes pending edits first. If you quit Hearth while a save fails, a native dialog offers **Keep Hearth open** or **Quit anyway** so a failed disk write is not silently discarded.

### Tray, notifications, and startup arguments

- Hearth stays alive in the system tray when the library is closed. The tray tooltip is `Hearth Notes`; clicking or double-clicking the tray icon opens or focuses the library.
- The tray menu contains `Open Hearth`, `New note` (creates a fresh note directly as a floating window), a `Floating notes` submenu listing open floating notes by title (or a disabled `No floating notes` entry), a separator, and `Quit Hearth`.
- The first time the library is hidden to the tray, Hearth shows one native notification explaining that it is still running. The preference is remembered in `trayHintShown`.
- On packaged Windows builds, the taskbar jump list offers `New note` (`--new-note`) and `Open Hearth`.
- Launch arguments: `--note=<id>` or `--note <id>` opens only that floating note window when the id exists; an unknown id falls back to opening the library. `--new-note` creates a note and opens it as a floating window. No arguments opens the library. A second launch hands its arguments to the already-running instance through Electron's single-instance lock.

### Keyboard shortcuts

| Where | Shortcut | Action |
|---|---|---|
| Library | `Ctrl+N` | Create a new note in the library |
| Library | `Ctrl+F` | Focus the search field |
| Library search | `Escape` | Clear a non-empty search term |
| Editor | `Ctrl+S` | Flush the pending save immediately |
| Editor | `Ctrl+K` | Add or edit a link |
| Editor | `Ctrl+B` / `Ctrl+I` / `Ctrl+U` | Bold / italic / underline |
| Editor | `Ctrl+Shift+S` | Strikethrough |
| Editor | `Ctrl+E` | Inline code |
| Editor | `Ctrl+Shift+H` | Highlight |
| Editor | `Ctrl+Shift+O` | Outline text |
| Editor | `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| Floating note | `Ctrl+W` | Save and close the floating window |
| Floating note | `Ctrl+N` | Save and create a new floating note |
| Dialogs and popovers | `Escape` | Cancel or close and return focus |

## Configuration and data

Hearth has no settings screen and no account configuration. Everything it needs is stored in one data folder.

| Item | Default / value | Notes |
|---|---|---|
| Data folder | `%APPDATA%\Hearth\` | Resolved from Electron's `userData` path after `app.setName('Hearth')`. Shown in About Hearth. |
| `notes.json` | `{ "version": 1, "notes": [...], "settings": {...} }` | Current notebook state and settings. |
| `notes.backup.json` | Last complete copy of `notes.json` | Written before a new `notes.json` replaces the old one. |
| `notes.corrupt-<stamp>.json` | Preserved damaged file | Created during recovery when `notes.json` or the backup cannot be parsed. |
| `attachments\<noteId>\<uuid>.<ext>` | Note images | Served to renderers only through `hearth-asset://local/...`. |
| `HEARTH_USER_DATA` | Unset | Developer and test override that points `userData` at another folder before the store loads. Not intended for normal use. |
| `HEARTH_E2E=1` | Unset | Test-only switch that suppresses the first-hide native tray notification so Playwright runs stay deterministic. Never set this for normal use. |
| `HEARTH_TEST_INVISIBLE=1` | Unset | Test-only switch, honored only together with `HEARTH_E2E=1`: E2E windows render at full rate but are transparent, click-through, non-focusable, and absent from the taskbar. Never set this for normal use. |

Each note record stores `id`, `title`, `content` (Tiptap HTML), `plainText`, `color`, `outline`, `pinned`, `createdAt`, `updatedAt`, `alwaysOnTop`, and optional `bounds`. Settings store optional `libraryBounds`, `libraryMaximized`, `lastSelectedNoteId`, `trayHintShown`, and `seeded`.

To back up or move your notebook, close Hearth (tray → `Quit Hearth`) and copy the whole data folder, including `attachments\`. To restore, put the folder back where About Hearth says it belongs (or point `HEARTH_USER_DATA` at it for development) and launch Hearth.

## How it works

- **Main process (`src/main/`)** owns the single instance lock, the `NotesStore` JSON repository, the `AttachmentStore`, the custom `hearth-asset` protocol, the library window, one BrowserWindow per floating note, the tray, the jump list, notifications, and every external-link open.
- **Preload (`src/preload/`)** exposes one frozen `window.hearth` API over a context-isolated, sandboxed bridge. No raw IPC, filesystem, shell, or Node APIs reach the renderer.
- **Renderer (`src/renderer/`)** is one Vite bundle used by two window modes selected by query string: `?window=library` renders the library, and `?window=note&id=<id>` renders a floating note window. Both share the same Tiptap editor configuration, toolbar, appearance popover, dialogs, toasts, save-status component, and tone tokens.
- **Saving** is debounced and serialised in the renderer, then written atomically by the main process: write `notes.json.tmp`, copy the current `notes.json` to `notes.backup.json`, rename the temp file over `notes.json` (with one 50 ms retry). A close or quit uses a `window:flush-request` / `window:flush-done` handshake with a 1500 ms timeout before the store flushes its queue.

The full structure, invariants, failure modes, and security boundaries are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/SECURITY.md`](docs/SECURITY.md).

## What goes wrong and what to do

| Symptom | Meaning | What to do |
|---|---|---|
| A banner says Hearth restored your notes from the last good backup | `notes.json` could not be parsed, so the backup was used and the unreadable file was kept as `notes.corrupt-<stamp>.json` | Review your notes, then use `Open data folder` in the banner or About to inspect or remove the preserved file. |
| A banner says a fresh notebook was started | Both `notes.json` and `notes.backup.json` were unreadable; the damaged main file was preserved as `notes.corrupt-<stamp>.json` | Do not keep writing over the data folder before opening it and copying out anything you need. |
| Status says `Couldn't save` with `Retry` | The disk write failed, for example because the disk is full or the data folder is not writable | Free space or fix permissions, then choose `Retry`. Closing the library or quitting also flushes, and a failed quit offers `Keep Hearth open` instead of losing edits. |
| A floating note refuses to come back to the library | Its latest save failed, so main kept the window open rather than showing a stale copy in the library | Retry the save in the floating window, then choose `Bring note back to library` again. |
| The library shows “`"Title"` is floating” instead of the editor | The note is open in its own window, and the library deliberately does not edit it concurrently | Choose `Focus note window` to switch to it or `Bring back to library` to close it and edit it in the library. |
| A link is rejected with an inline message | Only `http:`, `https:`, and `mailto:` links are accepted, and `mailto:` needs a valid address | Enter a full web address such as `https://example.com` or `mailto:hello@example.com`. |
| An image is rejected | Only PNG, JPEG, WebP, and GIF inputs are accepted, with limits of 25 MB input, 8 MB for GIF, and 15 MB for the stored attachment | Resize or convert the image and try again. The note is left unchanged when insertion fails. |
| A note shows `Image unavailable` | The attachment file is missing or its URL is not a valid `hearth-asset://local/...` address | Restore the attachment from a backup if you have one; the rest of the note still opens. |
| Closing the library did not quit Hearth | This is intentional: closing the library hides it to the tray so floating notes stay open | Use the tray menu's `Quit Hearth`. The first time, a notification explains that Hearth is still in the tray. |

## Develop, test, and release

| Task | Command |
|---|---|
| Install dependencies | `npm install` |
| Run in development with HMR | `npm run dev` |
| Typecheck | `npm run typecheck` |
| Unit tests (Vitest) | `npm test` |
| Unit tests in watch mode | `npm run test:watch` |
| Production build (typecheck + unit tests + electron-vite build) | `npm run build` |
| Run the built app locally | `npm start` |
| Electron end-to-end tests (build + Playwright) | `npm run test:e2e` |
| Regenerate icons from the SVG sources | `npm run icons` |
| Build the Windows installer | `npm run dist` |
| Build an unpacked Windows app directory | `npm run dist:dir` |

`npm run test:e2e` builds first, then Playwright launches the built app in `out/` with a throwaway `HEARTH_USER_DATA` folder per test, `HEARTH_E2E=1`, and `HEARTH_TEST_INVISIBLE=1`. The suite is serial (`workers: 1`); its native windows render at full rate but are transparent, click-through, non-focusable, and absent from the taskbar, and drag tests use a virtual main-process cursor instead of the real OS pointer. It asserts DOM, persisted JSON, and main-process window state instead of screenshots. Traces, videos, and screenshots are disabled.

Development happens on `dev` in small atomic commits with `type(scope): summary` subjects and bodies covering why, what changed, alternatives considered, and verification. Production is promoted by cherry-picking selected `dev` commits onto a release branch cut from `main`, fast-forwarding `main`, and tagging `vX.Y.Z`; there are no merge commits and published tags are immutable. See [`docs/RELEASES.md`](docs/RELEASES.md) for release contents and verification.

## Documentation

- [`docs/INDEX.md`](docs/INDEX.md) - documentation map and reading order.
- [`docs/STATE.md`](docs/STATE.md) - current verified truth.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) - components, data flow, invariants, failure modes.
- [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) - measured performance method, results, and tradeoffs.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) - architecture and design decision records.
- [`docs/RELEASES.md`](docs/RELEASES.md) - release history and verification evidence.
- [`docs/SECURITY.md`](docs/SECURITY.md) - threat model and security controls.
- [`docs/DEVNOTES.md`](docs/DEVNOTES.md) - experiments, cleanup inventory, and follow-ups.
- [`docs/WORKLOG.md`](docs/WORKLOG.md) - chronological history.
- [`docs/PLAN.md`](docs/PLAN.md) - original product and build plan, reconciled to the implementation.
- [`AGENTS.md`](AGENTS.md) - project-local rules for agents and maintainers.

Repository: <https://github.com/qusielh/hearth-notes>
