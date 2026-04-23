// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import axios from 'axios'
import { NODES } from '../config/nodes.config.js'
import { getMsSecureKey } from '../helpers/api-utils.js'

/**
 * PayIn Node E2E tests
 * Note: PayIn is an internal node and requires ms-secure-key header for ALL endpoints
 */
test.describe('PayIn API E2E Tests', () => {
  const msSecureKey = getMsSecureKey()
  
  test.describe('Authentication', () => {
    test('@fail should reject purchase request without ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.PAYIN.url}/api/v1/payin/stripe/purchase`, {
          action: 'test',
          ids: { uuid: '1234567890123456789', suid: '9876543210987654321' }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBeGreaterThanOrEqual(400)
      }
    })

    test('@fail should reject purchase request with incorrect ms-secure-key', async () => {
      try {
        await axios.post(`${NODES.PAYIN.url}/api/v1/payin/stripe/purchase`, {
          action: 'test',
          ids: { uuid: '1234567890123456789', suid: '9876543210987654321' }
        }, {
          headers: { 'ms-secure-key': 'invalid-key-value' }
        })
        expect(true).toBe(false)
      } catch (error) {
        expect(error.response.status).toBe(401)
        // PayIn uses isTrustedSource which returns { error: 'unauthorized' } or PubSub Response format
        expect(error.response.data.error === 'unauthorized' || 
               error.response.data['PubSub Response']?.header?.status === 'Error').toBe(true)
      }
    })
  })
})
