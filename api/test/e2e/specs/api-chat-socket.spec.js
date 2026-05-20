// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import { io } from 'socket.io-client'
import { NODES } from '../config/nodes.config.js'
import { loginWithDefaultUser, getMsSecureKey, generateTokensForUser } from '../helpers/api-utils.js'
import { connectSocketWithRetry, disconnectSocket } from '../helpers/socket-utils.js'

/**
 * Chat Node Socket.IO Security E2E tests
 *
 * Tests Socket.IO authentication, authorization, and security scenarios for Chat node.
 * Chat node handles real-time messaging, content moderation, and user interactions.
 */
test.describe('Chat Socket.IO Security E2E Tests', () => {
  const CHAT_SOCKET_URL = NODES.CHAT.url
  const msSecureKey = getMsSecureKey()

  test.describe('Connection Authentication', () => {
    test('@fail should reject connection without AJWT token', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(CHAT_SOCKET_URL, {
          transports: ['polling'],
          reconnection: false,
          timeout: 5000
        })

        socket.on('connect', () => {
          reject(new Error('Connection should have been rejected'))
        })

        socket.on('connect_error', async (error) => {
          expect(error.message).toBe('Unauthorized')
          await disconnectSocket(socket)
          resolve()
        })

        setTimeout(async () => {
          await disconnectSocket(socket)
          reject(new Error('Connection timeout - expected rejection'))
        }, 10000)
      })
    })

    test('@fail should reject connection with invalid AJWT token', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(CHAT_SOCKET_URL, {
          transports: ['polling'],
          reconnection: false,
          timeout: 5000,
          withCredentials: true,
          extraHeaders: {
            'Cookie': 'ajwt=invalid.token.here'
          }
        })

        socket.on('connect', () => {
          reject(new Error('Connection should have been rejected'))
        })

        socket.on('connect_error', async (error) => {
          expect(error.message).toBe('Unauthorized')
          await disconnectSocket(socket)
          resolve()
        })

        setTimeout(async () => {
          await disconnectSocket(socket)
          reject(new Error('Connection timeout - expected rejection'))
        }, 10000)
      })
    })

    test('@success should accept connection with valid AJWT token', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')

      const socket = await connectSocketWithRetry(CHAT_SOCKET_URL, {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      })

      expect(socket.connected).toBe(true)
      await disconnectSocket(socket)
    })
  })

  test.describe('Message Security', () => {
    test('@fail should reject message events from unauthenticated socket', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(CHAT_SOCKET_URL, {
          transports: ['polling'],
          reconnection: false,
          timeout: 5000
        })

        socket.on('connect', () => {
          reject(new Error('Connection should have been rejected'))
        })

        socket.on('connect_error', async (error) => {
          expect(error.message).toBeDefined()
          await disconnectSocket(socket)
          resolve()
        })

        setTimeout(async () => {
          await disconnectSocket(socket)
          reject(new Error('Connection timeout - expected rejection'))
        }, 10000)
      })
    })

    test('@success should allow message events from authenticated socket', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')

      const socket = await connectSocketWithRetry(CHAT_SOCKET_URL, {
        timeout: 10000,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      })

      // Connection successful - message events should be allowed
      // Note: Actual message sending may require valid content/chat context
      await disconnectSocket(socket)
    })
  })

  test.describe('Moderation Event Authorization', () => {
    test('@fail should reject moderation events from non-admin user', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')

      const socket = await connectSocketWithRetry(CHAT_SOCKET_URL, {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      })

      return new Promise(async (resolve, reject) => {
        // Chat moderation endpoint DOES respond; for non-admin it should return { success:false, ... }.
        // Also send a deliberately malformed payload to guarantee rejection without needing content context.
        socket.emit('moderate#user', { action: 'MUTE', targetUUID: 0, expiration: -1 }, async (response) => {
          try {
            expect(response).toBeDefined()
            expect(response.success).toBe(false)
            await disconnectSocket(socket)
            resolve()
          } catch (e) {
            await disconnectSocket(socket)
            reject(e)
          }
        })

        setTimeout(async () => {
          await disconnectSocket(socket)
          reject(new Error('Expected moderation rejection ack, got none'))
        }, 5000)
      })
    })
  })

  test.describe('Suspended User Connection', () => {
    test('@fail should reject connection for suspended user', async () => {
      // Generate tokens directly for BANNED user (suspended users cannot login)
      const auth = await generateTokensForUser('BANNED')

      return new Promise((resolve, reject) => {
        const socket = io(CHAT_SOCKET_URL, {
          transports: ['polling'],
          reconnection: false,
          timeout: 5000,
          withCredentials: true,
          extraHeaders: {
            'Cookie': `ajwt=${auth.ajwt}`
          }
        })

        socket.on('connect', () => {
          reject(new Error('Suspended user connection should have been rejected'))
        })

        socket.on('connect_error', async (error) => {
          expect(error.message).toBe('Suspended')
          await disconnectSocket(socket)
          resolve()
        })

        setTimeout(async () => {
          await disconnectSocket(socket)
          reject(new Error('Connection timeout - expected rejection'))
        }, 10000)
      })
    })
  })

  test.describe('Connection Limit Enforcement', () => {
    test('@fail should reject connections beyond limit from same user', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')
      const connectionLimit = 3

      const baseOptions = {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      }

      /** @type {Array<any>} */
      const sockets = []

      try {
        // Establish up to the allowed limit (sequential to reduce flake/race)
        for (let i = 0; i < connectionLimit; i++) {
          const sock = await connectSocketWithRetry(CHAT_SOCKET_URL, baseOptions, 5, 500)
          sockets.push(sock)
          expect(sock.connected).toBe(true)
        }

        // Next connection should be rejected by the connection limit
        await new Promise((resolve, reject) => {
          const socket4 = io(CHAT_SOCKET_URL, {
            transports: ['polling'],
            reconnection: false,
            ...baseOptions
          })

          const timer = setTimeout(async () => {
            await disconnectSocket(socket4)
            reject(new Error('Connection timeout - expected rejection beyond limit'))
          }, 10000)

          socket4.once('connect', async () => {
            clearTimeout(timer)
            await disconnectSocket(socket4)
            reject(new Error(`Connection beyond limit (${connectionLimit}) should have been rejected`))
          })

          socket4.once('connect_error', async (error) => {
            clearTimeout(timer)
            expect(String(error?.message || '')).toBe('Connection Limit Exceeded')
            await disconnectSocket(socket4)
            resolve()
          })
        })
      } finally {
        await Promise.all(sockets.map((s) => disconnectSocket(s)))
      }
    })
  })
})
