// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'

test.describe('Auth Page Smoke Tests', () => {
  test('login page should expose updated auth navigation', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')

    await expect(page.getByText('Welcome back!')).toBeVisible()
    await expect(page.locator('input[type="email"]')).toBeVisible()
    await expect(page.locator('input[type="password"]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log In' })).toBeVisible()

    await page.getByRole('button', { name: 'Register' }).click()
    await page.waitForURL('**/register')
    await expect(page.getByText('Create your account')).toBeVisible()

    await page.goto('/login')
    await page.getByRole('button', { name: 'Forgot your password?' }).click()
    await page.waitForURL('**/login/recovery')
    await expect(page.getByText('Account recovery')).toBeVisible()
  })

  test('recovery page should show the new recovery start state and return path', async ({ page }) => {
    await page.goto('/login/recovery')
    await page.waitForLoadState('networkidle')

    await expect(page.getByText('Account recovery')).toBeVisible()
    await expect(page.getByText('Enter your email to receive a recovery code.')).toBeVisible()
    await expect(page.locator('[contenteditable="true"]').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send Code' })).toBeVisible()

    await page.getByRole('button', { name: 'Login' }).click()
    await page.waitForURL('**/login')
    await expect(page.getByRole('button', { name: 'Log In' })).toBeVisible()
  })
})
