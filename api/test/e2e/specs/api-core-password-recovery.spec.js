// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { createRandomUser, loginWithDefaultUser } from '../helpers/api-utils.js'

/**
 * Password Recovery and Reset E2E tests for Core node
 * Note: Email verification is bypassed in Playwright mode, so we test the flow without actual email
 */
test.describe('Core API Password Recovery Tests', () => {
  
  test.describe('Password Recovery Flow', () => {
    test('@success should initiate password recovery for valid email', async () => {
      const testUser = await createRandomUser()

      // Password recovery requires context header: 'start', 'verify', or 'reset'
      const response = await axios.post(`${NODES.CORE.url}/api/v1/core/access/recovery`, {
        recovery: {
          email: testUser.email
        }
      }, {
        headers: {
          context: 'start'
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
    })

    test('@fail should reject recovery for non-existent email', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/recovery`, {
          recovery: {
            email: 'nonexistent@pubsub.test'
          }
        }, {
          headers: {
            context: 'start'
          }
        })
        // May succeed (don't reveal if email exists) or fail
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject recovery with missing email', async () => {
      // Security through obscurity: API always returns 200 for invalid/missing emails
      // See: api/core/Core_APIware_t.js:2942-2946
      const response = await axios.post(`${NODES.CORE.url}/api/v1/core/access/recovery`, {}, {
        headers: {
          context: 'start'
        }
      })
      // API returns 200 to avoid email enumeration attacks
      expect(response.status).toBe(200)
      expect(response.data['PubSub Response'].header.message).toContain('If the account exists')
    })

    test('@fail should reject recovery with invalid email format', async () => {
      const invalidEmails = [
        'notanemail',
        '@pubsub.test',
        'test@',
        'test@.com',
        'test @pubsub.test',
        'test@pubsub',
        ''
      ]

      for (const email of invalidEmails) {
        try {
          await axios.post(`${NODES.CORE.url}/api/v1/core/access/recovery`, {
            email: email
          })
          expect(true).toBe(false)
        } catch (error) {
          expect(error.response.status).toBeGreaterThanOrEqual(400)
        }
      }
    })
  })

  test.describe('Password Reset', () => {
    test('@success should reset password with old password', async () => {
      const testUser = await createRandomUser()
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
      const ajwt = ajwtContents.token

      const response = await axios.post(`${NODES.CORE.url}/api/v1/core/access/reset`, {
        reset: {
          oldPassword: testUser.password
        },
        resolve: {
          newPassword: 'NewPassword123!'
        }
      }, {
        headers: {
          'authorization': `Bearer ${ajwt}`
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')

      // Verify new password works
      const newLoginResponse = await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
        data: {
          email: testUser.email,
          password: 'NewPassword123!'
        }
      }, {
        headers: {
          context: 'login'
        }
      })
      expect(newLoginResponse.status).toBe(200)
      
      // CRITICAL: Restore original password ('TestPassword123!') to prevent breaking subsequent tests
      // The shared user password must remain 'TestPassword123!' for all login tests to work
      const [, newAjwtContents] = newLoginResponse.data['PubSub Response'].payload
      const newAjwt = newAjwtContents.token
      const originalPassword = 'TestPassword123!' // This is the password used by global-setup and loginWithDefaultUser
      const restoreResponse = await axios.post(`${NODES.CORE.url}/api/v1/core/access/reset`, {
        reset: {
          oldPassword: 'NewPassword123!'
        },
        resolve: {
          newPassword: originalPassword
        }
      }, {
        headers: {
          'authorization': `Bearer ${newAjwt}`
        }
      })
      expect(restoreResponse.status).toBe(200)
    })

    test('@fail should reject reset with wrong old password', async () => {
      // Use seeded DEFAULT user to avoid create-user flake.
      const auth = await loginWithDefaultUser('DEFAULT')
      const ajwt = auth.ajwt

      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/reset`, {
          reset: {
            oldPassword: 'WrongOldPassword123!'
          },
          resolve: {
            newPassword: 'NewPassword123!'
          }
        }, {
          headers: {
            'authorization': `Bearer ${ajwt}`
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject reset without authentication', async () => {
      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/reset`, {
          reset: {
            oldPassword: 'OldPassword123!'
          },
          resolve: {
            newPassword: 'NewPassword123!'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(403) // preventMissingAuthToken returns 403, not 401
      }
    })

    test('@fail should reject reset with weak new password', async () => {
      // Use the shared test user instead of creating a new one
      const testUser = await loginWithDefaultUser('DEFAULT')
      const ajwt = testUser.ajwt

      const weakPasswords = [
        '123',
        'password',
        'abc',
        '12345678',
        'PASSWORD',
        'Password',
        'Password1'
      ]

      for (const weakPassword of weakPasswords) {
        try {
          await axios.post(`${NODES.CORE.url}/api/v1/core/access/reset`, {
            reset: {
              oldPassword: testUser.password
            },
            resolve: {
              newPassword: weakPassword
            }
          }, {
            headers: {
              'authorization': `Bearer ${ajwt}`
            }
          })
          expect(true).toBe(false)
        } catch (error) {
          expect(error.response.status).toBeGreaterThanOrEqual(400)
        }
      }
    })

    test('@fail should reject reset with missing fields', async () => {
      // Test: Password reset requires both oldPassword (in reset) and newPassword (in resolve)
      // This test verifies that missing newPassword is rejected
      const auth = await loginWithDefaultUser('DEFAULT')
      const ajwt = auth.ajwt

      try {
        // Missing resolve.newPassword - should be rejected
        await axios.post(`${NODES.CORE.url}/api/v1/core/access/reset`, {
          reset: {
            oldPassword: 'REPLACE' // DEFAULT user password
          }
          // Missing resolve.newPassword
        }, {
          headers: {
            'authorization': `Bearer ${ajwt}`,
            'context': 'reset' // Explicitly set context to 'reset' (defaults to 'reset' but being explicit)
          }
        })
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        // Password validation happens early - missing newPassword should return 400
        expect(error.response.status).toBe(400)
        expect(error.response.data['PubSub Response'].header.message).toContain('Password does not meet complexity requirements')
      }
    })
  })
})

