# State

- **Profile:** product
- **Last verified:** 2026-12-17 @ `e9a0b15` (source, unit tests, E2E and packaged build from the same tree)
- **Overall status:** working
- **Release:** `v0.1.0` tagged on `main` (2026-12-17); `dev` carries the same tree as cherry-picked source commits.

Current truth only. History belongs in `WORKLOG.md`; rationale belongs in `DECISIONS.md`.

## Works

- **Library window** (`src/renderer/src/components/LibraryWindow.tsx`): shelf with pinned-first search/filter (`All`/`Pinned`), note creation, rich-text workspace, tone/outline customiser, About dialog, recovery banner, boot/empty/placeholder states, drag-out hint, and keyboard shortcuts (`Ctrl+N`, `Ctrl+F`, `Escape` clears a non-empty search). Verified 2026-12-17 by `tests/e2e/library.spec.ts` and `tests/e2e/windows.spec.ts`.
- **Rich-text editor** (`src/renderer/src/editor/`): Tiptap with StarterKit (headings 1-3, lists, checklist, quote, code block, divider, history 100), underline, text colour/style, multicolour highlight, link (validated `http`/`https`/`mailto` only), custom outline mark, custom attachment-only image extension, placeholder, trailing paragraph. Save debounce and serialised writes via `useNoteDraft`; `Saved` appears only after main confirms the disk write. Verified 2026-12-17 by `tests/e2e/library.spec.ts` (formatting, links, tone/outline, images) and unit tests in `tests/shared.test.ts`.
- **Floating note windows** (`src/main/index.ts`, `src/renderer/src/components/NoteWindow.tsx`): own native window per note, 470×640 default / 360×460 minimum, tone-aware title-bar overlay and background, native title updates (`<title> — Hearth`), per-note persisted bounds, always-on-top pin, Note actions menu (`Open Hearth`, `Bring note back to library`, `Delete note`), `Ctrl+W` / `Ctrl+N`, off-screen bounds correction, drag-out detachment only when the OS cursor is outside library bounds, and single-writer enforcement. Verified 2026-12-17 by `tests/e2e/windows.spec.ts` and `tests/shared.test.ts`.
- **Tray and process lifecycle** (`src/main/index.ts`): library close hides to tray without quitting; one-time tray hint notification (suppressed under `HEARTH_E2E=1`); tray menu with `Open Hearth`, `New note`, `Floating notes` submenu, `Quit Hearth`; single-instance lock and second-instance argument handoff; launch args `--note=<id>`, `--note <id>`, `--new-note`; packaged Windows jump list; all quit paths routed through `before-quit` → `requestQuit()` with a 1500 ms flush handshake per window. Verified 2026-12-17 by `tests/e2e/windows.spec.ts` (10 scenarios) and by the packaged-app launch check recorded in `RELEASES.md` (hide-to-tray, `--new-note`, `--note=<id>`, single-instance handoff).
- **Persistence and recovery** (`src/main/store.ts`, `src/shared/note-utils.ts`): version 1 JSON in `%APPDATA%\Hearth\notes.json`; atomic temp-file write with backup copy and one 50 ms retry; backup restore and corrupt-file preservation with user-visible notice; fresh install seeds the pinned `Welcome to your nook` note once; deleting every note never re-seeds; clamping for title (200), plain text (40,000), content (20 MB); legacy `honey` tone loads as `mist`; `updatedAt` bumps only for title/content/plainText/color/outline. Verified 2026-12-17 by `tests/store.test.ts` (12 tests), `tests/e2e/library.spec.ts`, and `tests/e2e/windows.spec.ts`.
- **Images and attachments** (`src/renderer/src/lib/image.ts`, `src/main/attachments.ts`, `src/shared/attachments.ts`, protocol in `src/main/index.ts`): picker/paste/drop; PNG/JPEG/WebP re-encoded to WebP within 1800 px (JPEG fallback); GIF ≤8 MB kept; 25 MB input limit, 15 MB stored limit; SVG and other types rejected; UUID-only attachment paths; `hearth-asset://local/<noteId>/<uuid>.<ext>` protocol registered after `app.whenReady()`; startup garbage collection; note deletion removes its attachment folder. Verified 2026-12-17 by `tests/attachments.test.ts` (4 tests), `tests/shared.test.ts`, and `tests/e2e/library.spec.ts` (image and delete scenarios).
- **Appearance system**: eight tones (`mist`, `rose`, `sage`, `sky`, `lavender`, `clay`, `cocoa`, `moon`) and four outlines (`soft`, `stitched`, `double`, `bare`); muted blue-grey "mist" palette and icons replaced the earlier honey/amber identity. In-app mark, `resources/icon.svg`, `resources/tray-icon.svg`, and generated `.ico`/`.png` icons all recoloured. Verified 2026-12-17 by `tests/e2e/library.spec.ts` (tone/outline scenario), `tests/store.test.ts` (cycle + legacy migration), `tests/shared.test.ts`, and visual acceptance left to the owner (no self-review screenshots).
- **Security controls**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, frozen `window.hearth` preload (21 methods), role-scoped IPC via `requireRole` on 15 of 17 invoke handlers (exceptions `app:info`, `app:open-data-folder`; `window:flush-done` resolves only the sender's flush), production-only CSP injected by `productionCsp()` in `electron.vite.config.ts`, navigation/window-open denial, validated external URLs, path-validated custom protocol, devtools only when unpackaged. Verified 2026-12-17 by `tests/e2e/library.spec.ts` (sandbox globals, CSP presence) and static review recorded in `docs/SECURITY.md`.
- **Build and tests**: `npm run test:e2e` on 2026-12-17 at `34df856` completed the typecheck, 28 Vitest tests across 3 files, electron-vite build, and 19 Playwright tests (9 library, 10 windows) with all passing in 1.1 minutes. The same build phase passed again at `e9a0b15` during the installer build.
- **Packaged Windows build** (`dist/Hearth-Setup-0.1.0.exe`, `dist/win-unpacked/Hearth.exe`): electron-builder 26.18.0 produced the NSIS x64 installer (128,367,676 bytes; SHA-256 `D736DE40074C6B1C9AE4DA398D1A3539CA6A10A262F1102FA9D4FAA91C230842`; ProductName `Hearth`, ProductVersion `0.1.0`, Company `Qusie`, embedded cool blue-grey icon) and the unpacked app (251,237,376 bytes; SHA-256 `1217B8AFB2450F8845274C471237E3C6AA93BD2FA8518DE6461AF3358967B842`; ProductName `Hearth`, FileDescription `Hearth`, ProductVersion `0.1.0.0`). Launched `dist/win-unpacked/Hearth.exe` with an isolated `HEARTH_USER_DATA` folder and `HEARTH_E2E=1`: seeded `Welcome to your nook` (`mist`, pinned), visible window titled `Hearth` with a window icon (`WM_GETICON` non-zero), closing the library kept the process alive with zero visible windows and persisted `trayHintShown: true`, a second launch with `--new-note` exited 0 while the first instance opened `Untitled note — Hearth` (`rose`), and a third launch with `--note=<welcome-id>` exited 0 and opened `Welcome to your nook — Hearth` alongside it. Verified 2026-12-17; full evidence and gaps in `RELEASES.md` under v0.1.0.

## Broken / known issues

- **Installer is unsigned.** `electron-builder.yml` configures no code-signing certificate, so Windows SmartScreen is expected to warn on first launch of an installer built on this machine. Tracked in `DEVNOTES.md`.
- **Installer not executed during verification.** `dist/Hearth-Setup-0.1.0.exe` was built and its metadata and icon inspected, and the unpacked packaged app from the same build was launched, but the installer itself was not run. Start-menu/desktop shortcuts, uninstaller, install-directory choice, and run-after-finish are unverified; the jump list is registered in packaged code but was not visually inspected. Tracked in `DEVNOTES.md`.
- **GitHub release asset not published.** `v0.1.0` exists as a git tag; there is no GitHub Release or uploaded installer asset. The installer stays local in `dist/` (gitignored). Tracked in `DEVNOTES.md`.
- **E2E suite depends on real window focus.** One earlier link-dialog run missed typed input when real keyboard activity from outside the test landed in the focused test window; it did not reproduce in the final full run or more than 20 subsequent isolated repetitions. On 2026-12-17 the confirmation rerun on `release/0.1.0` was disturbed by a foreground game that also held the OS cursor clipped at the screen centre: 16 of 19 tests passed, while the byte-identical code passed 19/19 at `34df856`. This is a test-environment constraint, not a product defect; a clean rerun on a free desktop is tracked in `DEVNOTES.md`.
- **No measured performance baselines.** Cold start, typing latency, and write times have not been benchmarked; there is no `PERFORMANCE.md`. Target figures in `PLAN.md` section 12 are goals, not measurements.
- **Tray-failure path is unhandled `[inferred]`.** `createTray()` does not catch `Tray` construction errors, and `Menu.setApplicationMenu(null)` leaves no fallback menu; if tray creation failed, startup would reject before the library opens. Not reproduced on Windows; tracked in `DEVNOTES.md`.
- **Renderer crash recovery is not implemented `[inferred]`.** No `render-process-gone` handler reloads a crashed note or library renderer; the window would need to be closed and reopened. Not reproduced; tracked in `DEVNOTES.md`.

## In progress

- Nothing. `v0.1.0` is built, verified, documented, promoted to `main`, and tagged.

## Next actions

1. Address the follow-ups in `DEVNOTES.md` for the next version: tray creation guard, renderer crash recovery, code signing, packaged jump-list/shortcut verification, and measured performance baselines.
2. Re-run `npm run test:e2e` on the release tree when the desktop is free of games/fullscreen apps to reconfirm 19/19; the release-branch confirmation run was disturbed by outside desktop activity (16/19, identical code passed 19/19 at `34df856`; see `RELEASES.md`).
3. If a downloadable GitHub Release is wanted, add an explicit release workflow that attaches signed installers and asks before publishing assets.

## Risks and constraints

- The repository `qusielh/hearth-notes` is public per the owner's request; the local data folder and any personal notes must never be committed.
- Windows only: the packaging target is NSIS x64 and the tray/jump-list/title-bar overlay behaviour is Windows-specific. The E2E suite runs on this Windows machine with real native windows.
- The E2E suite launches visible windows that take OS focus; do not type in other windows during a run.
- `HEARTH_USER_DATA` and `HEARTH_E2E=1` are test/development hooks compiled into the main process; they must not be set in normal use or in shortcuts.
- Building the installer on this machine required `-c.electronDist=<repo>\node_modules\electron\dist` and `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/` because GitHub release asset downloads timed out. `npm run dist` remains the normal command on a network that can reach GitHub.
- `main` is production and `dev` is development; releases are cherry-picked onto a release branch cut from `main` and fast-forwarded. Published tags are immutable; never force-push `main`.

## Known inconsistencies

- None known. `docs/PLAN.md` was reconciled to the code in `e9a0b15`; this release commit updates the plan's packaging status, test evidence references, and release wording alongside `RELEASES.md`, `README.md`, `STATE.md`, `WORKLOG.md`, `DEVNOTES.md`, `SECURITY.md`, `ARCHITECTURE.md`, `INDEX.md`, and `AGENTS.md`.

## Resume here

- **Read first:** `INDEX.md`, then this file, then `RELEASES.md` for the v0.1.0 evidence.
- **Next command:** `git log --oneline -5 main` or `npm test`
- **Blocked by:** nothing.
