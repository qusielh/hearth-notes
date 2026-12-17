# State

- **Profile:** product
- **Last verified:** 2026-12-17 @ `34df856`
- **Overall status:** working

Current truth only. History belongs in `WORKLOG.md`; rationale belongs in `DECISIONS.md`.

## Works

- **Library window** (`src/renderer/src/components/LibraryWindow.tsx`): shelf with pinned-first search/filter (`All`/`Pinned`), note creation, rich-text workspace, tone/outline customiser, About dialog, recovery banner, boot/empty/placeholder states, drag-out hint, and keyboard shortcuts (`Ctrl+N`, `Ctrl+F`, `Escape` clears search). Verified 2026-12-17 by `tests/e2e/library.spec.ts` and `tests/e2e/windows.spec.ts`.
- **Rich-text editor** (`src/renderer/src/editor/`): Tiptap with StarterKit (headings 1-3, lists, checklist, quote, code block, divider, history 100), underline, text colour/style, multicolour highlight, link (validated `http`/`https`/`mailto` only), custom outline mark, custom attachment-only image extension, placeholder, trailing paragraph. Save debounce and serialised writes via `useNoteDraft`; `Saved` appears only after main confirms the disk write. Verified 2026-12-17 by `tests/e2e/library.spec.ts` (formatting, links, tone/outline, images) and unit tests in `tests/shared.test.ts`.
- **Floating note windows** (`src/main/index.ts`, `src/renderer/src/components/NoteWindow.tsx`): own native window per note, 470×640 default / 360×460 minimum, tone-aware title-bar overlay and background, native title updates (`<title> — Hearth`), per-note persisted bounds, always-on-top pin, Note actions menu (`Open Hearth`, `Bring note back to library`, `Delete note`), `Ctrl+W` / `Ctrl+N`, off-screen bounds correction, drag-out detachment only when the OS cursor is outside library bounds, and single-writer enforcement. Verified 2026-12-17 by `tests/e2e/windows.spec.ts` and `tests/shared.test.ts`.
- **Tray and process lifecycle** (`src/main/index.ts`): library close hides to tray without quitting; one-time tray hint notification (suppressed under `HEARTH_E2E=1`); tray menu with `Open Hearth`, `New note`, `Floating notes` submenu, `Quit Hearth`; single-instance lock and second-instance argument handoff; launch args `--note=<id>`, `--note <id>`, `--new-note`; packaged Windows jump list; all quit paths routed through `before-quit` → `requestQuit()` with a 1500 ms flush handshake per window. Verified 2026-12-17 by `tests/e2e/windows.spec.ts` (9 scenarios, including failed-save close guard and second-instance handoff).
- **Persistence and recovery** (`src/main/store.ts`, `src/shared/note-utils.ts`): version 1 JSON in `%APPDATA%\Hearth\notes.json`; atomic temp-file write with backup copy and one 50 ms retry; backup restore and corrupt-file preservation with user-visible notice; fresh install seeds the pinned `Welcome to your nook` note once; deleting every note never re-seeds; clamping for title (200), plain text (40,000), content (20 MB); legacy `honey` tone loads as `mist`; `updatedAt` bumps only for title/content/plainText/color/outline. Verified 2026-12-17 by `tests/store.test.ts` (12 tests), `tests/e2e/library.spec.ts`, and `tests/e2e/windows.spec.ts`.
- **Images and attachments** (`src/renderer/src/lib/image.ts`, `src/main/attachments.ts`, `src/shared/attachments.ts`, protocol in `src/main/index.ts`): picker/paste/drop; PNG/JPEG/WebP re-encoded to WebP within 1800 px (JPEG fallback); GIF ≤8 MB kept; 25 MB input limit, 15 MB stored limit; SVG and other types rejected; UUID-only attachment paths; `hearth-asset://local/<noteId>/<uuid>.<ext>` protocol registered after `app.whenReady()`; startup garbage collection; note deletion removes its attachment folder. Verified 2026-12-17 by `tests/attachments.test.ts` (4 tests), `tests/shared.test.ts`, and `tests/e2e/library.spec.ts` (image and delete scenarios).
- **Appearance system**: eight tones (`mist`, `rose`, `sage`, `sky`, `lavender`, `clay`, `cocoa`, `moon`) and four outlines (`soft`, `stitched`, `double`, `bare`); muted blue-grey "mist" palette and icons replaced the earlier honey/amber identity. In-app mark, `resources/icon.svg`, `resources/tray-icon.svg`, and generated `.ico`/`.png` icons all recoloured. Verified 2026-12-17 by `tests/e2e/library.spec.ts` (tone/outline scenario), `tests/store.test.ts` (cycle + legacy migration), `tests/shared.test.ts`, and visual inspection left to the owner (no self-review screenshots).
- **Security controls**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, frozen `window.hearth` preload, role-scoped IPC via `requireRole`, production-only CSP injected by `productionCsp()` in `electron.vite.config.ts`, navigation/window-open denial, validated external URLs, path-validated custom protocol, devtools only when unpackaged. Verified 2026-12-17 by `tests/e2e/library.spec.ts` (sandbox globals, CSP presence) and static review recorded in `docs/SECURITY.md`.
- **Build and tests**: `npm run test:e2e` on 2026-12-17 at `34df856` completed the typecheck, 28 Vitest tests across 3 files, electron-vite build, and 19 Playwright tests (9 library, 10 windows) with all passing in 1.1 minutes.

## Broken / known issues

- **No published Windows installer yet at this checkpoint.** `npm run dist` has not been run; `dist/Hearth-Setup-0.1.0.exe` does not exist yet. This is the active release step, not a defect.
- **Installer is unsigned.** `electron-builder.yml` configures no code-signing certificate, so Windows SmartScreen is expected to warn on first launch of an installer built on this machine. Tracked in `DEVNOTES.md`.
- **E2E suite depends on real window focus.** One earlier link-dialog run missed typed input when real keyboard activity from outside the test landed in the focused test window; it did not reproduce in the final full run or more than 20 subsequent isolated repetitions. Not a product defect in Hearth, but a test-environment constraint. Tracked in `DEVNOTES.md`.
- **No measured performance baselines.** Cold start, typing latency, and write times have not been benchmarked; there is no `PERFORMANCE.md`. Target figures in `PLAN.md` section 12 are goals, not measurements.
- **Tray-failure path is unhandled `[inferred]`.** `createTray()` does not catch `Tray` construction errors, and `Menu.setApplicationMenu(null)` leaves no fallback menu; if tray creation failed, startup would reject before the library opens. Not reproduced on Windows; tracked in `DEVNOTES.md`.
- **Renderer crash recovery is not implemented `[inferred]`.** No `render-process-gone` handler reloads a crashed note or library renderer; the window would need to be closed and reopened. Not reproduced; tracked in `DEVNOTES.md`.

## In progress

- **Packaging and v0.1.0 release.** Done means: `npm run dist` produces `dist/Hearth-Setup-0.1.0.exe`; the packaged app is launched once against an isolated `HEARTH_USER_DATA` folder and checked for process/window/title/icon/tray/single-instance lifecycle; `docs/RELEASES.md`, `README.md`, `docs/WORKLOG.md`, and this file record the honest results; selected `dev` commits are cherry-picked onto a release branch from `main`, `main` is fast-forwarded, `v0.1.0` is tagged and pushed, and `main` is set as the GitHub default branch.

## Next actions

1. Run `npm run dist`, then verify the packaged app with an isolated `HEARTH_USER_DATA` folder and record the evidence.
2. Update `docs/RELEASES.md`, `README.md`, `docs/WORKLOG.md`, and this file with the verified build results; commit on `dev` and push.
3. Promote the selected `dev` commits to `main` via `release/0.1.0` (cherry-pick `-x`, no merge commits), tag `v0.1.0`, push `main` and tags, set default branch to `main`.
4. Remove disposable logs and test artifacts (`tmp-e2e-*.log`, `tmp-electron-install.log`, `test-results/`, `%TEMP%\opencode\hearth-*`, `%TEMP%\hearth-electron`, `%TEMP%\hearth-debug`) and confirm no stray Electron/Playwright processes remain.
5. Run a final `sync-audit` over version, docs, and git state.

## Risks and constraints

- The repository `qusielh/hearth-notes` is public per the owner's request; the local data folder and any personal notes must never be committed.
- Windows only: the packaging target is NSIS x64 and the tray/jump-list/title-bar overlay behaviour is Windows-specific. The E2E suite runs on this Windows machine with real native windows.
- The E2E suite launches visible windows that take OS focus; do not type in other windows during a run.
- `HEARTH_USER_DATA` and `HEARTH_E2E=1` are test/development hooks compiled into the main process; they must not be set in normal use or in shortcuts.
- `main` is currently at `67c2c5a` and `origin/main` has no product code yet; all implementation is on `dev` until promotion. Never force-push `main` or rewrite published tags.

## Known inconsistencies

- None known in the code at `34df856`. `docs/PLAN.md` previously described the warm palette, an earlier IPC channel list, and pre-implementation copy; it was reconciled to the code in the pending documentation commit `docs: initialize project memory and reconcile the plan` on `dev`.

## Resume here

- **Read first:** `INDEX.md`, then this file, then `README.md` and `ARCHITECTURE.md` as needed.
- **Next command:** `npm run dist`
- **Blocked by:** nothing.
