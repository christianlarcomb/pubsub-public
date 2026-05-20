// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { getMsSecureKey } from '../helpers/api-utils.js'

/**
 * CDN Node E2E tests
 * Note: CDN is an internal node and requires ms-secure-key header for ALL endpoints
 */
test.describe('CDN API E2E Tests', () => {
  const msSecureKey = getMsSecureKey()
  
  test.describe('Health Checks', () => {
    test('@success should return healthcheck with ms-secure-key', async () => {
      const response = await axios.get(`${NODES.CDN.url}/api/v1/cdn/healthcheck`, {
        headers: { 'ms-secure-key': msSecureKey }
      })
      expect(response.status).toBe(200)
      expect(response.data).toBeDefined()
    })

    test('@fail should reject healthcheck without ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.CDN.url}/api/v1/cdn/healthcheck/`)
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(
          error.response.data.error === 'unauthorized' ||
          error.response.data['PubSub Response']?.header?.status === 'Error'
        ).toBe(true)
      }
    })

    test('@fail should reject healthcheck with incorrect ms-secure-key', async () => {
      try {
        await axios.get(`${NODES.CDN.url}/api/v1/cdn/healthcheck/`, {
          headers: { 'ms-secure-key': 'invalid-key-value' }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(401)
        expect(
          error.response.data.error === 'unauthorized' ||
          error.response.data['PubSub Response']?.header?.status === 'Error'
        ).toBe(true)
      }
    })
  })
})
