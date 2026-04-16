// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { getMsSecureKey } from '../helpers/api-utils.js'

/**
 * Crypto Node E2E tests
 * Note: Crypto is an internal node and requires ms-secure-key header for ALL endpoints
 */
test.describe('Crypto API E2E Tests', () => {
  const msSecureKey = getMsSecureKey()
  
  test.describe('Health Checks', () => {
    test('@success should return healthcheck with ms-secure-key', async () => {
      const response = await axios.get(`${NODES.CRYPTO.url}/api/v1/crypto/healthcheck`, {
        headers: {
          'ms-secure-key': msSecureKey
        }
      })
      
      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
    })

    test('@fail should reject healthcheck without ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.CRYPTO.url}/api/v1/crypto/healthcheck`)
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.response).toContain('trusted')
      }
    })

    test('@fail should reject healthcheck with incorrect ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.CRYPTO.url}/api/v1/crypto/healthcheck`, {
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

  test.describe('JWT Generation', () => {

    test('@success should generate JWT tokens', async () => {
      const response = await axios.post(`${NODES.CRYPTO.url}/api/v1/crypto/generate`, {
        context: 'jwts',
        ids: {
          uuid: '1234567890123456789',
          suid: '9876543210987654321'
        },
        typesRequested: {
          sjwt: true,
          ajwt: true
        }
      }, {
        headers: {
          'ms-secure-key': msSecureKey,
          'context': 'jwts'
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      expect(response.data['PubSub Response']).toHaveProperty('payload')
    })

    test('@fail should reject JWT generation without ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.CRYPTO.url}/api/v1/crypto/generate`, {
          context: 'jwts',
          typesRequested: { ajwt: true }
        }, {
          headers: {
            'context': 'jwts'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject JWT generation with incorrect ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.CRYPTO.url}/api/v1/crypto/generate`, {
          context: 'jwts',
          typesRequested: { ajwt: true }
        }, {
          headers: {
            'ms-secure-key': 'invalid-key-value',
            'context': 'jwts'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.status).toBe('Error')
      }
    })
  })

  test.describe('Snowflake ID Generation', () => {

    test('@success should generate snowflake ID', async () => {
      const response = await axios.post(`${NODES.CRYPTO.url}/api/v1/crypto/generate`, {
        context: 'snowflake'
      }, {
        headers: {
          'ms-secure-key': msSecureKey,
          'context': 'snowflake'
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      expect(response.data['PubSub Response']).toHaveProperty('payload')
    })
  })

  test.describe('AES Encryption/Decryption', () => {

    test('@success should encrypt and decrypt data with AES', async () => {
      const plaintext = 'This is a test message'

      // Encrypt - Crypto expects array in body and context in header
      const encryptResponse = await axios.post(`${NODES.CRYPTO.url}/api/v1/crypto/encrypt`, {
        array: [plaintext]
      }, {
        headers: {
          'ms-secure-key': msSecureKey,
          'context': 'aes' // Required: 'aes', 'sha256', or 'bcrypt'
        }
      })

      expect(encryptResponse.status).toBe(200)
      expect(encryptResponse.data).toHaveProperty('PubSub Response')
      const encrypted = encryptResponse.data['PubSub Response'].payload[0]

      // Decrypt - Crypto expects array in body and context in header
      const decryptResponse = await axios.post(`${NODES.CRYPTO.url}/api/v1/crypto/decrypt`, {
        array: [encrypted]
      }, {
        headers: {
          'ms-secure-key': msSecureKey,
          'context': 'aes' // Required: 'aes'
        }
      })

      expect(decryptResponse.status).toBe(200)
      expect(decryptResponse.data['PubSub Response'].payload[0]).toBe(plaintext)
    })
  })
})

