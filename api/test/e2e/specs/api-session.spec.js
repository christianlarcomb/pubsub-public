// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { createRandomUser, getMsSecureKey } from '../helpers/api-utils.js'

/**
 * Session Node E2E tests
 * Note: Session healthcheck requires ms-secure-key header (uses isTrustedSource middleware)
 */
test.describe('Session API E2E Tests', () => {
  const msSecureKey = getMsSecureKey()
  
  test.describe('Health Checks', () => {
    test('@success should return healthcheck with ms-secure-key', async () => {
      const response = await axios.get(`${NODES.SESSION.url}/api/v1/session/healthcheck/`, {
        headers: {
          'ms-secure-key': msSecureKey
        }
      })
      
      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
    })

    test('@fail should reject healthcheck without ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.SESSION.url}/api/v1/session/healthcheck/`)
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.response).toContain('trusted')
      }
    })
  })

  test.describe('Session Query', () => {
    let testUser

    test.beforeAll(async () => {
      testUser = await createRandomUser()
    })

    test('@success should query session by UUID', async () => {
      // Session API /api/v1/session/query requires context header ('suspension' or 'sessionbatch')
      // Use 'sessionbatch' to query session batch data (hash and device count)
      const response = await axios.post(`${NODES.SESSION.url}/api/v1/session/query`, {
        uuid: testUser.uuid
      }, {
        headers: {
          'ms-secure-key': msSecureKey,
          'context': 'sessionbatch' // Required: 'suspension' or 'sessionbatch'
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
      expect(response.data['PubSub Response']).toBeDefined()
    })

    test('@fail should reject query without ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.SESSION.url}/api/v1/session/query`, {
          uuid: testUser.uuid
        }, {
          headers: {
            'context': 'sessionbatch'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject query with invalid ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.SESSION.url}/api/v1/session/query`, {
          findType: 'session',
          filterBy: { uuid: testUser.uuid }
        }, {
          headers: {
            'ms-secure-key': 'invalid-key'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })
})

