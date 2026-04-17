// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import { verifyUserInDB, verifySession } from '../helpers/api-utils.js'

// UI-driven registration flow hitting the React client at /account-portal/sign-up
// This test assumes the client is built in Playwright mode (REACT_APP_PLAYWRIGHT_MODE=true)
// which enables the "Complete Sign Up (Test Mode)" button on the Captcha step.

test.describe('User Registration Flow (UI)', () => {
  test('should allow a visitor to register via the UI', async ({ page }) => {
    // Capture console logs and network errors
    const consoleErrors = []
    const networkErrors = []
    const failedRequests = []

    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
        console.log(`[Browser Console Error] ${msg.text()}`)
      }
    })

    page.on('requestfailed', request => {
      networkErrors.push({
        url: request.url(),
        failure: request.failure()?.errorText || 'Unknown error',
        method: request.method()
      })
      console.log(`[Network Request Failed] ${request.method()} ${request.url()} - ${request.failure()?.errorText}`)
    })

    page.on('response', response => {
      if (response.status() >= 400) {
        failedRequests.push({
          url: response.url(),
          status: response.status(),
          statusText: response.statusText()
        })
        console.log(`[Network Response Error] ${response.status()} ${response.statusText()} - ${response.url()}`)
      }
    })

    const timestamp = Date.now()
    const username = `UI${timestamp}` // must be alphanumeric (no underscores), max 20 chars
    const email = `ui_${timestamp}@pubsub.test`
    const password = 'TestPassword123!'
    const inviteCode = 'XXXXXXXX-XXXXXX02' // Using valid test code

    // 1. Navigate to Register Page
    await page.goto('/account-portal/sign-up')
    await page.waitForLoadState('networkidle') // Wait for network to be idle

    // 2. Fill Form
    // Wait for form to be visible - use data-placeholder attributes used by Field components
    await expect(page.locator('[data-placeholder=\"Email\"]')).toBeVisible({ timeout: 10000 })

    // Fill inputs using Field's data-placeholder attributes
    await page.locator('[data-placeholder=\"Username\"]').fill(username)
    await page.locator('[data-placeholder=\"Email\"]').fill(email)
    await page.getByPlaceholder('Password').first().fill(password)
    await page.locator('[data-placeholder=\"XXXXXXXX-XXXXXXXX\"]').fill(inviteCode)

    // 3. Check age attestation and ToS
    // Click the checkboxes inside the sections that contain the relevant text
    const ageSection = page.locator('section', { hasText: 'I attest that I am 18 years of age or older.' })
    await ageSection.locator('div').first().click()

    const tosSection = page.locator('section', { hasText: 'Agree to our Terms of Service' })
    await tosSection.locator('div').first().click()

    // 4. Submit to start registration flow
    await page.getByRole('button', { name: 'Sign-up' }).click()

    // 5. Handle Playwright Mode vs normal mode
    // In Playwright mode, the client bypasses email verification and goes straight to the Captcha panel
    await expect(page.getByText(/Captcha/i)).toBeVisible({ timeout: 10000 })

    // In Playwright mode, a "Complete Sign Up (Test Mode)" button appears instead of hCaptcha
    const pwModeButton = page.getByRole('button', { name: /Complete Sign Up \(Test Mode\)/i })
    const isPwMode = await pwModeButton.isVisible().catch(() => false)

    if (isPwMode) {
      // Playwright Mode: Click the test mode button to complete sign up
      await expect(pwModeButton).toBeVisible()
      
      // Wait for the API request to complete before checking navigation
      const responsePromise = page.waitForResponse(
        response => response.url().includes('/api/v1/core/create') && response.status() < 400,
        { timeout: 30000 }
      ).catch(() => null)

      await pwModeButton.click()

      // Wait for response or timeout
      const response = await responsePromise
      if (!response) {
        console.log('=== DEBUGGING INFO ===')
        console.log('Console Errors:', consoleErrors)
        console.log('Network Errors:', networkErrors)
        console.log('Failed Requests:', failedRequests)
        console.log('Current URL:', page.url())
        console.log('Page Title:', await page.title())
        
        // Take a screenshot for debugging
        await page.screenshot({ path: 'test-results/registration-failure.png', fullPage: true })
        
        throw new Error(`Registration API call failed or timed out. Console errors: ${consoleErrors.length}, Network errors: ${networkErrors.length}, Failed requests: ${failedRequests.length}`)
      }

      // 6. Verify navigation to app after successful registration
      await page.waitForURL('**/app', { timeout: 60000 })
      await expect(page).toHaveURL(/\/app/)
    } else {
      // Non-Playwright Mode fallback: hCaptcha should be visible and auto-execute
      // Wait for hCaptcha to complete (it auto-executes on load)
      await page.waitForTimeout(5000) // Give hCaptcha time to execute

      // After hCaptcha verification, should navigate to app
      await page.waitForURL('**/app', { timeout: 60000 })
      await expect(page).toHaveURL(/\/app/)
    }
  })
})

