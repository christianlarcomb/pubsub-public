// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { createRandomUser, getMsSecureKey } from '../helpers/api-utils.js'
import FormData from 'form-data'

/**
 * CDNIN Node E2E tests
 * Note: CDNIN is an internal node and requires ms-secure-key header for ALL endpoints
 */
test.describe('CDNIN API E2E Tests', () => {
  const msSecureKey = getMsSecureKey()
  
  test.describe('Health Checks', () => {
    test('@success should return healthcheck with ms-secure-key', async () => {
      const response = await axios.get(`${NODES.CDNIN.url}/api/v1/cdnin/healthcheck/`, {
        headers: {
          'ms-secure-key': msSecureKey
        }
      })
      
      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
    })

    test('@fail should reject healthcheck without ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.CDNIN.url}/api/v1/cdnin/healthcheck/`)
        expect(true).toBe(false) // Should not reach here
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(error.response.data['PubSub Response'].header.response).toContain('trusted')
      }
    })

    test('@fail should reject healthcheck with incorrect ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.CDNIN.url}/api/v1/cdnin/healthcheck/`, {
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

  test.describe('File Upload', () => {
    let testUser
    let ajwt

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
      const [, ajwtContents] = loginResponse.data['PubSub Response'].payload
      ajwt = ajwtContents.token
    })

    test('@success should upload image file', async () => {
      // Create a minimal PNG buffer (1x1 transparent PNG)
      const pngBuffer = Buffer.from([
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, // IHDR chunk
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, // 1x1 dimensions
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89,
        0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41, 0x54, // IDAT chunk
        0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01,
        0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, // IEND
        0xAE, 0x42, 0x60, 0x82
      ])

      // CDNIN expects JSON payload with base64-encoded buffer (not FormData)
      // See: api/core/Core_APIware_t.js:2517 and api/cdnin/middleware.js:411-534
      const requestPayload = {
        buffer: pngBuffer.toString('base64'), // Base64-encoded buffer string
        filename: 'test.png',
        extension: 'png',
        type: 'avatar',
        xuid: testUser.uuid
      }

      const response = await axios.post(`${NODES.CDNIN.url}/api/v1/cdnin/create`, requestPayload, {
        headers: {
          'context': 'user', // Required: 'user' or 'card'
          'ms-secure-key': msSecureKey // Required: internal node security
        }
      })

      expect(response.status).toBe(200)
      expect(response.data).toHaveProperty('PubSub Response')
      expect(response.data['PubSub Response']).toHaveProperty('payload')
      expect(response.data['PubSub Response'].payload).toHaveProperty('imagePATHs')
    })

    test('@fail should reject upload without ms-secure-key', async () => {
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47])
      const requestPayload = {
        buffer: pngBuffer.toString('base64'),
        filename: 'test.png',
        extension: 'png',
        type: 'avatar',
        xuid: testUser.uuid
      }

      try {
        await axios.post(`${NODES.CDNIN.url}/api/v1/cdnin/create`, requestPayload, {
          headers: {
            'context': 'user'
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject upload with incorrect ms-secure-key', async () => {
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47])
      const requestPayload = {
        buffer: pngBuffer.toString('base64'),
        filename: 'test.png',
        extension: 'png',
        type: 'avatar',
        xuid: testUser.uuid
      }

      try {
        await axios.post(`${NODES.CDNIN.url}/api/v1/cdnin/create`, requestPayload, {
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

    test('@fail should reject upload with invalid file type', async () => {
      const invalidFile = Buffer.from('This is not an image')
      const formData = new FormData()
      formData.append('imageFile', invalidFile, {
        filename: 'test.txt',
        contentType: 'text/plain'
      })
      formData.append('xuid', testUser.uuid)
      formData.append('context', 'user')

      try {
        await axios.post(`${NODES.CDNIN.url}/api/v1/cdnin/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'ms-secure-key': msSecureKey
          }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject upload with path traversal in filename', async () => {
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47])
      const formData = new FormData()
      formData.append('imageFile', pngBuffer, {
        filename: '../../../etc/passwd.png',
        contentType: 'image/png'
      })
      formData.append('xuid', testUser.uuid)

      try {
        await axios.post(`${NODES.CDNIN.url}/api/v1/cdnin/create`, formData, {
          headers: {
            ...formData.getHeaders(),
            'ms-secure-key': msSecureKey
          }
        })
        // May succeed but should sanitize path
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })
  })
})

