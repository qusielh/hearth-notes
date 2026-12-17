# Releases

Newest first. Each entry matches a tag and lists the commits that were promoted.

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-17 @ `34df856`
- **Audience:** maintainers and users
- **Related:** [`INDEX.md`](INDEX.md), [`STATE.md`](STATE.md), [`WORKLOG.md`](WORKLOG.md)

## v0.1.0 - in progress (not yet tagged)

- **Tag:** `v0.1.0` planned; no tag exists yet.
- **Package version:** `0.1.0` in `package.json` and `package-lock.json` (root version).
- **State at this entry:** source on `dev` verified at `34df856`; installer build and promotion to `main` pending. This entry is replaced with final commit SHAs, tag date, and packaged-build evidence in the v0.1.0 release commit; no published release is claimed before that.
- **Planned promotion:** cherry-pick the product commits from `main` (`67c2c5a`) to the release commit onto `release/0.1.0`, fast-forward `main`, tag `v0.1.0`, push `main` and tags. Full candidate list (oldest first):
  `4370786` build: generate Hearth app and tray icons;
  `b65d0da` feat(store): add local notes repository and attachment rules;
  `7910628` feat(main): wire secure windows, tray, floating notes and IPC;
  `0621bd9` feat(api): add open-library and note-return paths;
  `6b767fe` feat(renderer): add library window with shelf, editor and formatting;
  `1cb1c13` feat(renderer): add floating note windows with tone-aware chrome;
  `b461400` fix(main): keep note close and quit paths safe on failed saves;
  `9fc1750` fix(main): register attachment protocol after app ready;
  `3ad325a` fix(renderer): focus the chosen control when modal dialogs open;
  `0a4965b` fix(renderer): keep focus and clean colour reset in the editor toolbar;
  `933591d` fix(renderer): reload the library editor after a note floats;
  `5c825a2` feat(theme): replace the honey palette with muted blue-grey mist;
  `bfcdb4b` test(e2e): add Playwright harness and end-to-end specs;
  `34df856` docs(renderer): correct the App routing comment;
  plus the project-memory documentation commit on `dev` and any release-preparation commit.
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
  - 2026-12-17 @ `34df856`: `npm run test:e2e` completed `npm run build` (typecheck, 28 Vitest tests across 3 files, electron-vite build) and passed 19 Playwright tests (9 library, 10 windows) in 1.1 minutes.
  - Installer build, packaged-app launch verification, and tag promotion: pending at this checkpoint; evidence will be recorded here when complete.
- **Known issues:** installer unsigned (SmartScreen may warn); no performance baselines measured; tray-failure and renderer-crash recovery gaps `[inferred]` and tracked in `DEVNOTES.md`; jump list and Start-menu/desktop shortcut identity require the manual packaged check recorded with the release evidence; E2E suite requires foreground focus without outside typing.
- **Docs updated:** `README.md`, `docs/STATE.md`, `docs/WORKLOG.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DEVNOTES.md`, `docs/PLAN.md`, `docs/SECURITY.md`, `docs/INDEX.md`, `AGENTS.md`.
- **Rollback:** no published release exists yet. Before v0.1.0 is tagged, `main` remains at `67c2c5a`; after tagging, rollback follows the normal procedure of reverting on `main`, cutting a higher patch version, and never deleting or moving the tag. `dev` remains the cumulative development branch.

## Release history

No published releases yet as of 2026-12-17 before the v0.1.0 release commit. The repository's first commit on `main` is `67c2c5a` (`chore: scaffold Hearth desktop app`), which is scaffolding only, not a product release.
