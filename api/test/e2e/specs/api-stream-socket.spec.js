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
 * Stream Node Socket.IO Security E2E tests
 *
 * Tests Socket.IO authentication, authorization, and security scenarios for Stream node.
 * Stream node handles WebRTC streaming, voice communication, and real-time media.
 */
test.describe('Stream Socket.IO Security E2E Tests', () => {
  const STREAM_SOCKET_URL = NODES.STREAM.url
  const msSecureKey = getMsSecureKey()

  test.describe('Connection Authentication', () => {
    test('@fail should reject connection without AJWT token', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(STREAM_SOCKET_URL, {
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
        const socket = io(STREAM_SOCKET_URL, {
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

      const socket = await connectSocketWithRetry(STREAM_SOCKET_URL, {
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

  test.describe('Stream Event Security', () => {
    test('@fail should reject stream events from unauthenticated socket', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(STREAM_SOCKET_URL, {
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

    test('@success should allow stream events from authenticated socket', async () => {
      const auth = await loginWithDefaultUser('DEFAULT')

      const socket = await connectSocketWithRetry(STREAM_SOCKET_URL, {
        timeout: 10000,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      })

      // Connection successful - stream events should be allowed
      // Note: Actual stream operations may require valid content/content context
      await disconnectSocket(socket)
    })
  })

  test.describe('Suspended User Connection', () => {
    test('@fail should reject connection for suspended user', async () => {
      // Generate tokens directly for BANNED user (suspended users cannot login)
      const auth = await generateTokensForUser('BANNED')

      return new Promise((resolve, reject) => {
        const socket = io(STREAM_SOCKET_URL, {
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

  test.describe('Resource Limits', () => {
    test('@success should handle multiple connections gracefully', async () => {
      const auth1 = await loginWithDefaultUser('DEFAULT')
      const auth2 = await loginWithDefaultUser('MOD')

      const socket1 = await connectSocketWithRetry(STREAM_SOCKET_URL, {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth1.ajwt}`
        }
      })

      const socket2 = await connectSocketWithRetry(STREAM_SOCKET_URL, {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth2.ajwt}`
        }
      })

      // Both sockets are already connected when connectSocketWithRetry resolves
      expect(socket1.connected).toBe(true)
      expect(socket2.connected).toBe(true)

      await disconnectSocket(socket1)
      await disconnectSocket(socket2)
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
          const sock = await connectSocketWithRetry(STREAM_SOCKET_URL, baseOptions, 5, 500)
          sockets.push(sock)
          expect(sock.connected).toBe(true)
        }

        // Next connection should be rejected by the connection limit
        await new Promise((resolve, reject) => {
          const socket4 = io(STREAM_SOCKET_URL, {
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
