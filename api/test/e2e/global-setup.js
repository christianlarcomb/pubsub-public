// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * Global Setup for E2E Tests
 * 
 * This file runs once before all tests to create a shared test user.
 * This prevents invite code exhaustion by reusing a single user across all tests.
 * 
 * @see https://playwright.dev/docs/test-global-setup-teardown
 */

import axios from 'axios'
import { NODES } from './config/nodes.config.js'
import { buildUserCreationFormData } from './helpers/api-utils.js'

/**
 * Create a shared test user that will be reused across all tests
 * This prevents invite code exhaustion (we only use 1 invite code instead of many)
 * 
 * Retries up to 10 times with 3-second delays to handle timing issues where
 * Core hasn't finished loading invite codes from MDBIN yet.
 */
async function createSharedTestUser() {
  const timestamp = Date.now()
  const email = `e2e-shared-${timestamp}@pubsub.test`
  // Username must be 1-20 alphanumeric characters only and pass community standards
  // Use a simple, compliant username: "testuser" + last 6 digits = 13 chars
  const username = `testuser${String(timestamp).slice(-6)}`
  const password = 'TestPassword123!'
  
  // Use the first invite code (01) - this will be the only code consumed
  const inviteCode = 'XXXXXXXX-XXXXXX01'

  const maxRetries = 10
  const retryDelay = 3000 // 3 seconds

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const formData = buildUserCreationFormData({
      email,
      username,
      password,
      inviteCode,
      is18Plus: true,
      tosAgreed: true,
      avatarCdnPath: '/profile_defaults/primary/astronaught.png',
      bannerCdnPath: '/profile_defaults/secondary/boat.png'
    })

    try {
      if (attempt === 1) {
        console.log('Creating shared test user for E2E tests...')
      } else {
        console.log(`Retrying shared test user creation (attempt ${attempt}/${maxRetries})...`)
      }
      
      const response = await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
        headers: {
          ...formData.getHeaders(),
          'context': 'user',
          'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
          'hCaptcha-Response': process.env.REACT_APP_PLAYWRIGHT_MODE === 'true' ? 'mock-hcaptcha-token' : 'test-token'
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity
      })
    
      const pubSubResponse = response.data['PubSub Response']
      if (!pubSubResponse?.payload?.user?.secured) {
        throw new Error('Invalid user creation response structure')
      }
      
      const user = pubSubResponse.payload.user
      const sjwt = user.secured.sjwt
      const ajwt = user.secured.ajwt
      
      const sharedUser = {
        email,
        username,
        password,
        uuid: sjwt.ids?.uuid,
        suid: sjwt.ids?.suid,
        ajwt: ajwt.token,
        sjwt: sjwt.token,
        response: response.data
      }
      
      // Store in environment variable so it's available to all tests
      process.env.E2E_SHARED_USER = JSON.stringify(sharedUser)
      
      console.log(`✓ Shared test user created: ${email} (UUID: ${sharedUser.uuid})`)
      return sharedUser
    } catch (error) {
      const errorMsg = error.response?.data?.['PubSub Response']?.header?.message || error.message
      
      // If it's an invite code error and we have retries left, retry
      if (errorMsg.includes('Invalid application invite code') && attempt < maxRetries) {
        console.warn(`Invite code validation failed (attempt ${attempt}/${maxRetries}). Core may not have loaded invite codes yet. Retrying in ${retryDelay/1000}s...`)
        await new Promise(resolve => setTimeout(resolve, retryDelay))
        continue
      }
      
      // If it's the last attempt or a different error, throw
      if (attempt === maxRetries) {
        console.error(`Failed to create shared test user after ${maxRetries} attempts:`, error.response?.data || error.message)
        throw error
      }
      
      // For other errors, also retry (might be transient)
      console.warn(`User creation failed (attempt ${attempt}/${maxRetries}): ${errorMsg}. Retrying in ${retryDelay/1000}s...`)
      await new Promise(resolve => setTimeout(resolve, retryDelay))
    }
  }
  
  // Should never reach here, but just in case
  throw new Error('Failed to create shared test user after all retries')
}

/**
 * Global setup function - runs once before all tests
 */
export default async function globalSetup() {
  console.log('Running global setup for E2E tests...')
  
  // Wait a bit for services to be fully ready
  await new Promise(resolve => setTimeout(resolve, 2000))
  
  // Create shared test user
  await createSharedTestUser()
  
  console.log('Global setup complete.')
}

