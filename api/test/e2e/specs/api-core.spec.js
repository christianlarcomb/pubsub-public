// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { createRandomUser, verifyUserInDB, verifySession, buildUserCreationFormData, buildUpdateFormData } from '../helpers/api-utils.js'

/**
 * API-focused E2E tests for Core node
 * These tests verify API endpoints without browser automation
 * 
 * Authentication Notes:
 * - Account creation (POST /api/v1/core/create for users) does NOT require authentication (uses hCaptcha)
 * - Card creation and other content operations REQUIRE authentication (AJWT token)
 * - For authenticated operations, we can use default users from the database:
 *   - ROOT: root@pubsubllc.com
 *   - MOD: mod@pubsubllc.com
 *   - DEFAULT: default@pubsubllc.com
 *   - BANNED: banned@pubsubllc.com
 * 
 * Test tags:
 * - @success: Tests that expect successful operations (200 status)
 * - @fail: Tests that expect failures/errors (400+ status) - security/validation tests
 */
test.describe('Core API E2E Tests', () => {
  
  test.describe('Health Checks', () => {
    test('@success should return healthcheck for all nodes', async () => {
      const response = await axios.get(`${NODES.CORE.url}/api/v1/core/healthcheck/all`)
      
      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
      expect(response.data).toHaveProperty('PubSub Response')
    })
  })

  test.describe('User Creation', () => {
    // Note: User creation does NOT require authentication - it uses hCaptcha
    // Must use multipart/form-data with config file containing proper structure
    test('@success should create a user via API', async () => {
      const timestamp = Date.now()
      const email = `e2e-api-${timestamp}@pubsub.test`
      const username = `apiuser${timestamp}`
      const password = 'TestPassword123!'

      const formData = buildUserCreationFormData({
        email,
        username,
        password,
        inviteCode: 'XXXXXXXX-XXXXXX03',
        is18Plus: true,
        tosAgreed: true
      })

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
      
      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      expect(response.data['PubSub Response']).toHaveProperty('payload')
      expect(response.data['PubSub Response'].payload).toHaveProperty('user')
      expect(response.data['PubSub Response'].payload.user).toHaveProperty('secured')
      expect(response.data['PubSub Response'].payload.user.secured).toHaveProperty('sjwt')
      expect(response.data['PubSub Response'].payload.user.secured.sjwt).toHaveProperty('ids')
      expect(response.data['PubSub Response'].payload.user.secured.sjwt.ids).toHaveProperty('uuid')
      
      // User creation response structure: payload.user.secured.sjwt.ids.uuid
      const uuid = response.data['PubSub Response'].payload.user.secured.sjwt.ids.uuid
      expect(uuid).toBeDefined()
      expect(typeof uuid).toBe('string')
    })

    test('@success should verify created user exists in database', async () => {
      const user = await createRandomUser()
      
      expect(user).toBeDefined()
      expect(user.uuid).toBeDefined()
      
      const dbUser = await verifyUserInDB(user.uuid)
      expect(dbUser).toBeDefined()
      // For unsecured queries, email is in secured.credentials.email (not returned)
      // But we can verify the user exists by checking _id matches uuid
      expect(dbUser._id).toBeDefined()
      // Username is in identifier.username[0].content for unsecured queries
      if (dbUser.identifier?.username?.[0]?.content) {
        expect(dbUser.identifier.username[0].content).toBe(user.username)
      }
    })

    test('@success should create session for new user', async () => {
      const user = await createRandomUser()
      
      expect(user).toBeDefined()
      expect(user.uuid).toBeDefined()
      
      const session = await verifySession(user.uuid)
      expect(session).toBeDefined()
    })

    test('@fail should reject user creation with missing email', async () => {
      try {
        const formData = buildUserCreationFormData({
          email: '', // Missing email
          username: 'testuser',
          password: 'TestPassword123!',
          inviteCode: 'XXXXXXXX-XXXXXX04',
          is18Plus: true,
          tosAgreed: true
        })
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'context': 'user',
            'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
            'hCaptcha-Response': 'mock-hcaptcha-token'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject user creation with missing password', async () => {
      try {
        const formData = buildUserCreationFormData({
          email: 'test@pubsub.test',
          username: 'testuser',
          password: '', // Missing password
          inviteCode: 'XXXXXXXX-XXXXXX05',
          is18Plus: true,
          tosAgreed: true
        })
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'context': 'user',
            'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
            'hCaptcha-Response': 'mock-hcaptcha-token'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject user creation with invalid invite code', async () => {
      try {
        const formData = buildUserCreationFormData({
          email: 'test@pubsub.test',
          username: 'testuser',
          password: 'TestPassword123!',
          inviteCode: 'INVALID-CODE-12345',
          is18Plus: true,
          tosAgreed: true
        })
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'context': 'user',
            'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
            'hCaptcha-Response': 'mock-hcaptcha-token'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject user creation without 18+ confirmation', async () => {
      try {
        const timestamp = Date.now()
        const formData = buildUserCreationFormData({
          email: `test-${timestamp}@pubsub.test`,
          username: `user${timestamp}`,
          password: 'TestPassword123!',
          inviteCode: 'XXXXXXXX-XXXXXX06',
          is18Plus: false, // Not 18+
          tosAgreed: true
        })
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'context': 'user',
            'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
            'hCaptcha-Response': 'mock-hcaptcha-token'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject user creation without TOS agreement', async () => {
      try {
        const timestamp = Date.now()
        const formData = buildUserCreationFormData({
          email: `test-${timestamp}@pubsub.test`,
          username: `user${timestamp}`,
          password: 'TestPassword123!',
          inviteCode: 'XXXXXXXX-XXXXXX07',
          is18Plus: true,
          tosAgreed: false // TOS not agreed
        })
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'context': 'user',
            'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
            'hCaptcha-Response': 'mock-hcaptcha-token'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })

  test.describe('User Login', () => {
    let testUser

    test.beforeAll(async () => {
      testUser = await createRandomUser()
    })

    test('@success should login with email and password', async () => {
      const response = await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
        data: {
          email: testUser.email,
          password: testUser.password
        }
      }, {
        headers: {
          context: 'login' // Required header for login endpoint
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      // Login response returns payload as array: [sjwtContents, ajwtContents]
      expect(response.data['PubSub Response']).toHaveProperty('payload')
      expect(Array.isArray(response.data['PubSub Response'].payload)).toBe(true)
      expect(response.data['PubSub Response'].payload.length).toBe(2)
      const [sjwtContents, ajwtContents] = response.data['PubSub Response'].payload
      expect(sjwtContents).toHaveProperty('token')
      expect(ajwtContents).toHaveProperty('token')
    })

    test('@fail should reject login with wrong password', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
          data: {
            email: testUser.email,
            password: 'WrongPassword123!'
          },
          network: {
            ip: '127.0.0.1',
            userAgent: 'E2E-Test-Client/1.0'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject login with non-existent email', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
          data: {
            email: 'nonexistent@pubsub.test',
            password: 'TestPassword123!'
          },
          network: {
            ip: '127.0.0.1',
            userAgent: 'E2E-Test-Client/1.0'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject login with missing email', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
          data: {
            password: 'TestPassword123!'
          },
          network: {
            ip: '127.0.0.1',
            userAgent: 'E2E-Test-Client/1.0'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject login with missing password', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
          data: {
            email: testUser.email
          },
          network: {
            ip: '127.0.0.1',
            userAgent: 'E2E-Test-Client/1.0'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })

  test.describe('Token Refresh', () => {
    let testUser
    let sjwt

    test.beforeAll(async () => {
      testUser = await createRandomUser()
      
      const loginResponse = await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
        data: {
          email: testUser.email,
          password: testUser.password
        }
      }, {
        headers: {
          context: 'login'
        }
      })
      
      // Login response payload is array: [sjwtContents, ajwtContents]
      const [sjwtContents] = loginResponse.data['PubSub Response'].payload
      sjwt = sjwtContents.token
    })

    test('@success should refresh access token with session token', async ({}, testInfo) => {
      // Token refresh requires context header and authorization header with SJWT
      // There may be a race condition where Core doesn't have the session batch yet from Session node
      // The SessionBatchData is populated by the Session client when it receives data from Session node
      // Increase test timeout to allow for retries
      testInfo.setTimeout(90000) // 90 seconds to allow for retries and Session sync

      let response
      let lastError
      const maxRetries = 10
      const retryDelay = 5000 // 5 seconds - give Session node more time to sync

      // Wait longer after login to allow Session client to fetch session batch data from Session node
      // Session client retries for up to 30 minutes, but we'll wait 10 seconds initially
      await new Promise(resolve => setTimeout(resolve, 10000))

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          response = await axios.post(`${NODES.CORE.url}/api/v1/core/access/refresh`, {}, {
            headers: {
              'context': 'refresh', // Required: 'refresh'
              'authorization': `Bearer ${sjwt}` // SJWT token in authorization header
            }
          })
          break // Success - exit retry loop
        } catch (error) {
          lastError = error
          // If it's a 426 (Upgrade Required), it might be a race condition - retry
          if (error.response?.status === 426 && attempt < maxRetries) {
            console.log(`Token refresh attempt ${attempt}/${maxRetries} failed with 426, retrying in ${retryDelay/1000}s...`)
            await new Promise(resolve => setTimeout(resolve, retryDelay))
            continue
          }
          throw error // Re-throw if not 426 or last attempt
        }
      }

      if (!response) {
        throw lastError || new Error('Token refresh failed after all retries')
      }

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      expect(response.data['PubSub Response']).toHaveProperty('payload')
      // Response returns payload as a single AJWT token object (not an array)
      // See: api/core/Core_APIware_t.js:5162 - payload is result.data["PubSub Response"].payload[0]
      // But the response sends payload directly, not as an array
      expect(response.data['PubSub Response'].payload).toBeDefined()
      expect(response.data['PubSub Response'].payload).toHaveProperty('token')
    })

    test('@fail should reject refresh with invalid session token', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/refresh`, {}, {
          headers: {
            'context': 'refresh',
            'authorization': 'Bearer invalid.session.token'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject refresh with missing session token', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/refresh`, {})
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })

  test.describe('User Update', () => {
    let testUser
    let ajwt

    test.beforeAll(async () => {
      // Note: User creation does NOT require authentication (uses hCaptcha)
      // But user update DOES require authentication (AJWT token)
      // We create a random user and login to test the full user lifecycle
      testUser = await createRandomUser()
      
      const loginResponse = await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
        data: {
          email: testUser.email,
          password: testUser.password
        }
      }, {
        headers: {
          context: 'login'
        }
      })
      
      // Login response payload is array: [sjwtContents, ajwtContents]
      const [, ajwtContents] = loginResponse.data['PubSub Response'].payload
      ajwt = ajwtContents.token
    })

    test('@success should update user profile', async () => {
      // User update requires location and update structure
      // Valid locations: 'preferences', 'media.colors', 'media.avatar', 'media.banner'
      // See: api/core/Core_APIware_t.js:1670-1776
      const updateData = {
        location: 'preferences',
        update: {
          AppConfig_Appearance_Theme: 1,
          AppConfig_Appearance_Theater: true,
          AppConfig_Accessability_AlwaysUnderlineLinks: false,
          AppConfig_Modes_DeveloperMode: false,
          AppConfig_Modes_SuggestionsMode: true,
          AppConfig_Language: 'en',
          AppConfig_Search_Bias: 'balanced',
          AppConfig_Search_Type: 'all',
          AppConfig_Search_NSFW: 'none',
          AppConfig_Search_Access: 'all',
          AppConfig_Search_PPV: 'none'
        }
      }

      const formData = buildUpdateFormData(updateData)

      const response = await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
        headers: {
          ...formData.getHeaders(),
          'authorization': `Bearer ${ajwt}`,
          'context': 'user' // Required: determines which schema to update
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
    })

    test('@fail should reject update without authentication', async () => {
      try {
        const updateData = {
          bio: 'Unauthorized update attempt'
        }
        const formData = buildUpdateFormData(updateData)
        await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
          headers: formData.getHeaders(),
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        // preventMissingAuthToken returns 403, not 401
        expect(error.response.status).toBe(403)
      }
    })

    test('@fail should reject update with invalid token', async () => {
      try {
        const updateData = {
          bio: 'Invalid token update attempt'
        }
        const formData = buildUpdateFormData(updateData)
        await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
          headers: {
            ...formData.getHeaders(),
            'authorization': 'Bearer invalid.token.here'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })
})
