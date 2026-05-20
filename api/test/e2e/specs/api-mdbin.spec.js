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

  test.describe('Durable Message Persistence', () => {
    const getRecoveryPayload = async () => {
      const response = await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/messages/recover`, {
        limit: 1000
      }, {
        headers: {
          'ms-secure-key': msSecureKey
        }
      })

      expect(response.status).toBe(200)
      return response.data['PubSub Response'].data
    }

    test('@success should persist bursty public chat events for recovery', async () => {
      const stamp = Date.now()
      const contentId = `e2e-content-${stamp}`
      const ops = Array.from({ length: 50 }, (_, index) => {
        const messageId = `e2e-message-${stamp}-${index}`
        return {
          model: 'ChatMessageEvent',
          op: 'updateOne',
          filter: { contentId, messageId },
          update: {
            $setOnInsert: {
              _id: `${contentId}:${messageId}`,
              contentId,
              messageId,
              createdEpoch: stamp + index
            },
            $set: {
              eventType: 'created',
              message: {
                _id: messageId,
                meta: { postedEpoch: stamp + index, poster: { uuid: 'e2e-user', suid: 'e2e-session' } },
                contents: { text: `burst-${index}` }
              },
              updatedEpoch: stamp + index
            }
          },
          options: { upsert: true }
        }
      })

      const writeResponse = await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/update-bulk`, { ops }, {
        headers: { 'ms-secure-key': msSecureKey }
      })

      expect(writeResponse.status).toBe(200)

      const recovered = await getRecoveryPayload()
      const recoveredBurst = recovered.chatEvents.filter(eventRef => eventRef.contentId === contentId)
      expect(recoveredBurst.length).toBe(50)
    })

    test('@success should recover encrypted DM envelopes without plaintext', async () => {
      const stamp = Date.now()
      const threadId = `e2e-left-${stamp}:e2e-right-${stamp}`
      const messageId = `e2e-dm-${stamp}`
      const forbiddenText = 'plaintext must not be persisted'

      await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/update-bulk`, {
        ops: [{
          model: 'DmMessageEvent',
          op: 'updateOne',
          filter: { threadId, messageId },
          update: {
            $setOnInsert: {
              _id: `${threadId}:${messageId}`,
              threadId,
              messageId,
              createdEpoch: stamp
            },
            $set: {
              eventType: 'created',
              participantIds: [`e2e-left-${stamp}`, `e2e-right-${stamp}`],
              message: {
                _id: messageId,
                meta: { postedEpoch: stamp, poster: { uuid: `e2e-left-${stamp}` } },
                contents: {
                  encrypted: {
                    protocol: 'signal',
                    version: 1,
                    ciphertext: Buffer.from(forbiddenText).toString('base64'),
                    messageType: 3,
                    senderDeviceId: 1,
                    recipientDeviceId: 1
                  }
                }
              },
              updatedEpoch: stamp
            }
          },
          options: { upsert: true }
        }]
      }, {
        headers: { 'ms-secure-key': msSecureKey }
      })

      const recovered = await getRecoveryPayload()
      const recoveredMessage = recovered.dmEvents.find(eventRef => eventRef.threadId === threadId && eventRef.messageId === messageId)

      expect(recoveredMessage).toBeDefined()
      expect(JSON.stringify(recoveredMessage)).not.toContain(forbiddenText)
      expect(recoveredMessage.message.contents.encrypted.ciphertext).toBeDefined()
    })

    test('@success should preserve delete tombstones during recovery', async () => {
      const stamp = Date.now()
      const contentId = `e2e-delete-content-${stamp}`
      const messageId = `e2e-delete-message-${stamp}`

      await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/update-bulk`, {
        ops: [{
          model: 'ChatMessageEvent',
          op: 'updateOne',
          filter: { contentId, messageId },
          update: {
            $setOnInsert: { _id: `${contentId}:${messageId}`, contentId, messageId, createdEpoch: stamp },
            $set: {
              eventType: 'created',
              message: {
                _id: messageId,
                meta: { postedEpoch: stamp, poster: { uuid: 'e2e-user' } },
                contents: { text: 'will be deleted' }
              },
              updatedEpoch: stamp
            }
          },
          options: { upsert: true }
        }, {
          model: 'ChatMessageEvent',
          op: 'updateOne',
          filter: { contentId, messageId },
          update: {
            $set: {
              eventType: 'deleted',
              deletedEpoch: stamp + 1,
              log: { action: 'DELETE MESSAGE', target: { muid: messageId } },
              updatedEpoch: stamp + 1
            }
          },
          options: { upsert: true }
        }]
      }, {
        headers: { 'ms-secure-key': msSecureKey }
      })

      const recovered = await getRecoveryPayload()
      const tombstone = recovered.chatEvents.find(eventRef => eventRef.contentId === contentId && eventRef.messageId === messageId)

      expect(tombstone).toBeDefined()
      expect(tombstone.eventType).toBe('deleted')
      expect(tombstone.deletedEpoch).toBe(stamp + 1)
    })
  })
})

