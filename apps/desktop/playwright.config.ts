import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // Each test drives its own Electron process; one at a time keeps them off each other's focus.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  outputDir: './test-results',
  preserveOutput: 'failures-only',
  timeout: 60_000,
})
