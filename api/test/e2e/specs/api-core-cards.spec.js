// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { getAuthToken, loginWithDefaultUser, buildCardFormData, buildUpdateFormData } from '../helpers/api-utils.js'

/**
 * Card Creation and Management E2E tests for Core node
 * 
 * Note: Card operations require authentication (AJWT token).
 * We use default users from the database for authentication.
 * Account creation does NOT require authentication (uses hCaptcha).
 */
test.describe('Core API Card Tests', () => {
  
  test.describe('Card Creation', () => {
    let ajwt
    let defaultUser

    test.beforeAll(async () => {
      // Login with default user to get authentication token
      // Card creation requires AJWT token
      defaultUser = await loginWithDefaultUser('DEFAULT')
      ajwt = defaultUser.ajwt
    })

    test('@success should create a card', async () => {
      const cardData = {
        card: {
          content: {
            text: {
              title: 'Test Card',
              description: 'This is a test card'
            },
            media: {
              colors: {
                primaryColorHex: '#2A2DEE'
              }
            }
          },
          preferences: {
            content: {
              accessLevel: 0,
              language: 'en',
              visibility: 'public',
              type: 'chat',
              duration: 24,
              capacity: {
                max: 2,
                overflow: 'block'
              },
              chat: {
                access: 'open',
                mode: 'normal',
                slowSeconds: 0,
                followerAgeHours: 0
              },
              safety: {
                isNSFW: false,
                automodLevel: 'minimum',
                linkPolicy: 'all'
              },
              monetization: {
                tips: { enabled: false },
                subscriptions: { enabled: false },
                payPerView: { enabled: false, cost: 150 }, // Minimum cost is 1, but client uses 150 as minimum when enabled
                isSponsored: false
              },
              vod: {
                who: 'self'
              }
            }
          }
        }
      }

      const formData = buildCardFormData(cardData)

      let response
      try {
        response = await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'authorization': `Bearer ${ajwt}`,
            'context': 'card'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
      } catch (error) {
        console.error('Card creation error response:', JSON.stringify(error.response?.data, null, 2))
        throw error
      }

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      expect(response.data['PubSub Response']).toHaveProperty('payload')
      expect(response.data['PubSub Response'].payload).toHaveProperty('card')
      expect(response.data['PubSub Response'].payload.card).toHaveProperty('secured')
      expect(response.data['PubSub Response'].payload.card.secured).toHaveProperty('snowflakeID')
    })

    test('@fail should reject card creation without authentication', async () => {
      const cardData = {
        title: 'Unauthorized Card',
        accessLevel: 0
      }

      const formData = buildCardFormData(cardData)

      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'context': 'card'
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(403) // Core uses 403 for missing authentication
      }
    })

    test('@fail should reject card creation with invalid access level', async () => {
      const invalidAccessLevels = [-1, 999, 'invalid', null, undefined]

      for (const accessLevel of invalidAccessLevels) {
        try {
          const cardData = {
            title: 'Test Card',
            accessLevel: accessLevel
          }
          const formData = buildCardFormData(cardData)
          await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
            headers: {
              ...formData.getHeaders(),
              'authorization': `Bearer ${ajwt}`,
              'context': 'card'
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

    test('@fail should reject card creation with missing required fields', async () => {
      try {
        const cardData = {
          // Missing title
          accessLevel: 0
        }
        const formData = buildCardFormData(cardData)
        await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'authorization': `Bearer ${ajwt}`,
            'context': 'card'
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

  test.describe('Card Update', () => {
    let ajwt
    let testCard
    let defaultUser

    test.beforeAll(async () => {
      // Login with default user to get authentication token
      defaultUser = await loginWithDefaultUser('DEFAULT')
      ajwt = defaultUser.ajwt

      // Create a test card using the exact structure from the successful card creation test
      const cardData = {
        card: {
          content: {
            text: {
              title: 'Update Test Card',
              description: 'Card for update testing'
            },
            media: {
              colors: {
                primaryColorHex: '#2A2DEE'
              }
            }
          },
          preferences: {
            content: {
              accessLevel: 0,
              language: 'en',
              visibility: 'public',
              type: 'chat',
              duration: 24,
              capacity: {
                max: 2,
                overflow: 'block'
              },
              chat: {
                access: 'open',
                mode: 'normal',
                slowSeconds: 0,
                followerAgeHours: 0
              },
              safety: {
                isNSFW: false,
                automodLevel: 'minimum',
                linkPolicy: 'all'
              },
              monetization: {
                tips: { enabled: false },
                subscriptions: { enabled: false },
                payPerView: { enabled: false, cost: 150 },
                isSponsored: false
              },
              vod: {
                who: 'self'
              }
            }
          }
        }
      }
      const formData = buildCardFormData(cardData)
      const createResponse = await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
        headers: {
          ...formData.getHeaders(),
          'authorization': `Bearer ${ajwt}`,
          'context': 'card'
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity
      })
      testCard = createResponse.data['PubSub Response'].payload.card
    })

    test('@fail should reject card update (cards are immutable)', async () => {
      // Cards are immutable - only user documents can be updated
      // preventNonUserDocumentUpdating middleware (line 3842-3866) rejects non-user contexts with 400
      // Structure doesn't matter - it's rejected BEFORE parsing
      const updateData = {
        location: 'preferences',
        update: {
          title: 'Updated Card Title'
        }
      }

      const formData = buildUpdateFormData(updateData)

      try {
        await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
          headers: {
            ...formData.getHeaders(),
            'authorization': `Bearer ${ajwt}`,
            'context': 'card' // preventNonUserDocumentUpdating checks this and returns 400
          },
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        // Expected: preventNonUserDocumentUpdating returns 400 with "Document update requested with non-user context."
        // This middleware runs BEFORE parsing, so structure doesn't matter - it's rejected immediately
        expect(error.response.status).toBe(400)
        // Check for the exact message from preventNonUserDocumentUpdating middleware (line 3842-3866)
        const errorMessage = error.response.data['PubSub Response']?.headers?.message || error.response.data['PubSub Response']?.header?.message || ''
        // The middleware returns: "Document update requested with non-user context."
        expect(errorMessage).toContain('non-user context')
      }
    })

    test('@fail should reject card update without authentication', async () => {
      try {
        const updateData = {
          title: 'Unauthorized Update'
        }
        const formData = buildUpdateFormData(updateData)
        await axios.post(`${NODES.CORE.url}/api/v1/core/update`, formData, {
          headers: formData.getHeaders(),
          maxBodyLength: Infinity,
          maxContentLength: Infinity
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(403) // Core uses 403 for missing authentication
      }
    })
  })
})

