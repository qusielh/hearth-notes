# Project Rules

Project-local instructions for Hearth. Read the global working agreement first, then this file and `docs/INDEX.md`.

- **Profile:** `product`
- **Status:** `working` (verified 2026-12-17 @ `e9a0b15`, packaged build from the same tree)
- **Last verified:** 2026-12-17 @ `e9a0b15`
- **Audience:** maintainers and AI agents working on Hearth
- **Related:** `docs/INDEX.md`, `docs/STATE.md`, `docs/ARCHITECTURE.md`

## Purpose

Hearth is a native Windows desktop notes app: a local-first, dark, muted blue-grey notebook with rich text, images, links, eight note tones, four outlines, floating note windows, and a tray-resident library. It must stay a real Electron desktop application, never a website, browser tab, or remote page, and it must keep notes and images entirely on the local PC.

What it must not become:

- A synced or cloud-backed service, or one that phones home with telemetry or analytics.
- A shell that loads remote web content or exposes Node/IPC beyond the frozen `window.hearth` preload bridge.
- A light or bright theme, or a return to the caramel/amber palette. The tone family is deliberately muted blue-grey with dark, quiet surfaces.

## Stack

- **Language:** TypeScript `^5.9.3` (strict), React TSX.
- **Runtime:** Electron `45.8.1` on Windows x64; Node.js `v24.16.0`/npm `11.13.0` were used for development.
- **Framework / UI:** React `19.3.1`, Tiptap `2.27.3` (StarterKit, TextStyle/Color, Highlight, Link, Image, TaskList/TaskItem, Placeholder, custom marks/extensions), lucide-react icons, bundled Nunito Variable and Fraunces Variable via `@fontsource-variable/*`.
- **Build:** electron-vite `6.0.0`, Vite `8.4.4`, `@vitejs/plugin-react` `6.3.1`, electron-builder `26.18.0` (NSIS x64), sharp `0.35.6` + png-to-ico `3.0.2` for icons.
- **Testing:** Vitest `5.1.2` (unit tests) and `@playwright/test` `^1.50.0` (Electron end-to-end tests).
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
- **IPC:** Channel names live only in `src/shared/channels.ts` (`IPC`). Invoke handlers validate the sender's role with `requireRole` and scope access to the window's role (library vs. a specific floating note). The two invoke exceptions are `app:info` (returns only the app name, version, and `userData` path) and `app:open-data-folder` (opens the `userData` folder in Explorer); `window:flush-done` is a send listener that resolves only the pending flush entry keyed by the sender's `webContents.id`. Add shared types to `src/shared/types.ts`, preload methods to `src/preload/index.ts`, and declarations to `src/preload/hearth.d.ts`; never expose raw `ipcRenderer`.
- **Saving:** Renderer drafts go through `useNoteDraft` (`src/renderer/src/hooks/useNoteDraft.ts`) and `useNoteSurface`. Do not bypass the `window:flush-request` / `window:flush-done` handshake for close or quit. Flush failures must keep the note window open and explain what to do.
- **Appearance:** Palette tokens live in `src/renderer/src/styles/tokens.css`; tone metadata (`label`, `overlay`, `window`, `description`) lives in `src/shared/tones.ts`. Changing a tone requires updating both the CSS, the shared metadata, the welcome-note HTML sample and toolbar swatches where applicable, tests, and regenerating icons if the brand artwork changes.
- **Images:** Inputs are decoded/re-encoded in the renderer (`src/renderer/src/lib/image.ts`); the final 15 MB guard and UUID paths live in main (`src/main/attachments.ts`). Never store a user-supplied path in note HTML.
- **Comments:** Explain why, invariants, and failure modes. Update a comment in the same commit as the behaviour it describes. No dead code or commented-out blocks.
- **Commits:** One logical change per commit on `dev`; subject `type(scope): summary`; body sections `Why:`, `What changed:`, `Alternatives considered:`, and `Verification:`. Do not commit `out/`, `dist/`, logs, temp files, or `test-results/`.
- **Docs:** Documentation changes in the same commit as code. Use absolute dates and the status vocabulary `working | experimental | broken | deprecated | planned`; never use "should work", "probably", or "seems" as a status. `docs/WORKLOG.md` and `docs/DECISIONS.md` are append-only.

## Boundaries

- **Never** commit secrets, tokens, certificates, `.env` files, or personal notebook data. The repository is public.
- **Never** add network calls for note content, telemetry, analytics, auto-update, or cloud sync without an explicit owner request and a new ADR. External links open only in the default browser after `normalizeLinkUrl` accepts an `http`, `https`, or `mailto` URL.
- **Never** weaken `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, the production CSP in `electron.vite.config.ts`, navigation guards, or attachment URL/path validation.
- **Never** let the library edit a note while that note has a floating window; `requireEditableNote` enforces one writer.
- **Never** rewrite published git history or force-push `main`; `main` is production, `dev` is development, and releases are cherry-picked onto a release branch cut from `main` and fast-forwarded. Published tags and releases are immutable.
- **Do not** commit generated build output (`out/`, `dist/`), `test-results/`, or temp logs. They are gitignored and disposable.
- **Do not** run E2E tests while relying on the keyboard for other work: the suite launches visible real windows that take OS focus, and outside typing has interfered with one test run (see `docs/DEVNOTES.md`).
- **Ask first** before deleting or moving a user's data folder, running `git push --force`, changing repository visibility, or publishing release assets.

## Documentation map

- `docs/INDEX.md` - start here; map and reading order.
- `docs/STATE.md` - current truth and next actions.
- `docs/WORKLOG.md` - chronological history, newest first.
- `docs/DECISIONS.md` - append-only ADRs with alternatives and consequences.
- `docs/DEVNOTES.md` - experiments, cleanup inventory, follow-ups, and test-only hooks.
- `docs/ARCHITECTURE.md` - components, data flow, invariants, failure modes, testing.
- `docs/RELEASES.md` - releases, tags, commits, verification.
- `docs/SECURITY.md` - threat model and security controls.
- `docs/PLAN.md` - original product/build plan, reconciled to the code.
- `README.md` - user-facing usage, install, troubleshooting.

## Current focus

`v0.1.0` is built, verified, documented, promoted to `main`, and tagged (2026-12-17). The source at `e9a0b15` is verified by typecheck, 28 unit tests, the production build, and 19 Playwright end-to-end tests; the packaged installer and unpacked app from the same tree were inspected and the unpacked app was launch-checked (see `docs/RELEASES.md`). The next actions are the follow-ups in `docs/DEVNOTES.md` (code signing, installer execution and shortcut/jump-list/tray visual checks, tray-failure guard, renderer crash recovery, measured performance baselines) and an optional release workflow if downloadable GitHub Release assets are wanted. See `docs/STATE.md` for live status.

## Verification

A change is done when:

1. `npm run typecheck` passes.
2. `npm test` passes (currently 28 tests across 3 files).
3. `npm run build` passes.
4. `npm run test:e2e` passes (currently 19 tests: 9 library, 10 windows) when the change touches renderer, preload, main, IPC, persistence, or packaging behaviour.
5. For packaging changes, `npm run dist` produces `dist/Hearth-Setup-0.1.0.exe` and the packaged app is launched once against an isolated `HEARTH_USER_DATA` folder to confirm window, title, icon, tray, and single-instance behaviour.
6. `README.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DECISIONS.md` (if a route changed), `docs/RELEASES.md` (if releasing), and `docs/DEVNOTES.md` (if experiments or cleanup changed) match the code in the same commit.
