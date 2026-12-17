# Hearth - Documentation Index

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-17 @ `e9a0b15` (packaged build from the same tree)
- **Repository:** <https://github.com/qusielh/hearth-notes> (local checkout `C:\Users\Qusie\Desktop\Code Projects\CLI projects\hearth-notes`)
- **Audience:** the owner, maintainers, and AI agents working on Hearth

## What this is

Hearth is a native Windows desktop notes app built with Electron, React, TypeScript, and Tiptap. It is a calm, local-first notebook: notes are rich-text cards with one of eight muted tones and four outlines, images are stored in a folder beside the notebook, and notes can float out of the library into their own native windows. Closing the library hides it to the system tray while floating notes stay open. Everything lives under `%APPDATA%\Hearth\`; there is no account, telemetry, or network dependency for note content.

## Reading order

1. `STATE.md` - what is true right now.
2. `WORKLOG.md` - what changed and why, newest first.
3. `DECISIONS.md` - durable rationale and alternatives.
4. `DEVNOTES.md` - experiments, cleanup conditions, and follow-ups.
5. `ARCHITECTURE.md` - components, data flow, invariants, failure modes.
6. `RELEASES.md` - what shipped and how it was verified.
7. `SECURITY.md` - threat model, trust boundaries, and controls.
8. `PLAN.md` - the original product and build plan, reconciled to the shipped behaviour.
9. `../README.md` - user-facing install, usage, configuration, and troubleshooting.
10. `../AGENTS.md` - project-local rules for agents and maintainers.

`LEGACY.md` is not present because Hearth is a new product, not a rebuild of existing software. `PERFORMANCE.md` is not present because no performance baselines have been measured yet; release targets are listed in `PLAN.md` section 12 as unverified goals.

## Document map

| Document | Purpose | Status |
|---|---|---|
| [`STATE.md`](STATE.md) | Current truth, known issues, next actions | current |
| [`WORKLOG.md`](WORKLOG.md) | Chronological history (append-only) | current |
| [`DECISIONS.md`](DECISIONS.md) | Architecture and design decisions (append-only ADRs) | current |
| [`DEVNOTES.md`](DEVNOTES.md) | Experiments, bloat, cleanup conditions, follow-ups | current |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Structure, data flow, invariants, failure modes, dependencies, testing | current |
| [`RELEASES.md`](RELEASES.md) | Release entries, tags, commit lists, verification | current |
| [`SECURITY.md`](SECURITY.md) | Threat model, trust boundaries, controls, limitations | current |
| [`PLAN.md`](PLAN.md) | Original build contract reconciled to the implementation | current |
| [`../README.md`](../README.md) | User guide: what it is, install, usage, configuration, troubleshooting | current |
| [`../AGENTS.md`](../AGENTS.md) | Project-local stack, commands, conventions, boundaries | current |

## Quick commands

| Task | Command |
|---|---|
| Install | `npm install` |
| Run in development | `npm run dev` |
| Test (unit) | `npm test` |
| Typecheck | `npm run typecheck` |
| Build | `npm run build` |
| End-to-end tests | `npm run test:e2e` |
| Run built app | `npm start` |
| Build Windows installer | `npm run dist` |
| Regenerate icons | `npm run icons` |

## Current focus

`v0.1.0` shipped on 2026-12-17: the source at `e9a0b15` is verified by typecheck, 28 unit tests, the production build, and 19 Playwright end-to-end tests; the packaged build from the same tree produced `dist/Hearth-Setup-0.1.0.exe` and `dist/win-unpacked/Hearth.exe` (metadata, icon, `app.asar`, and extraResources inspected) and the unpacked app passed a launch check covering the library window, hide-to-tray, `--new-note`, and `--note=<id>` handoff. The promoted commits were cherry-picked onto `release/0.1.0` cut from `main`, fast-forwarded into `main`, and tagged `v0.1.0`; `main` is the default branch and `dev` stays the development branch. Known gaps (installer not executed, unsigned build, jump-list/tray visuals not inspected, no GitHub Release asset, no performance baselines) and the next actions are listed in `STATE.md`, `RELEASES.md`, and `DEVNOTES.md`.

## Related

- Project rules: [`../AGENTS.md`](../AGENTS.md)
- Repository: <https://github.com/qusielh/hearth-notes>
