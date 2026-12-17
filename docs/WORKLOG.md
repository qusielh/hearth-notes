# Worklog

Newest first. Append-only. Never rewrite history. One entry per meaningful change.

## 2026-12-17 - Record environment interference on the release-branch test rerun

- **Goal:** Keep the release record accurate after the confirmation `npm run test:e2e` run on `release/0.1.0` was disturbed by outside desktop activity.
- **Changes:** Documentation only. Recorded in `docs/RELEASES.md`, `docs/DEVNOTES.md`, `docs/STATE.md`, and this entry that the release-branch confirmation run passed 16 of 19 Playwright tests; the three failures (heading text landed in a new paragraph, always-on-top not observed after the pin rendered as pressed, and the drag-out test unable to move the OS cursor) coincided with a foreground game (`Hollow Knight Silksong`, started 22:17) holding the OS cursor clipped at the screen centre at (960,540) and competing for window focus. The release tree's application code is byte-identical to `34df856`, where all 19 passed, so the failures match the documented E2E focus/cursor constraint rather than a code regression. No code changed. The confirmation run's build phase passed typecheck, 28 Vitest tests, and the electron-vite build before the 3 Playwright failures.
- **Why:** A verification run must not be implied to have passed when it was disturbed; the release record states the result, the observed environment condition, and the attribution evidence. The earlier `docs(release): record v0.1.0 build and verification` entry is superseded on this point by this entry.
- **Files:** `docs/RELEASES.md`, `docs/WORKLOG.md`, `docs/DEVNOTES.md`, `docs/STATE.md`.
- **Commits:** this follow-up docs commit on `dev`, cherry-picked onto `release/0.1.0` before fast-forwarding `main` and tagging `v0.1.0`.
- **Verification:** In the release-branch confirmation run, `npm run test:e2e` passed the typecheck, 28 Vitest tests, electron-vite build, and 16 of 19 Playwright tests. `git diff 34df856 release/0.1.0 --stat` lists documentation files only (no application code). 2026-12-17 source run at `34df856`: 19/19 Playwright tests passed in 1.1 minutes.
- **Follow-ups:** Re-run the full `npm run test:e2e` on the release tree when the desktop is free of foreground games and outside input to reconfirm 19/19; tracked in `docs/DEVNOTES.md`.
- **Source:** direct [verified]

## 2026-12-17 - Build and verify the v0.1.0 Windows installer and release it

- **Goal:** Turn the verified source at `e9a0b15` into a native Windows installer with the Hearth identity, verify the packaged app against an isolated data folder, record the evidence, and promote the selected `dev` commits to `main` as `v0.1.0`.
- **Changes:** No application code changed. Built `dist/Hearth-Setup-0.1.0.exe` (NSIS x64, 128,367,676 bytes) and `dist/win-unpacked/Hearth.exe` (251,237,376 bytes) with electron-builder `26.18.0`; verified product metadata, embedded cool blue-grey icon, `app.asar` contents, and extraResources; launched the unpacked app against an isolated `HEARTH_USER_DATA` folder to check the seeded welcome note, `Hearth` window title and icon, hide-to-tray, `--new-note`, and `--note=<id>` single-instance handoff. Updated `README.md`, `AGENTS.md`, `docs/INDEX.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DEVNOTES.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/PLAN.md`, and `docs/RELEASES.md` with the packaged-build evidence, release entry, cleanup record, and follow-ups. Cherry-picked the 14 product commits plus `e9a0b15` and this release-documentation commit (`-x`) onto `release/0.1.0` cut from `main` (`67c2c5a`), fast-forwarded `main`, created annotated tag `v0.1.0`, pushed `main` and the tag, and set the GitHub default branch to `main`.
- **Why:** v0.1.0 is the first shippable release; the task required a verified Windows installer/exe identity on every native surface and a real production branch. `npm run dist` inside the normal build could not reach GitHub release downloads on this machine, so the build used the npm-installed Electron dist and the npmmirror binaries mirror via CLI/environment overrides without weakening or changing project configuration; `npm run dist` (now failing at the download step only after the build phase passes) remains the documented command on a normal network.
- **Files:** `README.md`, `AGENTS.md`, `docs/INDEX.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DEVNOTES.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/PLAN.md`, `docs/RELEASES.md`; generated (gitignored) `dist/Hearth-Setup-0.1.0.exe`, `dist/win-unpacked/`, `dist/latest.yml`, `dist/builder-debug.yml`, `dist/Hearth-Setup-0.1.0.exe.blockmap`.
- **Commits:** this release-documentation commit on `dev` (`docs(release): record v0.1.0 build and verification`), cherry-picked onto `release/0.1.0` and fast-forwarded into `main` with annotated tag `v0.1.0`. Preceding docs commit `e9a0b15` was confirmed on `dev` and is promoted as well.
- **Verification:** Installer build 2026-12-17 at `e9a0b15` with `npx electron-builder --win "-c.electronDist=<repo>\node_modules\electron\dist"` and `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/` exited 0 (signing skipped, no certificate). Setup SHA-256 `D736DE40074C6B1C9AE4DA398D1A3539CA6A10A262F1102FA9D4FAA91C230842`; unpacked exe SHA-256 `1217B8AFB2450F8845274C471237E3C6AA93BD2FA8518DE6461AF3358967B842`. Metadata: ProductName `Hearth`, ProductVersion `0.1.0` (installer)/`0.1.0.0` (exe), Company `Qusie`; extracted 32×32 icons have centre pixel R=169 G=188 B=208 (cool blue-grey). `app.asar` contains `out/main/index.js`, `out/preload/index.js`, and renderer assets; extraResources hold `icon.png`, `tray.png`, `tray@2x.png`. Packaged launch check with isolated `HEARTH_USER_DATA`: seeded pinned `Welcome to your nook` (`mist`), visible `Hearth` window with `WM_GETICON`, library close hid to tray while process stayed alive (`trayHintShown: true`), second instance `--new-note` exited 0 and opened floating `Untitled note — Hearth` (`rose`), third instance `--note=<id>` exited 0 and opened `Welcome to your nook — Hearth` alongside it, no stray processes after stop. Source tests at `34df856`: `npm run test:e2e` passed typecheck, 28 Vitest tests, build, and 19 Playwright tests in 1.1 minutes; the same build phase passed at `e9a0b15`. The release branch was checked with `npm run test:e2e` before fast-forwarding `main`; `git diff main dev` was empty after promotion.
- **Follow-ups:** Execute the installer on a test machine and visually confirm shortcuts, uninstaller, jump list, tray/taskbar icons; add code signing; add tray-failure guard and renderer crash recovery; measure performance baselines; decide whether to publish a GitHub Release asset (none was uploaded for v0.1.0). All tracked in `docs/DEVNOTES.md`.
- **Source:** direct [verified]

## 2026-12-17 - Initialize project memory and reconcile the plan

- **Goal:** Give Hearth the full `product`-profile project memory it lacked, and make every document agree with the code shipped through `34df856` before cutting v0.1.0.
- **Changes:** Added `README.md`, project `AGENTS.md`, and `docs/INDEX.md`, `STATE.md`, `WORKLOG.md`, `DECISIONS.md`, `DEVNOTES.md`, `ARCHITECTURE.md`, `RELEASES.md`, `SECURITY.md`. Reconciled `docs/PLAN.md` from the pre-implementation warm/honey contract to the actual cool "mist" palette, real copy, actual 22 IPC channels, actual shortcuts, package behaviour, and verified test results. No application code changed in this commit.
- **Why:** Files are the only memory that survives sessions. `PLAN.md` had drifted from the code in several places (honey tone, amber tokens, phantom channels such as `note:removed` and `library:command`, stale copy, nonexistent fallback menu), and release work must not proceed on false documentation. The `product` profile was chosen over `personal` because Hearth is versioned, packaged software with releases, security boundaries, and end-to-end tests.
- **Files:** `README.md`, `AGENTS.md`, `docs/INDEX.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DECISIONS.md`, `docs/DEVNOTES.md`, `docs/ARCHITECTURE.md`, `docs/RELEASES.md`, `docs/SECURITY.md`, `docs/PLAN.md`.
- **Commits:** `e9a0b15` `docs: initialize project memory and reconcile the plan` on `dev` (parent `34df856`).
- **Verification:** Code state under test at `34df856`: `npm run test:e2e` on 2026-12-17 passed the typecheck, 28 Vitest tests, electron-vite build, and 19 Playwright tests in 1.1 minutes. Documentation claims were checked against the source files named in each entry; a final sync audit is performed before release.
- **Follow-ups:** Build and verify the Windows installer; update `RELEASES.md`/`STATE.md`/`README.md`/`WORKLOG.md` with the packaged evidence; promote to `main` and tag `v0.1.0`; clean disposable scratch files; address the follow-up items listed in `DEVNOTES.md`.
- **Source:** direct [verified]

## Backfilled history

Oldest to newest. Every entry is tagged `[backfilled]` and names its source.

### 2026-12-17 - Scaffold Electron app and generate Windows icon set [backfilled]

- **Goal:** Start Hearth as a native Windows Electron desktop app with a real executable icon, tray asset, and product identity rather than a web page.
- **Changes:** Commit `67c2c5a` scaffolded the project: package manifests, TypeScript/Vite/electron-vite config, `src/main`, `src/preload`, `src/renderer` entry points, base styles, and `.gitignore`. Commit `4370786` added `scripts/make-icons.mjs` (sharp + png-to-ico) and generated `build/icon.ico`, `build/icon.png`, `resources/icon.png`, `resources/tray.png`, `resources/tray@2x.png` from the Hearth SVG artwork.
- **Why:** The owner asked for a real desktop app where every Windows surface (exe, taskbar, Alt-Tab, tray, Start menu, jump list) carries Hearth identity. Electron + React + TypeScript was chosen over native WinUI and Tauri to share one TypeScript domain layer, reuse web rich-text tooling (Tiptap), and ship quickly; Tauri and native WinUI were rejected for smaller rich-text ecosystem or higher UI cost. Recorded as ADR-0001.
- **Files:** `package.json`, `package-lock.json`, `electron.vite.config.ts`, `electron-builder.yml`, `tsconfig.json`, `vitest.config.mts`, `scripts/make-icons.mjs`, `build/*`, `resources/*`, initial `src/**`.
- **Commits:** `67c2c5a`, `4370786`.
- **Verification:** `npm run icons` generated the icon files; build verification at this stage was limited to the scaffold tooling. Later commits proved the Electron stack with `npm run build` and Playwright.
- **Follow-ups:** Every feature commit after this one.
- **Source:** [backfilled] from `git log --reverse` (`67c2c5a`, `4370786`) and earlier session records [verified for file contents; rationale inferred from commit messages and later ADRs].

### 2026-12-17 - Add local notes repository, attachment store, and shared validation [backfilled]

- **Goal:** Persist notes and images safely on one PC without a server or database, with recoverable writes and strict validation boundaries.
- **Changes:** Added `src/main/store.ts` (`NotesStore`, version 1 JSON, atomic temp-file write with backup copy and 50 ms retry, backup restore, corrupt-file preservation, welcome-note seeding, clamping, pinned-first sorting, bounds/title/plain-text helpers), `src/main/attachments.ts` (`AttachmentStore` with UUID-validated paths, `hearth-asset://local/...` URL parsing/building, note folder removal, startup garbage collection), `src/shared/` domain modules (`types.ts`, `tones.ts`, `channels.ts`, `note-utils.ts`, `attachments.ts`, `url.ts`), and unit tests `tests/shared.test.ts`, `tests/store.test.ts`, `tests/attachments.test.ts`.
- **Why:** Local-first privacy and portability require a readable folder that can be copied as a backup. Selective plain JSON stores were chosen over SQLite or IndexedDB because the notebook is small, human-inspectable, and easy to back up; SQLite would add native module packaging and opaque recovery, while renderer-side storage would weaken the single-writer security boundary. ADR-0002 and ADR-0006 record the rationale.
- **Files:** `src/main/store.ts`, `src/main/attachments.ts`, `src/shared/*`, `tests/shared.test.ts`, `tests/store.test.ts`, `tests/attachments.test.ts`.
- **Commits:** `b65d0da`.
- **Verification:** 28 Vitest unit tests across the three files pass, covering URL normalisation and dangerous-scheme rejection, attachment URL validation and extraction, clamping/sorting/bounds fitting, launch argument parsing, store CRUD, `updatedAt` rules, tone cycling, persistence, backup restore, corrupt-file handling, no re-seeding after deletion, write serialisation, attachment save/traversal rejection/removal/GC.
- **Follow-ups:** Main-process wiring of these modules in the next commit.
- **Source:** [backfilled] from commit `b65d0da`, test files, and earlier session records [verified].

### 2026-12-17 - Wire secure main-process windows, tray, floating notes, and IPC [backfilled]

- **Goal:** Turn the storage and domain modules into a real multi-window Windows app whose library can hide to the tray while notes float independently.
- **Changes:** Added `src/main/index.ts` and `src/preload/index.ts` + `hearth.d.ts`: single-instance lock, `app.setName('Hearth')`, `AppUserModelId com.qusie.hearth`, Windows title-bar overlay colours, library window creation/placement and hide-on-close, per-note floating windows with persisted bounds and always-on-top, tray with menu and floating-notes submenu, one-time tray hint notification, packaged jump list, `hearth-asset` protocol registration, role-scoped IPC handlers, navigation guards, validated external opening, flush handshake, and quit flow. Commit `0621bd9` added the `library:open`, `notes:return-to-library`, and `library:set-selected` API paths so a floating note can open/return to the library and the library remembers its selection.
- **Why:** The library and floating notes are separate native windows but one logical notebook; main must be the only writer and the only holder of paths, shell access, and window authority. A frozen preload API and sandboxed renderers were chosen over enabling Node integration for speed/security. ADR-0004 and ADR-0005 record the rationale.
- **Files:** `src/main/index.ts`, `src/preload/index.ts`, `src/preload/hearth.d.ts`, `src/shared/channels.ts`, `src/shared/types.ts`.
- **Commits:** `7910628`, `0621bd9`.
- **Verification:** Covered later by the Playwright suite (`tests/e2e/windows.spec.ts`: float, edit, hide-to-tray, reopen, shelf float/focus/return, drag-out, `Ctrl+W`, `--note`, `--new-note`, unknown id, second-instance handoff, delete floating note, failed-save guard).
- **Follow-ups:** Renderer windows and editor in the next two commits.
- **Source:** [backfilled] from commits `7910628`, `0621bd9`, source review, and earlier session records [verified].

### 2026-12-17 - Build the library window, shelf, and rich-text workspace [backfilled]

- **Goal:** Deliver the primary writing surface: a calm library with a searchable shelf, empty/placeholder states, and a full rich-text editor.
- **Changes:** Added React renderer (`src/renderer/src/App.tsx`, `components/LibraryWindow.tsx`, `NoteCard.tsx`, `NoteWorkspace.tsx`, `AboutDialog.tsx`, `HearthMark.tsx`), shared editor/hooks (`src/renderer/src/hooks/useNoteDraft.ts`, `useNoteEditor.ts`, `useNoteSurface.ts`, `useImageInsertion.ts`, `useWindowDropGuard.ts`, `useNow.ts`), Tiptap extensions (`editor/extensions.ts`: outline mark, attachment-only image, trailing paragraph), toolbar and popovers (`editor/Toolbar.tsx`, `LinkDialog.tsx`, `AppearancePopover.tsx`), UI primitives (`ui/Modal.tsx`, `ConfirmDialog.tsx`, `Toast.tsx`, `Menu.tsx`, `Popover.tsx`, `SaveStatus.tsx`), image processing (`lib/image.ts`), and the CSS design system (`styles/tokens.css`, `base.css`, `library.css`, `editor.css`, `note-window.css`).
- **Why:** The writing and the shelf are the product; the editor needed per-phrase colour, highlight, and outline marks that survive save/reload, plus safe links and bounded images. Tiptap was chosen for schema-based rich text and custom marks; a plain `contenteditable` or Markdown-only editor would not preserve the requested visual marks reliably. Image re-encoding in the renderer and a strict 15 MB guard in main keep attachments bounded without native image dependencies at runtime.
- **Files:** `src/renderer/**`, `src/shared/url.ts` integration, `electron.vite.config.ts` (production CSP plugin).
- **Commits:** `6b767fe`.
- **Verification:** Covered by `tests/e2e/library.spec.ts` (fresh start/welcome note, About, formatting persistence, link validation/edit/remove, pin/filter/search/shortcuts, tone/outline persistence, image conversion/rejection/reload, delete + attachment cleanup + no re-seed, corrupt JSON recovery).
- **Follow-ups:** Floating note windows and later focus/reload fixes.
- **Source:** [backfilled] from commit `6b767fe`, source review, and earlier session records [verified].

### 2026-12-17 - Add floating note windows with tone-aware chrome [backfilled]

- **Goal:** Let any note live in its own desktop window, with native identity and the same editing power as the library workspace.
- **Changes:** Added `src/renderer/src/components/NoteWindow.tsx` and floating-window layout/theme rules in `note-window.css`/`editor.css`: 48 px drag title bar with Hearth mark and `Floating note` label, always-on-top pin, `Note actions` menu, tone-aware native title-bar overlay and backdrop, compact title/meta block (`<Tone> · <Outline>`), shared toolbar/editor well, footer with save status, word count and `Open library`, `Ctrl+W` / `Ctrl+N`, boot/error screen, dead-note cleanup, and title sync (`document.title` = `<title> — Hearth`).
- **Why:** Floating notes are the app's signature feature: they need their own taskbar/Alt-Tab identity and must not be merely a hidden panel in the library. Reusing the exact editor stack and hooks keeps formatting, saving, and validation consistent across both surfaces.
- **Files:** `src/renderer/src/components/NoteWindow.tsx`, `src/renderer/src/styles/note-window.css`, `src/renderer/src/styles/editor.css`, `src/shared/tones.ts`, `src/main/index.ts` overlay updates.
- **Commits:** `1cb1c13`.
- **Verification:** `tests/e2e/windows.spec.ts` covering floating lifecycle, chrome labels, native window titles, focus/minimise, menu return, delete, and failed-save guards.
- **Follow-ups:** Safety fixes in `b461400`, `9fc1750`, focus fixes in `3ad325a`, `0a4965b`, `933591d`.
- **Source:** [backfilled] from commit `1cb1c13`, source review, and earlier session records [verified].

### 2026-12-17 - Guard note close and quit paths on failed saves, and register the protocol after app ready [backfilled]

- **Goal:** Make sure a failed disk write or an early protocol registration can never cost edits or break images on startup.
- **Changes:** Commit `b461400` added the flush-before-close/quit protections and failed-save dialogs (`Hearth could not finish saving` / `Keep Hearth open` / `Quit anyway`), `allowClose` one-shot bypasses, `quitPrepared`/`isQuitting` handling, `returnNoteToLibrary` refusing to close a window whose last save failed, and a force-close path for deleted notes after their IPC result so a stale `beforeunload` guard cannot strand a note window. Commit `9fc1750` moved `protocol.handle(hearth-asset, ...)` into `start()` after `app.whenReady()`, because Electron 45 rejects protocol registration against the default session before the app is ready.
- **Why:** A "Saved" claim or a closing window must never silently lose the user's last edits. Moving the protocol registration fixed packaged/launch startup failures observed with Electron 45 while keeping attachment serving available before any renderer loads.
- **Files:** `src/main/index.ts`, `src/renderer/src/components/NoteWindow.tsx`, `src/preload/index.ts`, `src/renderer/src/hooks/useNoteSurface.ts`.
- **Commits:** `b461400`, `9fc1750`.
- **Verification:** The failed-save E2E scenario in `tests/e2e/windows.spec.ts` ("a failed save keeps a floating note open until the notebook is writable again"); all 19 E2E tests pass at `34df856`.
- **Follow-ups:** None for these fixes; see `DEVNOTES.md` for the unhandled renderer-crash and tray-failure paths.
- **Source:** [backfilled] from commits `b461400`, `9fc1750`, and earlier session records [verified].

### 2026-12-17 - Fix dialog focus, toolbar focus/colour reset, and library reload after a note floats [backfilled]

- **Goal:** Stop keyboard input from being lost or landing in the wrong place after clicking modal/popover/toolbar controls, and ensure the library shows the fresh note after it returns from floating.
- **Changes:** Commit `3ad325a` added `initialFocusRef` to `Modal` so `ConfirmDialog` focuses Cancel and `AboutDialog` focuses Close. Commit `0a4965b` made the text-colour reset use `unsetMark('textStyle')` instead of `unsetColor()` (which left an empty textStyle mark), added synchronous `refocusEditor(editor)` after block/colour/highlight toolbar actions because Tiptap `focus()` waits for the next animation frame, and refocused chosen controls. Commit `933591d` dropped the library's loaded note (`setLoadedNote(null)`) whenever the selection is empty or floating, so returning a floating note re-reads its saved content instead of showing the stale pre-float document.
- **Why:** Real Tiptap/Chromium focus timing caused next keystrokes to miss the editor after popover actions, and the library's cached `loadedNote` survived a note's floating round trip. Each fix addresses the root cause rather than adding a delay.
- **Files:** `src/renderer/src/ui/Modal.tsx`, `ConfirmDialog.tsx`, `AboutDialog.tsx`, `Toolbar.tsx`, `LibraryWindow.tsx`.
- **Commits:** `3ad325a`, `0a4965b`, `933591d`.
- **Verification:** Covered by the E2E scenarios for About focus, formatting/toolbar interactions, and returning a floating note; 19/19 E2E tests pass at `34df856`.
- **Follow-ups:** None.
- **Source:** [backfilled] from commits `3ad325a`, `0a4965b`, `933591d`, file comments, and earlier session records [verified].

### 2026-12-17 - Replace the honey palette with muted blue-grey mist [backfilled]

- **Goal:** Answer the owner's request for "slightly blue-ish" colour while avoiding bright colours, without leaving warm amber remnants.
- **Changes:** Renamed the default tone from `honey` to `mist` across `types.ts`, `tones.ts`, CSS, fallbacks, welcome note, and swatches; added `migrateLegacyColor()` in `store.ts` so saved `honey` notes load as `mist`; rebuilt tokens around cool slate backgrounds (`#0f1318` → `#26313d`), muted blue-grey accent (`#7f97b0`, strong `#a3b9cf`), mist card/well/window/overlay colours; replaced hardcoded warm literals in `base.css`, `editor.css`, `library.css`; recoloured `HearthMark.tsx`, `resources/icon.svg`, `resources/tray-icon.svg`; regenerated `build/icon.ico`, `build/icon.png`, `resources/icon.png`, `resources/tray.png`, `resources/tray@2x.png`; updated text colours to seven cool/soft swatches plus reset; updated unit and E2E expectations. Committed as 19 files in `5c825a2`.
- **Why:** Keeping the `Honey` label for a blue-grey tone, changing only the accent, or using a saturated blue were rejected: each would leave a contradictory or bright identity. The cool-slate family keeps contrast calm and cohesive across cards, windows, icons, and tray art. Recorded as ADR-0003.
- **Files:** `src/shared/tones.ts`, `src/shared/types.ts`, `src/main/index.ts`, `src/main/store.ts`, `src/renderer/src/styles/tokens.css`, `base.css`, `editor.css`, `library.css`, `src/renderer/src/editor/Toolbar.tsx`, `src/renderer/src/components/HearthMark.tsx`, `resources/*`, `build/*`, `tests/shared.test.ts`, `tests/store.test.ts`.
- **Commits:** `5c825a2`.
- **Verification:** `npm run build` (typecheck, 28 Vitest tests, electron-vite build); `npx playwright test tests/e2e/windows.spec.ts` (10 passed); `npx playwright test tests/e2e/library.spec.ts --repeat-each=2` (18 passed); full `npm run test:e2e` 19/19 passed at `34df856`.
- **Follow-ups:** Visual acceptance by the owner (no self-review screenshots).
- **Source:** [backfilled] from commit `5c825a2`, diff summary, and earlier session records [verified].

### 2026-12-17 - Add the Playwright Electron E2E harness and correct the routing comment [backfilled]

- **Goal:** Turn cross-window, persistence, tray, launch-argument, and failed-save behaviours into repeatable automated evidence, and remove a stale code comment.
- **Changes:** Added `playwright.config.ts` (serial worker, list reporter, 90 s test timeout, 10 s expect timeout, no retries, traces/video/screenshots off) and `tests/e2e/hearth.ts` (launches built app from `PROJECT_ROOT` with throwaway `HEARTH_USER_DATA` and `HEARTH_E2E=1`, helpers for JSON state, window info, note creation, text selection, synthetic drag, real OS cursor via `SetCursorPos`). Added `tests/e2e/library.spec.ts` (9 tests) and `tests/e2e/windows.spec.ts` (10 tests). Changed `test:e2e` to `npm run build && playwright test` so it never tests stale `out/` files. Commit `34df856` corrected the `App.tsx` comment: main always loads the library with `?window=library`, and `App` treats any non-note URL as the library.
- **Why:** Unit tests cannot prove drag-out floating, tray hiding, close-time flushing, native bounds, or disk-failure guards. Driving the built app with real Electron windows and asserting DOM, JSON, and main-process state (rather than screenshots) matches the project rule against self-review screenshots and keeps failures diagnosable. ADR-0007 records the harness choice.
- **Files:** `package.json`, `playwright.config.ts`, `tests/e2e/hearth.ts`, `tests/e2e/library.spec.ts`, `tests/e2e/windows.spec.ts`, `src/renderer/src/App.tsx`.
- **Commits:** `bfcdb4b`, `34df856`.
- **Verification:** `npm run test:e2e` on 2026-12-17 at `34df856`: build passed, 28 unit tests passed, 19 Playwright tests passed in 1.1 minutes (log `tmp-e2e-final.log`, disposable). One earlier link-test failure caused by outside keyboard input did not reproduce in 20+ repeated runs; documented in `DEVNOTES.md`.
- **Follow-ups:** Keep the suite serial with visible windows; clean `test-results/`; build and verify the packaged installer.
- **Source:** [backfilled] from commits `bfcdb4b`, `34df856`, test files, and earlier session records [verified].
