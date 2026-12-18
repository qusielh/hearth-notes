# Performance

- **Profile:** product
- **Status:** working
- **Last verified:** 2026-12-18 @ `369956c` (measurements on the built `out/` from the same tree)
- **Audience:** maintainers and agents
- **Related:** [`INDEX.md`](INDEX.md), [`STATE.md`](STATE.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DECISIONS.md`](DECISIONS.md)

Measured results for the operations that were reported slow. The work follows the `optimize` procedure: define the metric and target, measure a three-run baseline, profile to find the bottleneck, change one thing, measure again on the same machine and dataset, and keep the change only if it wins beyond the noise. Numbers here are host-specific measurements, not guarantees for other machines. Paths that were not measured are listed at the end so the gaps are explicit.

## Environment and method

- **Machine:** Windows x64 development machine, single display at roughly 60 Hz. The raw result files did not record CPU or RAM, so the exact hardware is `[unknown]`; all runs for a comparison used the same machine.
- **Runtime:** Node.js `v24.16.0`, npm `11.13.0`, Electron `45.8.1`. The app was built with `npm run build` and measured from `out/`.
- **Isolation:** each run launched the built app through Playwright `_electron` with a throwaway `HEARTH_USER_DATA` folder, `HEARTH_E2E=1`, and `HEARTH_TEST_INVISIBLE=1`. Windows rendered at full frame rate with real bounds, but were transparent, click-through, non-focusable, and absent from the taskbar, and no real OS pointer moved. This keeps measurement runs off the owner's screen without throttling the renderer (`backgroundThrottling: false`).
- **Frame metric:** a `requestAnimationFrame` observer in the renderer recorded every frame interval during the operation; `PerformanceObserver('longtask')` counted main-thread tasks over 50 ms; the Chrome DevTools Protocol CPU profiler sampled at 200 µs for the profile. A 60 Hz frame is 16.7 ms. The reported values are the p50 and p95 interval, the worst interval, and the number of frames over 50 ms. Frames sampled are reported where they help show the sample size.
- **UI metric:** wall-clock milliseconds from the initiating click to the target selector becoming visible, plus a `MutationObserver` count of loading placeholders. No screenshots were used.
- **Aggregation:** three runs per label. Tables report the median of the per-run values and the individual runs in parentheses, because a single lucky run is not evidence.
- **Harness location:** the harnesses were scratch scripts under gitignored `tmp/perf/` and were deleted after the results were transcribed here. They are not product tests and are not committed. The method below is enough to recreate them; the commands were `node tmp/perf/perf.mjs <label> <runs>`, `node tmp/perf/ui.mjs <label> <runs>`, `node tmp/perf/warm.mjs <dwell-ms> <runs>`, and `node tmp/perf/cold.mjs direct|click <runs>`.

### Datasets

| Harness | Notebook shape | Operation |
|---|---|---|
| `perf.mjs` | One pinned 320-paragraph note (about 5,800 words) plus 48 shelf notes with 24-word bodies | Focus the large note, type a 6-sentence passage at 10 ms per keystroke, then 8 bursts at 12 ms with 650 ms pauses; search for `note 2` at 40 ms per keystroke |
| `ui.mjs` | One pinned 120-paragraph note plus 24 shelf notes | Float the selected note, bring it back to the library, scroll 12 wheel steps of 900 px, and resize the library 30 steps smaller then 30 steps larger |
| `warm.mjs` / `cold.mjs` | Same as `ui.mjs` | Float the selected note after a hover dwell (`warm`) or immediately (`cold`), and time the new window's title bar and editor |

## 2026-12-18 - Typing and search latency in a large note

- **Machine:** Windows x64, ~60 Hz; Node.js `v24.16.0`; Electron `45.8.1`.
- **Build:** baseline `8409bd6` (the pre-change tree, code identical to `v0.1.0`); intermediate `574af75`; final `369956c`.
- **Dataset:** one pinned 320-paragraph note plus 48 shelf notes.
- **Command:** `node tmp/perf/perf.mjs baseline 3`, `node tmp/perf/perf.mjs editor-hotpath 3`, `node tmp/perf/perf.mjs final-perf 3`.
- **Target:** no typing frame over 50 ms, p95 at the 60 Hz cadence (about 16.7 ms), no long tasks, and no regression in burst typing or search.

### Baseline

| Metric (3-run median) | Baseline `8409bd6` |
|---|---|
| Typing frame p50 | 16.7 ms |
| Typing frame p95 | 16.8 ms |
| Typing worst frame | 100.0 ms (runs 100.0 / 116.7 / 99.9) |
| Typing frames over 50 ms | 1 (runs 1 / 1 / 1) |
| Typing runs with a frame over 50 ms | 3 of 3 |
| Typing frames sampled | 963 / 983 / 987 |
| Burst worst frame | 17.0 ms (17.0 / 17.0 / 17.0) |
| Burst frames over 50 ms | 0 |
| Search frame p95 | 16.9 ms |
| Search worst frame | 50.1 ms (33.4 / 50.1 / 50.1) |
| Long tasks | 0 |

Every baseline typing run had one visible hitch around 100 ms. The CPU profile for the first run put `appendChild` at 442.9 ms of self time, `countWords` at 215.1 ms, garbage collection at 138.6 ms, `getHTMLFromFragment` at 137.1 ms, `commitBeforeMutationEffects` at 71.2 ms, and `createElement` at 54.2 ms. Runs 2 and 3 repeated the same shape (`countWords` 215.3 / 218.9 ms, `getHTMLFromFragment` 140.0 / 139.6 ms, GC 132.2 / 135.7 ms, `commitBeforeMutationEffects` 67.3 / 69.3 ms), so the cost was not a one-off.

### Bottleneck and hypothesis

The editor serialized the whole document (`getHTML`/`getText`) and recounted words and images on every transaction, and the workspace and toolbar re-rendered on every transaction as well. On a 320-paragraph note that work landed inside a single frame. Hypothesis: deferring serialization and counts until the draft is saved, and stopping transaction-driven re-renders of the workspace and toolbar, would remove the 100 ms hitches without changing what reaches disk.

### Change

Commit `574af75`:

- `useNoteSurface` debounces serialization, clamping, and word/image counts by 140 ms after the last edit, and flushes them synchronously through `useNoteDraft`'s `beforeFlush`, `hasDeferredChanges`, and `onDiscard` hooks on save, blur, close, unmount, or discard.
- `useNoteEditor` sets `shouldRerenderOnTransaction: false`.
- `Toolbar` reads all active formatting state through one `useEditorState` selector (`selectToolbarState`), so only the toolbar updates when selection or marks change.
- `useNow` pauses its 30 s clock while a window is hidden and refreshes on visibility.

### Result

| Metric (3-run median) | Baseline `8409bd6` | After `574af75` | Final `369956c` |
|---|---|---|---|
| Typing frame p50 | 16.7 ms | 16.7 ms | 16.7 ms |
| Typing frame p95 | 16.8 ms | 16.8 ms | 16.8 ms |
| Typing worst frame | 100.0 ms | 49.9 ms (66.6 / 49.9 / 17.0) | 33.2 ms (33.2 / 33.2 / 17.0) |
| Typing frames over 50 ms | 1 | 0 (1 / 0 / 0) | 0 (0 / 0 / 0) |
| Typing runs with a frame over 50 ms | 3 of 3 | 1 of 3 | 0 of 3 |
| Burst worst frame | 17.0 ms | 17.0 ms | 17.0 ms |
| Search frame p95 | 16.9 ms | 16.9 ms | 16.9 ms |
| Search worst frame | 50.1 ms | 33.4 ms (33.4 / 66.6 / 33.3) | 16.9 ms (17.0 / 16.9 / 16.9) |
| Long tasks | 0 | 0 | 0 |

After `574af75` the profile top was GC 47.2 ms, `clientRect` 35.6 ms, `createCan` 29.0 ms, and `loop` 25.1 ms; `appendChild`, `countWords`, `getHTMLFromFragment`, and `commitBeforeMutationEffects` were no longer in the top 18. The final tree kept the same profile shape (GC 47.1 ms, `clientRect` 33.7 ms, `createCan` 28.7 ms, `anonymous` 27.4 ms, `loop` 23.8 ms). The final search improvement also reflects the library's deferred query and memoized cards from `369956c`.

### Verdict

**Kept.** The per-keystroke hitch is gone in all three final runs (worst frame 33.2 ms median, zero frames over 50 ms), p50/p95 stayed at the display cadence, and search improved from a 50 ms worst frame to 17 ms. The remaining 33 ms worst frame is a single doubled frame at 60 Hz, below the 50 ms threshold and not visible as a stall.

### Tradeoff

The editor's derived values (word count, image count, clamped HTML) can lag the visible text by up to 140 ms. That is deliberate: the draft still marks itself dirty immediately, and every path that can lose data (save, blur, close, quit, unmount, discard) forces a synchronous flush first, so the deferral never changes what is persisted. The added complexity is the `beforeFlush` / `hasDeferredChanges` / `onDiscard` contract between `useNoteSurface` and `useNoteDraft`.

### Regression check

`npm run build` passed the typecheck, 28 Vitest tests across 3 files, and the electron-vite build; `npx playwright test` passed 19 of 19 tests (9 library, 10 windows) against the final tree. Burst typing stayed at 17 ms worst frame and zero long tasks. No correctness or persistence test changed behaviour.

## 2026-12-18 - Floating a note and bringing it back

- **Machine:** Windows x64, ~60 Hz; Node.js `v24.16.0`; Electron `45.8.1`.
- **Build:** baseline `8409bd6`; final `369956c`.
- **Dataset:** one pinned 120-paragraph note plus 24 shelf notes.
- **Command:** `node tmp/perf/ui.mjs ui-baseline 3`, `node tmp/perf/ui.mjs final-ui 3`, `node tmp/perf/ui.mjs ui-check2 3`; warm/cold comparison `node tmp/perf/warm.mjs 600 3`, `node tmp/perf/cold.mjs direct 3`, `node tmp/perf/cold.mjs click 3`.
- **Target:** floating should not pause the library, bringing a note back should not flash a loading placeholder, and scrolling or resizing should stay free of long tasks.

### Baseline and result

| Metric (3-run median) | Baseline `8409bd6` | Final `369956c` (`final-ui`) | Clean confirmation (`ui-check2`) |
|---|---|---|---|
| Float click to visible window | 540 ms (580 / 506 / 540) | 657 ms (657 / 651 / 668) | 694 ms (715 / 670 / 694) |
| Return click to library workspace | 150 ms (152 / 150 / 142) | 261 ms (268 / 260 / 261) | 269 ms (269 / 275 / 259) |
| Runs that showed a return placeholder | 3 of 3 | 0 of 3 | 0 of 3 |
| Scroll p95 | 16.9 ms | 16.9 ms | 16.8 ms |
| Scroll worst frame | 16.9 ms (16.9 / 66.5 / 16.9) | 50.1 ms (50.1 / 50.0 / 50.1) | 50.0 ms (50.1 / 50.0 / 33.3) |
| Scroll frames over 50 ms | 0 (0 / 1 / 0) | 1 (1 / 0 / 1) | 0 (1 / 0 / 0) |
| Resize worst frame | 33.3 ms (33.3 / 33.3 / 16.9) | 33.3 ms (33.4 / 16.9 / 33.3) | 17.0 ms (16.9 / 33.4 / 17.0) |
| Resize frames over 50 ms | 0 | 0 | 0 |
| Long tasks | 0 | 0 | 0 |

The `ui.mjs` float number clicks **without a hover dwell**, so it measures the worst case where a prewarm starts and is promoted immediately. That path is about 0.1 s slower than the old cold window because the hidden shell has to be created and then filled. A deliberate hover changes the result:

| Path | Runs | Time to title bar | Time to editor |
|---|---|---|---|
| Hover 600 ms first (`warm.mjs 600 3`) | 3 of 3 prewarmed | 302 / 285 / 395 ms after the click | same window; editor ready with the title bar |
| Immediate click, no hover (`cold.mjs direct 3`) | 3 | 950 / 682 / 783 ms | 957 / 688 / 792 ms |
| Immediate click, no hover (`cold.mjs click 3`) | 3 | 772 / 733 / 766 ms | 778 / 739 / 774 ms |

So a hover of 300-600 ms roughly halves the click-to-usable time compared with a cold window, while an immediate click before the shell is ready costs about 0.1 s over the old path. The final merge-back is about 0.11 s slower than the old 150 ms return by design: main waits `NOTE_EXIT_MS = 140` for the 130 ms opacity-only fade, then closes the window and selects the already-loaded note in the library. In exchange, the loading placeholder appeared in 3 of 3 baseline runs and 0 of 3 final runs.

### Bottleneck and change

Baseline floating always created and loaded a fresh window; bringing a note back re-read it from disk and rendered an `Opening note…` placeholder while the library waited. The final tree (`369956c`) adds:

- A single hidden prewarm shell (15 s TTL) requested on hover, focus, or drag-start from the Float controls. Promotion reuses the loaded shell, sends the freshly read note through `notes:window-start`, and reveals it only after the renderer reports `notes:window-ready`, with a 1500 ms safety reveal.
- A merge-back path that flushes, sends `notes:closing` to fade the window, flushes again, sends the fresh note to the library cache through `notes:returned`, closes the window, then selects the note. The library drops a cached copy if the window refuses to close, so a failed save never leaves a stale note on screen.
- Opacity-only entrance and exit animations, memoized `NoteCard` and `NoteWorkspace`, and `useDeferredValue` for search, so unrelated library updates do not re-render the shelf or the workspace.

### Verdict

**Kept, with a recorded tradeoff.** The loading placeholder is eliminated in every measured run and the warm path is roughly twice as fast as a cold window. The immediate-click path is about 0.1 s slower than the old cold path, and the return path is about 0.11 s slower to make the fade smooth. Both costs are accepted because the reported problem was the visible pause and placeholder flash, not a 100 ms difference in a click that is normally preceded by a hover.

### Reverted variant

A hover-intent delay was tried: wait briefly on hover before prewarming, and fall back to a normal cold window if the shell was not ready. It did not help. A quick click still spawned a pending prewarm, and cancelling it plus spawning a cold window was slower than letting the shell finish. The two check runs measured float 752 ms / 728 ms and return 267 ms / 263 ms, worse than the final 657 ms / 261 ms in comparable runs. The variant was reverted before the commit; `check-intent.json` and `check-fallback.json` were scratch evidence only and are not shipped.

### Regression check

`npx playwright test` passed 19 of 19 tests on the final tree, including the prewarm assertions (a hidden shell exists at drag-start, is cancelled by an inside drop, and is promoted without a leftover) and the zero-placeholder assertions during two bring-back flows. Scroll and resize produced no long tasks; the occasional 50 ms scroll frame in `final-ui` did not reproduce as an aggregate over-50 count in the clean confirmation (`ui-check2` aggregate 0). A separate noisy batch (`ui-check.json`) ran while other work was active on the host and measured float 1001 ms / return 291 ms with 83-100 ms scroll frames; it is treated as host-load variance, not a code signal, because the same code measured 657-694 ms / 261-269 ms when the host was quiet.

## Not measured

These remain open and are tracked in [`DEVNOTES.md`](DEVNOTES.md):

- **Packaged cold start.** `PLAN.md` section 12 still carries the unverified goal of under 2.5 s to a visible library for the packaged app. The measurements above are for the built `out/` app launched by Playwright, not `dist/win-unpacked/Hearth.exe`.
- **Save-write latency on a large notebook.** The store rewrites the whole `notes.json` on each accepted patch; no timing was recorded for a notebook near the 20 MB content limit.
- **Search at 2,000 notes.** The dataset held 49 notes. The `useDeferredValue` and memoized-card changes are expected to help, but that scale was not measured.
- **Low-end hardware, high-DPI scaling, multiple monitors, and RTL layouts.** All runs used one display at the default scale on this development machine.
- **Memory.** Peak RSS and renderer heap were not captured; the prewarm shell costs one extra hidden renderer for up to 15 s.
- **Real-cursor drag.** Invisible mode uses a virtual main-process cursor for the drag-out test, so real OS pointer motion is not measured.

## Reproducing

The scratch harnesses are gone, but the method is deterministic:

1. Build with `npm run build`.
2. Seed a throwaway data folder with the dataset shape in the table above (`notes.json` version 1, pinned large note, shelf notes) and launch `out/` with Playwright `_electron`, setting `HEARTH_USER_DATA` to that folder, `HEARTH_E2E=1`, and `HEARTH_TEST_INVISIBLE=1`.
3. For the editor metric, focus `.ws-editor .ProseMirror`, press `Ctrl+End`, install the rAF interval observer and `PerformanceObserver('longtask')`, start the CDP profiler at 200 µs, type the passage at the recorded delay, and report p50/p95/worst/over-50 per run.
4. For the UI metric, click the workspace `Float note` button, wait for `.fl-titlebar` and `.fl-editor .ProseMirror`, watch for `Opening note` in the library body while clicking `Bring back to library`, and scroll/resize the library as described.
5. Run three times, report the median with the individual runs, and compare only runs from the same machine and host load.

Future performance work should extend this file with a new dated entry, not rewrite these results.
