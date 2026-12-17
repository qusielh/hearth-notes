import { defineConfig } from '@playwright/test'

/**
 * Electron end-to-end tests. They launch the built app in `out/` against a
 * throwaway HEARTH_USER_DATA folder, so `npm run build` must run first.
 * Workers stay at one: Hearth uses a single-instance lock and each test drives
 * real native windows. The harness sets HEARTH_TEST_INVISIBLE=1 so windows keep
 * real bounds but are transparent, click-through, non-focusable, and off the
 * taskbar, and drag-out checks use a virtual cursor in the main process instead
 * of moving the OS pointer. A run never covers the desktop or steals focus.
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: {
    timeout: 10_000
  },
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    trace: 'off',
    video: 'off',
    screenshot: 'off'
  }
})
