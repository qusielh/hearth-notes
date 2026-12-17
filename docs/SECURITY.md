# Security

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-17 @ `e9a0b15` (packaged build from the same tree)
- **Audience:** maintainers, agents, and anyone reviewing Hearth before installing it
- **Related:** [`INDEX.md`](INDEX.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DECISIONS.md`](DECISIONS.md), [`DEVNOTES.md`](DEVNOTES.md)

## Scope and model

Hearth is a single-user, local-first Windows desktop app. There is no server, no account system, no authentication, no telemetry, no auto-update, and no secret storage. The security goal is to keep local notes and images private to the PC, prevent untrusted note content or renderer compromise from gaining filesystem/shell access or loading remote code, and avoid losing data on failure.

### Assets

- Note contents, titles, attachment images, and metadata in `%APPDATA%\Hearth\`.
- The user's Windows account and files reachable by it, which must not become reachable from note content.
- The browser and shell environment, which must only be invoked deliberately for validated `http`/`https`/`mailto` links.

### Trust boundaries

| Zone | Trust | Examples |
|---|---|---|
| Main process | Trusted | `src/main/index.ts`, `store.ts`, `attachments.ts`; Electron APIs; packaged `out/main` and `out/preload` |
| Preload bridge | Trusted, minimal | Frozen `window.hearth` with named methods only |
| Renderer (library and note windows) | Semi-trusted | Bundled React/Tiptap UI; handles untrusted note HTML, clipboard content, link URLs, dropped files |
| User data on disk | Untrusted input at load | `notes.json`, `notes.backup.json` may be edited or corrupted by other programs; loaded and validated before use |
| Command-line arguments / second-instance argv | Untrusted input | `--note=<id>`, `--note <id>`, `--new-note`; ids must exist in the store |
| External world | Untrusted | Opened only in the default browser via `shell.openExternal` after validation; no remote content is loaded into Electron |

## Controls

### Process and renderer isolation

- Every BrowserWindow uses `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, and a preload script (`baseWindowOptions()` in `src/main/index.ts`).
- The preload exposes one object (`window.hearth`) with 21 named methods: 17 invoke methods and 4 subscription methods, each returning an unsubscribe callback. It does not expose `ipcRenderer`, `require`, `process`, filesystem paths, or arbitrary channel names. E2E verifies `typeof window.require === 'undefined'`, `typeof window.process === 'undefined'`, and `Object.isFrozen(window.hearth) === true`.
- Main sets `Menu.setApplicationMenu(null)`; devtools can only be toggled with `F12` when `!app.isPackaged` (`attachNavigationGuards`). Packaged builds have no devtools shortcut.
- `app.on('web-contents-created')` prevents `<webview>` attachment for every `webContents`.

### Content Security Policy

The production build injects this CSP into `out/renderer/index.html` via the build-only `productionCsp()` plugin in `electron.vite.config.ts` (it is verified present by the E2E fresh-start test):

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' hearth-asset: data: blob:; font-src 'self' data:;
connect-src 'self'; media-src 'none'; object-src 'none'; frame-src 'none';
base-uri 'none'; form-action 'none'
```

- Scripts are local bundled files only; `unsafe-eval` is absent and is asserted absent in the E2E test. The development server needs inline scripts and websocket HMR, so the CSP is injected for builds only; production packages do not use the dev server.
- `style-src 'unsafe-inline'` is required for Tiptap text-colour and highlight marks stored as inline `style` attributes and for CSS custom properties; scripts remain strictly self-only, so style injection cannot execute code.
- Images may come only from the local bundle, `hearth-asset:`, `data:`, or `blob:` (the last two are needed for canvas/image processing previews); no remote HTTP(S) image origins are allowed. `connect-src 'self'` prevents fetch/XHR/websocket exfiltration from the renderer.
- Fonts are bundled through Fontsource; `font-src 'self' data:` allows local bundled font data.

### Navigation and external links

- `setWindowOpenHandler` always returns `{ action: 'deny' }`; no Electron window or popup is ever opened from page content.
- `will-navigate` calls `event.preventDefault()` unconditionally, so dropped files, links, or script cannot navigate a Hearth window away from its local bundle.
- Both handlers pass the URL through `normalizeLinkUrl` (`src/shared/url.ts`) and only call `shell.openExternal` when it returns `ok: true`.
- `open-external` IPC also calls `requireRole` and re-validates with `normalizeLinkUrl` in main before `shell.openExternal`.
- Allowed schemes are `http:`, `https:`, and `mailto:` only. A denylist and scheme allowlist reject `javascript:`, `data:`, `file:`, `vbscript:`, `blob:`, `about:`, `chrome:`, `chrome-extension:`, `ms-msdt:`, and `shell:` regardless of case or leading whitespace. Bare host names and `www.` addresses are prefixed with `https://`; `mailto:` requires a syntactically valid address; invalid hosts/missing host names are rejected with specific inline errors. Links are shown with `target="_blank"` and `rel="noopener noreferrer nofollow"` and open inside Hearth only on `Ctrl+Click` via `openExternal`; plain clicks do not navigate.
- E2E verifies link validation errors and editing; unit tests (`tests/shared.test.ts`) verify dangerous schemes, casing/spacing bypass attempts, bare hosts, mailto, and already-normalised URLs.

### IPC authorization and validation

- Channel names are shared constants (`src/shared/channels.ts`); there are 22 channels: 17 `invoke` handlers, 4 main-to-renderer events (`notes:changed`, `floating:changed`, `library:select-note`, `window:flush-request`), and 1 renderer-to-main send (`window:flush-done`).
- Fifteen of the seventeen invoke handlers call `requireRole(event)`, which looks up the sender `webContents.id` in `windowRoles` (populated only at `BrowserWindow` creation) and rejects unknown senders with `This window is not allowed to perform that action.` Closing a window removes its role. The two exceptions are deliberate and narrow: `app:info` returns only the app name, version, and `userData` path (the same information shown in About Hearth), and `app:open-data-folder` opens the `userData` folder in Explorer (it reads no note content). `window:flush-done` is a one-way send listener that resolves only the pending flush entry keyed by `event.sender.id`; it carries no payload and reads or writes no data.
- Capability rules:
  - `app:bootstrap` is available to both roles; `notice` is returned only to the library.
  - `notes:create` is library-only.
  - `notes:get`: a note window can read only its own id; the library can read any note, but never displays a floating note's editor.
  - `notes:update`, `attachments:save`: blocked for the library when the note is floating; a note window can only update/attach to its own note (`requireEditableNote`).
  - `notes:delete`: allowed from the library or the note's own window only; a note window cannot delete another note.
  - `notes:detach-from-drag`: library-only and only opens a window when main's own `screen.getCursorScreenPoint()` is outside the library bounds.
  - `notes:open-window`: library-only. `notes:return-to-library`: the note's own window (or library) only; flushes before close.
  - `notes:focus-window`, `library:open`, `notes:create-floating`, `window:close`: any registered role, scoped to that role's own window(s).
  - `library:set-selected`: library-only, ignores unknown ids or non-string values.
  - `attachments:save`: validates note id/editability, MIME in `{image/webp, image/jpeg, image/png, image/gif}`, `ArrayBuffer`/typed-array data, and the 15 MB limit in `AttachmentStore`.
  - `notes:update` patch validation (`sanitizePatch`): only known keys are read, each must have the correct primitive type, colour must be in `NOTE_COLORS`, outline in `NOTE_OUTLINES`; unknown keys are ignored.
- Errors cross IPC as ordinary `Error` messages, not stack traces. Renderer-facing errors are mapped through `errorMessage`.

### Notes data and HTML

- `NotesStore.load` validates `notes.json` structurally (`version === 1`, array of notes with valid ids, strings, ISO dates, colour/outline sets, booleans, optional valid bounds). Any invalid note rejects the whole file rather than silently dropping writing, so recovery uses the complete backup; E2E and unit tests cover corrupt-file preservation and backup restore.
- Note HTML is loaded into Tiptap, which parses it against the configured schema. Only supported nodes/marks survive (paragraphs, headings 1-3, lists/checklists, blockquotes, code blocks, horizontal rule, text, bold/italic/strike/code/underline, text style colour, highlight, link, outline mark, local image); unknown elements and attributes are discarded. The renderer never uses `dangerouslySetInnerHTML` for note content.
- `LocalImage` (`src/renderer/src/editor/extensions.ts`) implements parsing and rendering only for `hearth-asset://local/<uuid>/<uuid>.<ext>` URLs that pass `parseAttachmentUrl`; everything else renders as `<span class="missing-image">Image unavailable</span>` and is not requested. Pasted remote `<img>` tags are therefore not loaded.
- `Link` is configured with `openOnClick: false`, `autolink: true`, `linkOnPaste: true`, protocols `http`, `https`, `mailto`, and HTML attributes `target="_blank"`, `rel="noopener noreferrer nofollow"`, `title="Ctrl+click to open"`. URL validation is enforced on input, and again in main before external open.
- Tiptap `TextOutline` only stores `data-outline="true"`; text colour/highlight marks set inline `style` attributes from the fixed palette (no arbitrary user CSS is accepted by the toolbar).

### Filesystem and attachment path safety

- Attachment paths are always generated in main: `attachments\<noteId>\<uuid>.<ext>`. `isValidNoteId`/`isValidAttachmentFilename`/`isValidNoteId` UUID regexes are checked before any path construction in `AttachmentStore.noteDir`, `save`, `removeNote`, and `resolveUrl`.
- `save` checks the resolved destination is inside `this.rootDir + sep` and writes with flag `wx` (fail if a file already exists); directories are created under the validated note id.
- `resolveUrl` parses only `hearth-asset://local/<noteId>/<filename>` with no query string or hash, exactly two path segments, valid UUIDs, and an allowed extension (`webp`, `jpg`, `png`, `gif`). It checks the resolved path remains inside the attachments root before returning the path and MIME type. Unit tests cover traversal, query/fragment, wrong host, and odd filenames.
- The protocol handler (`registerAttachmentProtocol`) reads only the resolved file and returns 404 for invalid URLs, missing files, or read errors. It sets `Content-Type`, `Content-Length`, and `Cache-Control: no-cache`. It is registered after `app.whenReady()` because Electron 45 rejects earlier session access.
- `collectGarbage` deletes only known orphan folders/files under the attachments root and catches/ignores per-item errors. Saved note folders are never served by path from the renderer.

### Data privacy and secrets

- No code sends notes, images, or metadata over the network. Runtime dependencies are bundled; the only network-capable behaviour is `shell.openExternal` on a user-requested validated link, which hands the URL to the user's default browser outside Hearth.
- E2E and Playwright dependencies are dev-only and are not loaded by the packaged app. No analytics SDK, crash reporter, or auto-updater is configured.
- There are no secrets in the repository. The `.gitignore` excludes `.env*`, build outputs, logs, and test artifacts. `electron-builder.yml` contains only public product metadata and a copyright line.
- `HEARTH_USER_DATA` (data-folder override) and `HEARTH_E2E=1` (suppresses the first-hide notification) are non-secret dev/test hooks. They are documented in `DEVNOTES.md` as not-for-normal-use.

### Release and distribution

- `package.json` is marked `"private": true`; the GitHub repository is public by the owner's request, and no notebook data lives in the repository.
- The NSIS installer runs per-user by default (`perMachine: false`), allows changing the install directory, creates desktop and Start-menu shortcuts named `Hearth`, and does not delete app data on uninstall (`deleteAppDataOnUninstall: false`) so notes survive uninstalling.
- The v0.1.0 installer and `Hearth.exe` are unsigned because no code-signing certificate is configured; electron-builder reported `no code signing certificate configured, signing is skipped` for both. See findings.
- `v0.1.0` is a git tag on `main`; no GitHub Release or installer asset was published, and the installer remains local in gitignored `dist/`. On the build machine, electron-builder's GitHub download for Electron timed out, so the build used the npm-installed Electron dist (`-c.electronDist`) and the npmmirror binaries mirror via `ELECTRON_BUILDER_BINARIES_MIRROR`; no project file or signing configuration changed.

## Verification evidence

- 2026-12-17 @ `34df856`: `npm run test:e2e` passed the typecheck, 28 unit tests, electron-vite build, and 19 Playwright tests. `tests/e2e/library.spec.ts` asserts the production CSP meta tag contains `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `frame-src 'none'`, and does not contain `unsafe-eval`; asserts `require` and `process` are undefined in the renderer and `window.hearth` is frozen; asserts the About dialog does not leak anything beyond name/version/dataPath; asserts link validation errors and rejection of unsupported inputs.
- `tests/shared.test.ts` passed 12 tests covering URL normalisation/scheme blocking, external-open guard, attachment URL build/parse/traversal rejection, attachment HTML extraction, clamps, sorting, summaries, bounds fitting, and launch argument parsing.
- `tests/attachments.test.ts` passed 4 tests covering save/resolve inside root, MIME/empty/invalid-id/traversal rejection, folder removal, and GC boundaries.
- `tests/e2e/windows.spec.ts` passed 10 tests covering failed-save guards (an unwritable notebook keeps the note window open), library/note coordination, launch arguments, single-instance handoff, and deletion destroying the floating window.
- 2026-12-17 @ `e9a0b15`, packaged build: `dist/win-unpacked/Hearth.exe` was launched against an isolated `HEARTH_USER_DATA` folder. It seeded the pinned `Welcome to your nook` note (`mist`), showed a visible `Hearth` window with a non-zero `WM_GETICON`, hid to tray on library close while the process stayed alive (zero visible windows, `trayHintShown: true` persisted), and handled `--new-note` and `--note=<id>` through single-instance handoff (second and third launches exited 0; floating windows `Untitled note — Hearth` and `Welcome to your nook — Hearth` opened in the first instance). `dist/win-unpacked/resources/app.asar` lists `out/main/index.js`, `out/preload/index.js`, and the built renderer assets; `resources/icon.png`, `tray.png`, and `tray@2x.png` are present as extraResources. The installer and `Hearth.exe` are unsigned, and `dist/Hearth-Setup-0.1.0.exe` itself was not executed, so shortcut, uninstaller, jump-list, tray-icon, and taskbar/Alt-Tab visuals were not exercised in the packaged check.
- A `security-review` pass was not separately commissioned for v0.1.0; the controls above were verified against source and the automated tests listed. Treat the "Findings and limitations" section as the current review record.

## Findings and limitations

No known critical or high-severity vulnerabilities were identified in the code at `e9a0b15` (the application code is unchanged from `34df856`, where the review and automated suite were run) through source review and the automated suite. The following limitations are recorded honestly:

| Item | Severity | Description | Status / follow-up |
|---|---|---|---|
| Unsigned installer and executable | Medium (trust) | Without an Authenticode certificate, Windows SmartScreen can warn; users cannot cryptographically verify the build came from the owner. The v0.1.0 installer and exe were built unsigned (no certificate configured). | Accepted for v0.1.0 local build; code signing tracked in `DEVNOTES.md`. |
| Plaintext notes on disk | Low (by design) | Anyone with access to the Windows account or a copied `%APPDATA%\Hearth` folder can read notes and images. | By design for a local notebook; no encryption claimed. Users should protect their Windows account and backups. |
| Tiptap schema as the HTML sanitizer | Low | There is no separate DOMPurify pass; safety relies on Tiptap/ProseMirror parsing the saved HTML against the configured schema and on CSP. The schema is narrow, but a future extension that adds raw HTML or an unsafe attribute could widen the surface if not reviewed. | Keep every new extension's `parseHTML`/`renderHTML` explicit and covered by tests; consider a sanitizer pass if raw HTML nodes are ever added. |
| `style-src 'unsafe-inline'` in CSP | Low | Required for Tiptap inline colour/highlight styles. It allows inline style attributes, not inline scripts; script execution still requires `'self'`. | Accepted; re-evaluate if Tiptap moves colour marks to CSS classes. |
| Tray creation failure unhandled `[inferred]` | Low (availability) | `createTray()` is not guarded and there is no fallback exit menu; failure would reject startup before windows open. Not reproduced. | Tracked in `DEVNOTES.md`; consider guarded startup for v0.1.1. |
| Renderer crash recovery missing `[inferred]` | Low (availability) | No `render-process-gone` handler; a crashed renderer leaves a blank window to close and reopen. Not reproduced; data already saved stays on disk. | Tracked in `DEVNOTES.md`. |
| `HEARTH_USER_DATA` override active in production main code | Low | An attacker who can set environment variables for the user's session could redirect Hearth to another data folder (they could already read/write files as that user). | Accepted as a dev/test hook; documented as not for shortcuts. |
| External links open the default browser | Informational | A validated URL is handed to the OS browser, where its own security model applies. Hearth validates only scheme/shape, not destination trustworthiness. | Standard behaviour; link title and README explain. |
| Playwright/dev dependency supply chain | Informational | Build relies on npm packages and electron-builder's NSIS download; `package-lock.json` pins resolved versions. | Run `npm audit` before future releases if network access is available; not run for this record `[unknown]`. |

## Reporting

Hearth is a personal project maintained by its owner (`qusielh`). Security issues can be raised privately through the repository's GitHub security advisory channel if enabled, or directly to the owner. Do not include personal note contents in a report.
