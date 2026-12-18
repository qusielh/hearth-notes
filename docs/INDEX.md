# Hearth - Documentation Index

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-18 @ `369956c` (source, tests, and measured performance on the built app; packaged evidence remains the v0.1.0 record from 2026-12-17)
- **Repository:** <https://github.com/qusielh/hearth-notes> (local checkout `C:\Users\Qusie\Desktop\Code Projects\CLI projects\hearth-notes`)
- **Audience:** the owner, maintainers, and AI agents working on Hearth

## What this is

Hearth is a native Windows desktop notes app built with Electron, React, TypeScript, and Tiptap. It is a local-first notebook: notes are rich-text cards with one of eight muted tones and four outlines, images are stored in a folder beside the notebook, and notes can float out of the library into their own native windows. Closing the library hides it to the system tray while floating notes stay open. Everything lives under `%APPDATA%\Hearth\`; there is no account, telemetry, or network dependency for note content.

## Reading order

1. `STATE.md` - what is true right now.
2. `WORKLOG.md` - what changed and why, newest first.
3. `DECISIONS.md` - durable rationale and alternatives.
4. `DEVNOTES.md` - experiments, cleanup conditions, and follow-ups.
5. `ARCHITECTURE.md` - components, data flow, invariants, failure modes.
6. `PERFORMANCE.md` - measured performance method, results, tradeoffs, and gaps.
7. `RELEASES.md` - what shipped and how it was verified.
8. `SECURITY.md` - threat model, trust boundaries, and controls.
9. `PLAN.md` - the original product and build plan, reconciled to the shipped behaviour.
10. `../README.md` - user-facing install, usage, configuration, and troubleshooting.
11. `../AGENTS.md` - project-local rules for agents and maintainers.

`LEGACY.md` is not present because Hearth is a new product, not a rebuild of existing software. `PERFORMANCE.md` records the measured typing, floating, and merge-back results from 2026-12-18 and lists what has not been measured.

## Document map

| Document | Purpose | Status |
|---|---|---|
| [`STATE.md`](STATE.md) | Current truth, known issues, next actions | current |
| [`WORKLOG.md`](WORKLOG.md) | Chronological history (append-only) | current |
| [`DECISIONS.md`](DECISIONS.md) | Architecture and design decisions (append-only ADRs) | current |
| [`DEVNOTES.md`](DEVNOTES.md) | Experiments, bloat, cleanup conditions, follow-ups | current |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Structure, data flow, invariants, failure modes, dependencies, testing | current |
| [`PERFORMANCE.md`](PERFORMANCE.md) | Measured performance method, baselines, results, tradeoffs, gaps | current |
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

`v0.1.0` shipped on 2026-12-17 and remains the release on `main` at `1d4e80c` (tag `v0.1.0`), with its evidence in `RELEASES.md`. `dev` carries the unreleased 2026-12-18 work at `369956c` (`574af75`, `369956c`, plus the documentation commit for this record): deferred editor serialization and fewer transaction re-renders, prewarmed floating windows with a smooth fade and cached merge-back, neutral app copy, integer clean edges, an invisible Playwright mode with a virtual cursor, and measured performance recorded in `PERFORMANCE.md`. Verification at `369956c`: typecheck, 28 unit tests, production build, and 19 Playwright tests in invisible mode all passed; measurements are on the built `out/` app. The remaining gaps (installer not executed, unsigned build, jump-list/tray visuals not inspected, no GitHub Release asset, packaged cold start and other unmeasured performance paths, tray-failure guard, renderer crash recovery) and next actions are listed in `STATE.md`, `DEVNOTES.md`, and `PERFORMANCE.md`.

## Related

- Project rules: [`../AGENTS.md`](../AGENTS.md)
- Repository: <https://github.com/qusielh/hearth-notes>
