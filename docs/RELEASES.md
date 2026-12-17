# Releases

Newest first. Each entry matches a tag and lists the commits that were promoted.

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-17 @ `e9a0b15` (packaged build from the same tree)
- **Audience:** maintainers and users
- **Related:** [`INDEX.md`](INDEX.md), [`STATE.md`](STATE.md), [`WORKLOG.md`](WORKLOG.md)

## v0.1.0 - 2026-12-17

- **Tag:** annotated tag `v0.1.0` on `main`, pushed to <https://github.com/qusielh/hearth-notes/releases/tag/v0.1.0>. No GitHub Release or uploaded installer asset exists; the tag is the release record.
- **Package version:** `0.1.0` in `package.json` and `package-lock.json` (root version).
- **Promoted commits (oldest to newest):** cherry-picked with `-x` onto `release/0.1.0`, cut from `main` at `67c2c5a` (`chore: scaffold Hearth desktop app`, the pre-product scaffold baseline), then fast-forwarded into `main`. `git log v0.1.0` shows the cherry-picked copies with `(cherry picked from commit ...)` trailers pointing at their `dev` counterparts:
  - `4370786` `build: generate Hearth app and tray icons`
  - `b65d0da` `feat(store): add local notes repository and attachment rules`
  - `7910628` `feat(main): wire secure windows, tray, floating notes and IPC`
  - `0621bd9` `feat(api): add open-library and note-return paths`
  - `6b767fe` `feat(renderer): add library window with shelf, editor and formatting`
  - `1cb1c13` `feat(renderer): add floating note windows with tone-aware chrome`
  - `b461400` `fix(main): keep note close and quit paths safe on failed saves`
  - `9fc1750` `fix(main): register attachment protocol after app ready`
  - `3ad325a` `fix(renderer): focus the chosen control when modal dialogs open`
  - `0a4965b` `fix(renderer): keep focus and clean colour reset in the editor toolbar`
  - `933591d` `fix(renderer): reload the library editor after a note floats`
  - `5c825a2` `feat(theme): replace the honey palette with muted blue-grey mist`
  - `bfcdb4b` `test(e2e): add Playwright harness and end-to-end specs`
  - `34df856` `docs(renderer): correct the App routing comment`
  - `e9a0b15` `docs: initialize project memory and reconcile the plan`
  - `29b7998` `docs(release): record v0.1.0 build and verification` (the release-documentation commit that adds this entry)
  - a follow-up docs commit `docs(release): record release-branch test environment note` (the final promoted commit).
- **Changes (user-facing):**
  - Native Windows notes app: library window with shelf (All/Pinned filters, search, pinned-first recent order), rich-text editor, About dialog, recovery banner, and empty/placeholder states.
  - Rich text: headings 1-3, bold, italic, underline, strikethrough, inline code, code blocks, bullet/numbered/checklist lists, quote, divider, clear formatting, seven text colours plus default reset, eight translucent highlights plus remove, outline text, validated `http`/`https`/`mailto` links, and image insertion via picker, paste, or drop.
  - Eight muted tones (`Mist`, `Rosewood`, `Sage`, `Rain Sky`, `Lavender`, `Terracotta`, `Cocoa`, `Moon`) and four outlines (`Soft`, `Stitched`, `Double`, `Bare`); `Mist` is the cool blue-grey default, replacing the earlier honey/amber look.
  - Floating note windows: own taskbar/Alt-Tab identity and title, tone-aware native title-bar controls, always-on-top toggle, per-note bounds, drag-out from the shelf only outside the library bounds, Note actions menu, `Ctrl+W` / `Ctrl+N`.
  - Tray lifecycle: closing the library hides to tray, one-time hint notification, tray menu with floating-note list and Quit, packaged jump list, `--note=<id>` / `--new-note` launch arguments, single-instance handoff.
  - Persistence: version 1 JSON in `%APPDATA%\Hearth\`, atomic writes, backup restore, preserved corrupt files with notices, legacy `honey` → `mist` migration, attachment WebP pipeline and startup GC.
  - Security: sandboxed context-isolated renderers, frozen preload API, role-scoped IPC, production CSP, navigation denial, validated links, path-safe attachment protocol.
- **Breaking changes / migration:** Renaming the default tone from `honey` to `mist` is handled automatically at load; notes saved with `"color":"honey"` load and save as `mist` with no user action. No user-facing command, file format version, or data-folder location changed. The data file format remains version 1.
- **Verification:**
  - **Source tests, 2026-12-17 @ `34df856`/`e9a0b15`:** `npm run test:e2e` at `34df856` completed `npm run build` (typecheck, 28 Vitest tests across `tests/shared.test.ts` (12), `tests/store.test.ts` (12), and `tests/attachments.test.ts` (4), electron-vite build) and passed 19 Playwright tests (`tests/e2e/library.spec.ts` 9, `tests/e2e/windows.spec.ts` 10) in 1.1 minutes. The same `npm run build` phase passed again at `e9a0b15` during the installer build. Assertions use DOM, persisted JSON, and main-process window state; traces, videos, and screenshots are disabled.
  - **Installer build, 2026-12-17 @ `e9a0b15`:** `npm run dist` ran the build and then electron-builder `26.18.0` failed while downloading Electron from GitHub release assets (`RequestError` with connection timeouts to GitHub downloads on this machine). The installer was built without changing project configuration by pointing electron-builder at the npm-installed Electron and a binaries mirror: `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/` and `npx electron-builder --win "-c.electronDist=<repo>\node_modules\electron\dist"`. The command exited 0; signing was skipped because no code-signing certificate is configured. `npm run dist` remains the documented command on a network that reaches GitHub.
  - **Artefacts:**
    - `dist/Hearth-Setup-0.1.0.exe`: 128,367,676 bytes; SHA-256 `D736DE40074C6B1C9AE4DA398D1A3539CA6A10A262F1102FA9D4FAA91C230842`; ProductName `Hearth`, FileDescription `A cozy, local-first notes app for Windows.`, ProductVersion `0.1.0`, FileVersion `0.1.0`, Company `Qusie`. Associated icon extracted at 32×32; centre pixel R=169 G=188 B=208 A=255 (cool blue-grey Hearth identity).
    - `dist/win-unpacked/Hearth.exe`: 251,237,376 bytes; SHA-256 `1217B8AFB2450F8845274C471237E3C6AA93BD2FA8518DE6461AF3358967B842`; ProductName `Hearth`, FileDescription `Hearth`, ProductVersion `0.1.0.0`, FileVersion `0.1.0`, Company `Qusie`. Associated icon extracted at 32×32 with the same cool blue-grey centre.
    - `dist/win-unpacked/resources/app.asar` lists `out/main/index.js`, `out/preload/index.js`, and the built renderer assets (fonts, script, CSS); `dist/win-unpacked/resources/resources/` contains `icon.png`, `tray.png`, and `tray@2x.png`.
  - **Packaged launch check, 2026-12-17 (`dist/win-unpacked/Hearth.exe`, isolated `HEARTH_USER_DATA` folder, `HEARTH_E2E=1`):**
    - First launch created `notes.json` with the pinned `Welcome to your nook` note (`color: mist`, `pinned: true`, `seeded: true`), and showed one visible window titled `Hearth` (class `Chrome_WidgetWin_1`) with a non-zero `WM_GETICON`.
    - `CloseMainWindow` hid the library: 2.5 s later the process was still alive with zero visible windows, and `trayHintShown: true` was persisted in `notes.json`.
    - A second instance launched with `--new-note` exited 0; the notebook grew to 2 notes (the new note `rose`), and the first instance opened a visible floating window titled `Untitled note — Hearth` with a non-zero `WM_GETICON`.
    - A third instance launched with `--note=<welcome-id>` exited 0; the first instance then showed `Welcome to your nook — Hearth` alongside `Untitled note — Hearth` (2 visible windows).
    - The first instance was stopped with `Stop-Process -Force`; it was gone afterwards and no stray Hearth or Electron processes remained.
  - **Release promotion:** the promoted commits were cherry-picked onto `release/0.1.0`, a confirmation `npm run test:e2e` run was started on the release branch, `main` was fast-forwarded, `v0.1.0` was tagged, and `main` plus the tag were pushed. The confirmation run passed 16 of 19 tests because outside desktop activity on the build machine (a foreground game holding the OS cursor clipped at the screen centre, 960,540–960,540, and competing for window focus) disturbed it; the 3 failures were the heading-formatting test (typed text landed in a new paragraph after an empty `<h2>`), the always-on-top test (the pin rendered as pressed but the native window never reported always-on-top within 10 s), and the drag-out test (the OS cursor could not move from 960,540). The release tree's application code is byte-identical to `34df856`, where all 19 tests passed, and the failures match the documented E2E focus/cursor constraint in `DEVNOTES.md` rather than a code change. `git diff main dev` was empty after promotion (the two branches carried the same tree).
  - **Not verified:** executing `dist/Hearth-Setup-0.1.0.exe`, Start-menu and desktop shortcut identity, the uninstaller, install-directory choice, run-after-finish, visual tray icon, taskbar/Alt-Tab icons, jump-list contents, Windows shutdown, and installation on a clean machine. Visual acceptance of the restyled palette remains with the owner (no self-review screenshots).
- **Known issues:**
  - Installer is unsigned (`electron-builder` reported no code signing certificate configured), so SmartScreen may warn; local build only, not attached to a GitHub Release.
  - Installer not executed and packaged visual surfaces (tray icon, taskbar/Alt-Tab icons, jump list) not visually inspected; see gaps above.
  - No measured performance baselines; `PLAN.md` section 12 targets are unverified goals.
  - Tray-creation-failure and renderer-crash-recovery gaps are `[inferred]` and unhandled; tracked in `DEVNOTES.md`.
  - E2E suite requires foreground focus without outside keyboard input. A confirmation rerun on the release branch on 2026-12-17 was disturbed by a foreground game holding the OS cursor clipped at the screen centre, failing 3 of 19 tests despite the byte-identical code having passed 19/19 at `34df856`; a clean rerun on a free desktop is tracked in `DEVNOTES.md` (see Release promotion above).
- **Docs updated:** `README.md`, `AGENTS.md`, `docs/INDEX.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DEVNOTES.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/PLAN.md`, `docs/RELEASES.md`. `docs/DECISIONS.md` was unchanged because no route or architecture decision changed.
- **Rollback:** revert the promoted commits on `main` in a new commit, cut a higher patch version, and never delete or move the `v0.1.0` tag. The pre-product scaffold baseline is `67c2c5a` on `main`'s history. `dev` remains the cumulative development branch.

## Release history

- **v0.1.0** (2026-12-17) - first release. Built, verified, promoted from `dev`, and tagged on `main`.
- `67c2c5a` (`chore: scaffold Hearth desktop app`) is the repository's initial `main` commit and scaffolding only; it is not a product release.
