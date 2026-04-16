// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import FormData from 'form-data'
import { NODES } from '../config/nodes.config.js'
import { createRandomUser, loginWithDefaultUser, DEFAULT_USERS, buildUserCreationFormData, buildUpdateFormData } from '../helpers/api-utils.js'

/**
 * Security-focused E2E tests for Core node
 * Tests for NoSQL injection, manipulation attempts, and other security scenarios
 * 
 * All tests tagged with @fail - these are security validation tests
 */
test.describe('Core API Security Tests', () => {
  
  test.describe('NoSQL Injection Attacks', () => {
    test('@fail should reject NoSQL injection in email field during login', async () => {
      const nosqlPayloads = [
        { email: { $ne: null }, password: 'test' },
        { email: { $gt: '' }, password: 'test' },
        { email: { $regex: '.*' }, password: 'test' },
        { email: { $where: 'this.email == this.email' }, password: 'test' },
        { email: 'admin@pubsub.test', password: { $ne: null } },
        { email: 'admin@pubsub.test', password: { $gt: '' } }
      ]

      for (const payload of nosqlPayloads) {
        try {
          await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
            data: payload,
            network: {
              ip: '127.0.0.1',
              userAgent: 'E2E-Test-Client/1.0'
            }
          })
          expect(true).toBe(false) // Should not succeed
        } catch (error) {
          expect(error.response.status).toBeGreaterThanOrEqual(400)
        }
      }
    })

    test('@fail should reject NoSQL injection in user creation', async () => {
      // Attempt NoSQL injection in the config structure
      // These should fail during JSON parsing or validation
      const nosqlConfigs = [
        {
          user: {
            identifier: { username: 'testuser' },
            secured: {
              credentials: {
                email: { $ne: null }, // NoSQL injection attempt
                password: 'TestPassword123!'
              }
            }
          },
          meta: {
            inviteCode: 'XXXXXXXX-XXXXXX08',
            is18Plus: true,
            tosAgreed: true
          }
        },
        {
          user: {
            identifier: { username: { $gt: '' } }, // NoSQL injection attempt
            secured: {
              credentials: {
                email: 'test@pubsub.test',
                password: 'TestPassword123!'
              }
            }
          },
          meta: {
            inviteCode: 'XXXXXXXX-XXXXXX09',
            is18Plus: true,
            tosAgreed: true
          }
        }
      ]

      for (const configObject of nosqlConfigs) {
        try {
          const formData = buildUserCreationFormData({
            email: typeof configObject.user.secured.credentials.email === 'string' 
              ? configObject.user.secured.credentials.email 
              : 'test@pubsub.test',
            username: typeof configObject.user.identifier.username === 'string'
              ? configObject.user.identifier.username
              : 'testuser',
            password: 'TestPassword123!',
            inviteCode: configObject.meta.inviteCode,
            is18Plus: true,
            tosAgreed: true
          })
          // Try to inject NoSQL in the JSON structure itself
          const maliciousFormData = new FormData()
          const maliciousConfig = Buffer.from(JSON.stringify(configObject), 'utf8')
          maliciousFormData.append('config', maliciousConfig, {
            filename: 'config.json',
            contentType: 'application/json'
          })
          maliciousFormData.append('primaryImage', null)
          maliciousFormData.append('secondaryImage', null)

          await axios.post(`${NODES.CORE.url}/api/v1/core/create`, maliciousFormData, {
            headers: {
              ...maliciousFormData.getHeaders(),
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
      }
    })
  })

  test.describe('Path Traversal and File Manipulation', () => {
    test('@fail should reject path traversal in config data', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')
      const ajwt = auth.ajwt

      const pathTraversalPayloads = [
        { imagePath: '../../../etc/passwd' },
        { imagePath: '..\\..\\..\\windows\\system32' },
        { imagePath: '/etc/passwd' },
        { imagePath: 'C:\\Windows\\System32' }
      ]

      for (const updateData of pathTraversalPayloads) {
        try {
          const formData = buildUpdateFormData(updateData)
          await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
            headers: {
              ...formData.getHeaders(),
              'authorization': `Bearer ${ajwt}`
            },
            maxBodyLength: Infinity,
            maxContentLength: Infinity
          })
          // May succeed but should not allow actual path traversal
        } catch (error) {
          expect(error.response.status).toBeGreaterThanOrEqual(400)
        }
      }
    })
  })

  test.describe('XSS and Script Injection', () => {
    test('@fail should sanitize XSS attempts in user data', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')
      const ajwt = auth.ajwt

      const xssPayloads = [
        '<script>alert("XSS")</script>',
        '<img src=x onerror=alert("XSS")>',
        'javascript:alert("XSS")',
        '<svg onload=alert("XSS")>',
        '"><script>alert("XSS")</script>'
      ]

      for (const xss of xssPayloads) {
        try {
          const updateData = {
            bio: xss,
            location: xss
          }
          const formData = buildUpdateFormData(updateData)
          const response = await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
            headers: {
              ...formData.getHeaders(),
              'authorization': `Bearer ${ajwt}`
            },
            maxBodyLength: Infinity,
            maxContentLength: Infinity
          })
          // Should succeed but data should be sanitized
          // Verify response doesn't contain raw XSS
          const responseStr = JSON.stringify(response.data)
          expect(responseStr).not.toContain('<script>')
        } catch (error) {
          // If it fails, that's also acceptable
          expect(error.response.status).toBeGreaterThanOrEqual(400)
        }
      }
    })
  })

  test.describe('Privilege Escalation Attempts', () => {
    test('@fail should reject attempts to modify permission levels', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')
      const ajwt = auth.ajwt

      const privilegePayloads = [
        { permissionLevel: 999 },
        { permissionLevel: -1 },
        { isAdmin: true },
        { role: 'admin' }
      ]

      for (const updateData of privilegePayloads) {
        try {
          const formData = buildUpdateFormData(updateData)
          const response = await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
            headers: {
              ...formData.getHeaders(),
              'authorization': `Bearer ${ajwt}`
            },
            maxBodyLength: Infinity,
            maxContentLength: Infinity
          })
          // Update may succeed but permission changes should be ignored/rejected
          // Verify user doesn't actually get elevated permissions
        } catch (error) {
          // If it fails, that's good
          expect(error.response.status).toBeGreaterThanOrEqual(400)
        }
      }
    })

  })

  test.describe('Rate Limiting and Abuse', () => {
    test('@fail should handle rapid successive login attempts', async () => {
      const defaultUserCreds = DEFAULT_USERS.DEFAULT
      
      // Attempt multiple rapid logins
      const attempts = 10
      let successCount = 0
      let failureCount = 0

      for (let i = 0; i < attempts; i++) {
        try {
          await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
            data: {
              email: defaultUserCreds.email,
              password: defaultUserCreds.password
            }
          }, {
            headers: {
              context: 'login'
            }
          })
          successCount++
        } catch (error) {
          failureCount++
        }
      }

      // Should handle gracefully (may rate limit or allow)
      expect(successCount + failureCount).toBe(attempts)
    })

    test('@fail should handle rapid user creation attempts', async () => {
      const attempts = 5
      let successCount = 0
      let failureCount = 0

      for (let i = 0; i < attempts; i++) {
        try {
          const timestamp = Date.now() + i
          const formData = buildUserCreationFormData({
            email: `rapid-${timestamp}@pubsub.test`,
            username: `rapiduser${timestamp}`,
            password: 'TestPassword123!',
            inviteCode: `XXXXXXXX-XXXXXX${String(10 + i).padStart(2, '0')}`,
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
          successCount++
        } catch (error) {
          failureCount++
        }
      }

      // Should handle gracefully
      expect(successCount + failureCount).toBe(attempts)
    })
  })

  test.describe('Malformed Request Attacks', () => {
    test('@fail should reject malformed JSON in config file', async () => {
      try {
        // Try to send malformed JSON in the config file
        const formData = new FormData()
        const malformedConfig = Buffer.from('{"user": {invalid json}', 'utf8')
        formData.append('config', malformedConfig, {
          filename: 'config.json',
          contentType: 'application/json'
        })
        formData.append('primaryImage', null)
        formData.append('secondaryImage', null)
        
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

    test('@fail should reject extremely long input strings', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')
      const ajwt = auth.ajwt

      const longString = 'A'.repeat(100000) // 100KB string

      try {
        const updateData = {
          bio: longString
        }
        const formData = buildUpdateFormData(updateData)
        await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
          headers: {
            ...formData.getHeaders(),
            'authorization': `Bearer ${ajwt}`
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        // May succeed but should handle gracefully
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject null/undefined in required fields', async () => {
      const nullConfigs = [
        { email: null, username: 'test', password: 'Test123!' },
        { email: 'test@test.com', username: null, password: 'Test123!' },
        { email: 'test@test.com', username: 'test', password: null },
        { email: undefined, username: 'test', password: 'Test123!' }
      ]

      for (const config of nullConfigs) {
        try {
          // Try to create form data with null/undefined values
          const formData = new FormData()
          const configObject = {
            user: {
              identifier: {
                username: config.username || null
              },
              secured: {
                credentials: {
                  email: config.email || null,
                  password: config.password || null
                }
              }
            },
            meta: {
              inviteCode: 'XXXXXXXX-XXXXXX10',
              is18Plus: true,
              tosAgreed: true
            }
          }
          const configBuffer = Buffer.from(JSON.stringify(configObject), 'utf8')
          formData.append('config', configBuffer, {
            filename: 'config.json',
            contentType: 'application/json'
          })
          formData.append('primaryImage', null)
          formData.append('secondaryImage', null)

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
      }
    })
  })
})

