import { defineConfig } from '@playwright/test'

/**
 * Electron end-to-end tests. They launch the built app in `out/` against a
 * throwaway HEARTH_USER_DATA folder, so `npm run build` must run first.
 * Workers stay at one: Hearth uses a single-instance lock and each test drives
 * real native windows (including the OS cursor in the drag-out test).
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
