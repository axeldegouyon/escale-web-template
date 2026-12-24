import { defineConfig } from '@playwright/test';

/**
 * Runs against a new demo store of the Core repository, with its scripted model:
 * see "End-to-end tests" in docs/development.md.
 */
export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  // The tests share one Escale, and each file is a story whose steps follow one another
  fullyParallel: false,
  workers: 1,
  timeout: 20_000,
  expect: { timeout: 7_000 },
  forbidOnly: Boolean(process.env['CI']),
  reporter: process.env['CI'] ? [['github'], ['list']] : 'list',
  use: {
    baseURL: process.env['E2E_WEB_URL'] ?? 'http://localhost:8081',
    locale: 'en-GB',
    trace: 'retain-on-failure',
  },
});
