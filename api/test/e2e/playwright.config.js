// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// @ts-check
import { defineConfig, devices } from '@playwright/test'
import { NODES } from './config/nodes.config.js'

/**
 * Test Mode Configuration
 * 
 * Set E2E_TEST_MODE environment variable to control which tests run:
 * - 'all_success': Only run tests tagged with @success (for devs pre-PR)
 * - 'all_fail': Only run tests tagged with @fail (security/error cases)
 * - 'mixed' or unset: Run all tests (for CI pipeline)
 * 
 * @see https://playwright.dev/docs/test-configuration
 */
const TEST_MODE = process.env.E2E_TEST_MODE || 'mixed'

// Determine grep pattern based on test mode
let grepPattern = undefined
if (TEST_MODE === 'all_success') {
  grepPattern = /@success/
} else if (TEST_MODE === 'all_fail') {
  grepPattern = /@fail/
}
// 'mixed' or unset: run all tests (no grep filter)

export default defineConfig({
  testDir: './specs',
  /* Global setup - creates shared test user once before all tests */
  globalSetup: './global-setup.js',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: [
    ['html', { open: 'never' }],  // Prevent auto-opening HTML report (especially in CI)
    ['json', { outputFile: 'test-results/results.json' }]
  ],
  /* Filter tests based on mode */
  grep: grepPattern,
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    /* Playwright container runs in Docker network, so use Docker DNS (proxy) */
    /* Playwright tests access client through proxy, which serves the client on port 443 */
    baseURL: 'https://proxy',

    /* Allow self-signed certs in dev/E2E (proxy terminates TLS) */
    ignoreHTTPSErrors: true,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },

    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
  ],
})
