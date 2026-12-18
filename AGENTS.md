# Project Rules

Project-local instructions for Hearth. Read the global working agreement first, then this file and `docs/INDEX.md`.

- **Profile:** `product`
- **Status:** `working` (verified 2026-12-18 @ `369956c` for source, tests, and measured performance; the packaged v0.1.0 evidence from 2026-12-17 remains the release record)
- **Last verified:** 2026-12-18 @ `369956c`
- **Audience:** maintainers and AI agents working on Hearth
- **Related:** `docs/INDEX.md`, `docs/STATE.md`, `docs/ARCHITECTURE.md`, `docs/PERFORMANCE.md`

## Purpose

Hearth is a native Windows desktop notes app: a local-first, dark, muted blue-grey notebook with rich text, images, links, eight note tones, four outlines, floating note windows, and a tray-resident library. It must stay a real Electron desktop application, never a website, browser tab, or remote page, and it must keep notes and images entirely on the local PC.

What it must not become:

- A synced or cloud-backed service, or one that phones home with telemetry or analytics.
- A shell that loads remote web content or exposes Node/IPC beyond the frozen `window.hearth` preload bridge.
- A light or bright theme, or a return to the caramel/amber palette. The tone family is deliberately muted blue-grey with dark surfaces.

## Stack

- **Language:** TypeScript `^5.9.3` (strict), React TSX.
- **Runtime:** Electron `45.8.1` on Windows x64; Node.js `v24.16.0`/npm `11.13.0` were used for development.
- **Framework / UI:** React `19.3.1`, Tiptap `2.27.3` (StarterKit, TextStyle/Color, Highlight, Link, Image, TaskList/TaskItem, Placeholder, custom marks/extensions), lucide-react icons, bundled Nunito Variable and Fraunces Variable via `@fontsource-variable/*`.
- **Build:** electron-vite `6.0.0`, Vite `8.4.4`, `@vitejs/plugin-react` `6.3.1`, electron-builder `26.18.0` (NSIS x64), sharp `0.35.6` + png-to-ico `3.0.2` for icons.
- **Testing:** Vitest `5.1.2` (unit tests) and `@playwright/test` `^1.50.0` (Electron end-to-end tests; invisible windows and a virtual main-process cursor when `HEARTH_E2E=1` and `HEARTH_TEST_INVISIBLE=1` are both set).
- **Storage:** `%APPDATA%\Hearth\notes.json` (version 1 JSON), `notes.backup.json`, preserved `notes.corrupt-<stamp>.json`, and `attachments\<noteId>\<uuid>.<ext>` image files. No database and no network service.

## Commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Run in development | `npm run dev` |
| Typecheck | `npm run typecheck` |
| Unit tests | `npm test` |
| Production build (typecheck + unit tests + build) | `npm run build` |
| Run built app locally | `npm start` |
| End-to-end tests (build + Playwright) | `npm run test:e2e` |
| Run one E2E spec | `npm run build` then `npx playwright test tests/e2e/windows.spec.ts` |
| Regenerate icons | `npm run icons` |
| Build Windows installer | `npm run dist` |
| Unpacked Windows build | `npm run dist:dir` |
| Lint / format | No lint or formatter script is configured; follow surrounding TypeScript style and run `npm run typecheck`. |

## Conventions

- **Code:** Strict TypeScript, function components and hooks. Shared domain logic lives in `src/shared/` and must stay free of Electron imports so it can be unit-tested. `src/main/store.ts` is a pure Node repository; `src/main/attachments.ts` owns attachment files; `src/main/index.ts` owns Electron windows, tray, protocol, and IPC.
- **IPC:** Channel names live only in `src/shared/channels.ts` (`IPC`). There are 28 channels: 20 invoke handlers, 1 renderer-to-main send (`window:flush-done`), and 7 main-to-renderer events. Invoke handlers validate the sender's role with `requireRole` (18 of 20; exceptions below) and scope access to the window's role (library vs. a specific floating note). The two invoke exceptions are `app:info` (returns only the app name, version, and `userData` path) and `app:open-data-folder` (opens the `userData` folder in Explorer). `window:flush-done` is a send listener that resolves only the pending flush entry keyed by the sender's `webContents.id`. Prewarm is library-only (`notes:prewarm-window`, `notes:cancel-prewarm`); `notes:window-ready` is note-role only; `notes:window-start`, `notes:returned`, and `notes:closing` are sent only to the involved note renderer or library. The frozen preload exposes 27 named methods: 20 invoke methods and 7 subscription methods. Add shared types to `src/shared/types.ts`, preload methods to `src/preload/index.ts`, and declarations to `src/preload/hearth.d.ts`; never expose raw `ipcRenderer`.
- **Saving:** Renderer drafts go through `useNoteDraft` (`src/renderer/src/hooks/useNoteDraft.ts`) and `useNoteSurface`. Do not bypass the `window:flush-request` / `window:flush-done` handshake for close or quit. Flush failures must keep the note window open and explain what to do. `useNoteSurface` defers serialization, clamping, and word/image counts by 140 ms and flushes them synchronously through `useNoteDraft`'s `beforeFlush`, `hasDeferredChanges`, and `onDiscard` on every save, blur, close, quit, unmount, or discard path; preserve that contract.
- **Floating notes:** Hovering, focusing, or starting a drag on a Float control prewarms at most one hidden shell through the library-only channels (15 s TTL). Promotion reuses the shell, sends the fresh note with `notes:window-start`, and reveals it after `notes:window-ready` with a 1500 ms safety reveal. Cancel the prewarm on an inside drop, drag end, save/float failure, delete, library hide, quit, expiry, or replacement. Merge-back flushes, fades the window with `notes:closing` (130 ms, `NOTE_EXIT_MS = 140`), flushes again, hands the fresh note to the library with `notes:returned`, then closes via `closeNoteWindowAndWait` (`closed` vs `will-prevent-unload`, `NOTE_CLOSE_SETTLE_MS = 1500`). On a refused close, rebroadcast `floating:changed` so the library drops its cached copy and throw the retry message.
- **Appearance:** Palette tokens live in `src/renderer/src/styles/tokens.css`; tone and outline metadata (`label`, `overlay`, `window`, `description`) lives in `src/shared/tones.ts` with neutral copy (plain colour names; `1 px solid border`, `1 px dashed border`, `3 px double border`, `No border`). Changing a tone requires updating both the CSS, the shared metadata, the welcome-note HTML sample and toolbar swatches where applicable, tests, and regenerating icons if the brand artwork changes. Keep borders and outline strokes at integer 1 px values, keep window entrance/exit opacity-only with `prefers-reduced-motion`, and do not reintroduce taglines, subtitles, or the removed CSS font-smoothing/`text-rendering` hints.
- **Images:** Inputs are decoded/re-encoded in the renderer (`src/renderer/src/lib/image.ts`); the final 15 MB guard and UUID paths live in main (`src/main/attachments.ts`). Never store a user-supplied path in note HTML.
- **Comments:** Explain why, invariants, and failure modes. Update a comment in the same commit as the behaviour it describes. No dead code or commented-out blocks.
- **Commits:** One logical change per commit on `dev`; subject `type(scope): summary`; body sections `Why:`, `What changed:`, `Alternatives considered:`, and `Verification:`. Do not commit `out/`, `dist/`, logs, temp files, or `test-results/`.
- **Docs:** Documentation changes in the same commit as code. Use absolute dates and the status vocabulary `working | experimental | broken | deprecated | planned`; never use "should work", "probably", or "seems" as a status. `docs/WORKLOG.md` and `docs/DECISIONS.md` are append-only. Record measured performance only in `docs/PERFORMANCE.md` with its machine, build, dataset, command, baseline, change, result, verdict, tradeoff, and regression check.

## Boundaries

- **Never** commit secrets, tokens, certificates, `.env` files, or personal notebook data. The repository is public.
- **Never** add network calls for note content, telemetry, analytics, auto-update, or cloud sync without an explicit owner request and a new ADR. External links open only in the default browser after `normalizeLinkUrl` accepts an `http`, `https`, or `mailto` URL.
- **Never** weaken `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, the production CSP in `electron.vite.config.ts`, navigation guards, or attachment URL/path validation.
- **Never** let the library edit a note while that note has a floating window; `requireEditableNote` enforces one writer.
- **Never** rewrite published git history or force-push `main`; `main` is production, `dev` is development, and releases are cherry-picked onto a release branch cut from `main` and fast-forwarded. Published tags and releases are immutable.
- **Never** set `HEARTH_E2E=1`, `HEARTH_TEST_INVISIBLE=1`, or `HEARTH_USER_DATA` in shortcuts, installers, or normal use. `HEARTH_TEST_INVISIBLE=1` is honored only together with `HEARTH_E2E=1`; it makes E2E windows transparent, click-through, non-focusable, and absent from the taskbar. These are test-only switches.
- **Do not** commit generated build output (`out/`, `dist/`), `test-results/`, or temp logs. They are gitignored and disposable.
- **Do not** treat the E2E suite as visual or real-pointer acceptance: it runs with invisible windows and a virtual main-process cursor (`__hearthE2ECursor`), so it does not cover real OS pointer motion, window focus, or appearance. Keep visual acceptance with the owner (no self-review screenshots); run manually without `HEARTH_TEST_INVISIBLE` only when a real-pointer check is needed. See `docs/DEVNOTES.md`.
- **Ask first** before deleting or moving a user's data folder, running `git push --force`, changing repository visibility, or publishing release assets.

## Documentation map

- `docs/INDEX.md` - start here; map and reading order.
- `docs/STATE.md` - current truth and next actions.
- `docs/WORKLOG.md` - chronological history, newest first.
- `docs/DECISIONS.md` - append-only ADRs with alternatives and consequences.
- `docs/DEVNOTES.md` - experiments, cleanup inventory, follow-ups, and test-only hooks.
- `docs/ARCHITECTURE.md` - components, data flow, invariants, failure modes, testing.
- `docs/PERFORMANCE.md` - measured performance method, results, tradeoffs, and gaps.
- `docs/RELEASES.md` - releases, tags, commits, verification.
- `docs/SECURITY.md` - threat model and security controls.
- `docs/PLAN.md` - original product/build plan, reconciled to the code.
- `README.md` - user-facing usage, install, troubleshooting.

## Current focus

`v0.1.0` remains the release on `main` at `1d4e80c` (tag `v0.1.0`, 2026-12-17). `dev` carries the unreleased 2026-12-18 work at `369956c`: `574af75` deferred editor serialization and trimmed transaction re-renders, `369956c` prewarmed floating windows, smooth fade merge-back, neutral copy, integer edges, and the invisible E2E mode, plus the documentation commit for this record. At `369956c` the source is verified by typecheck, 28 unit tests, the production build, and 19 Playwright tests in invisible mode; measured typing, floating, and merge-back results are in `docs/PERFORMANCE.md`. The next actions are the follow-ups in `docs/DEVNOTES.md` (tray-failure guard, renderer crash recovery, code signing, installer execution and shortcut/jump-list/tray visual checks, unmeasured performance paths, and an optional committed benchmark) and deciding whether to promote the 2026-12-18 work as a new version and publish installer assets. See `docs/STATE.md` for live status.

## Verification

A change is done when:

1. `npm run typecheck` passes.
2. `npm test` passes (currently 28 tests across 3 files).
3. `npm run build` passes.
4. `npm run test:e2e` passes (currently 19 tests: 9 library, 10 windows) when the change touches renderer, preload, main, IPC, persistence, or packaging behaviour. The suite launches with `HEARTH_E2E=1` and `HEARTH_TEST_INVISIBLE=1`; never rely on it for visual or real-pointer acceptance.
5. For packaging changes, `npm run dist` produces `dist/Hearth-Setup-0.1.0.exe` and the packaged app is launched once against an isolated `HEARTH_USER_DATA` folder to confirm window, title, icon, tray, and single-instance behaviour.
6. For performance-affecting changes, measure a baseline and the change in invisible mode so runs never cover the desktop or move the real pointer, then record a dated entry in `docs/PERFORMANCE.md` (machine, build, dataset, command, baseline, change, result, verdict, tradeoff, regression check).
7. `README.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DECISIONS.md` (if a route changed), `docs/RELEASES.md` (if releasing), `docs/PERFORMANCE.md` (if measurements changed), `docs/DEVNOTES.md` (if experiments or cleanup changed), and `docs/ARCHITECTURE.md` match the code in the same commit.
