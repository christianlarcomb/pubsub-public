// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { createRandomUser, getMsSecureKey } from '../helpers/api-utils.js'

/**
 * MDBIN Node E2E tests
 * Note: MDBIN is an internal node and requires ms-secure-key header for ALL endpoints
 */
test.describe('MDBIN API E2E Tests', () => {
  const msSecureKey = getMsSecureKey()
  
  test.describe('Health Checks', () => {
    test('@success should return healthcheck with ms-secure-key', async () => {
      const response = await axios.get(`${NODES.MDBIN.url}/api/v1/mdbin/healthcheck`, {
        headers: {
          'ms-secure-key': msSecureKey
        }
      })
      
      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
    })

    test('@fail should reject healthcheck without ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.MDBIN.url}/api/v1/mdbin/healthcheck`)
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.response).toContain('trusted')
      }
    })

    test('@fail should reject healthcheck with incorrect ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.MDBIN.url}/api/v1/mdbin/healthcheck`, {
          headers: {
            'ms-secure-key': 'invalid-key-value'
          }
        })
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.status).toBe('Error')
        expect(error.response.data['PubSub Response'].header.response).toContain('trusted')
      }
    })
  })

  test.describe('MDBIN Query', () => {
    let testUser

    test.beforeAll(async () => {
      testUser = await createRandomUser()
    })

    test('@success should query user document', async () => {
      // MDBIN query requires findType ('one', 'multi', 'id'), queryDepth ('unsecured' or 'secured'), and context header
      // filterBy must use _id (MongoDB primary key), not uuid
      const response = await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/query`, {
        findType: 'one', // Required: 'one', 'multi', or 'id' (not 'user')
        queryDepth: 'unsecured', // Required: 'unsecured' or 'secured'
        filterBy: { _id: testUser.uuid } // Use _id (MongoDB primary key), not uuid
      }, {
        headers: {
          'ms-secure-key': msSecureKey,
          'context': 'user' // Required: determines which schema to use
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
      expect(response.data['PubSub Response']).toBeDefined()
    })

    test('@fail should reject query without ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/query`, {
          findType: 'one',
          queryDepth: 'unsecured',
          filterBy: { _id: testUser.uuid } // Use _id (MongoDB primary key)
        }, {
          headers: {
            'context': 'user'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject query with incorrect ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/query`, {
          findType: 'one',
          queryDepth: 'unsecured',
          filterBy: { _id: testUser.uuid } // Use _id (MongoDB primary key)
        }, {
          headers: {
            'ms-secure-key': 'invalid-key-value',
            'context': 'user'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.status).toBe('Error')
      }
    })

    test('@fail should reject query with invalid findType', async () => {
      try {
        await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/query`, {
          findType: 'invalidType',
          queryDepth: 'unsecured',
          filterBy: { _id: testUser.uuid } // Use _id (MongoDB primary key)
        }, {
          headers: {
            'ms-secure-key': msSecureKey,
            'context': 'user'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })
})

