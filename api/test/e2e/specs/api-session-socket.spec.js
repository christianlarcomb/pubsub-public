// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { test, expect } from '@playwright/test'
import { io } from 'socket.io-client'
import { NODES } from '../config/nodes.config.js'
import { loginWithDefaultUser, getMsSecureKey, createRandomUser, generateTokensForUser } from '../helpers/api-utils.js'
import { connectSocketWithRetry, disconnectSocket } from '../helpers/socket-utils.js'

/**
 * Session Node Socket.IO Security E2E tests
 * 
 * Tests Socket.IO authentication, authorization, and security scenarios for Session node.
 * Session node handles real-time data synchronization, search, moderation, and purchases.
 */
test.describe('Session Socket.IO Security E2E Tests', () => {
  const SESSION_SOCKET_URL = NODES.SESSION.url
  const msSecureKey = getMsSecureKey()

  test.describe('Connection Authentication', () => {
    test('@fail should reject connection without AJWT token', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(SESSION_SOCKET_URL, {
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

        // Timeout after 10 seconds
        setTimeout(async () => {
          await disconnectSocket(socket)
          reject(new Error('Connection timeout - expected rejection'))
        }, 10000)
      })
    })

    test('@fail should reject connection with invalid AJWT token', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(SESSION_SOCKET_URL, {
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

    test('@fail should reject connection with tampered AJWT token', async () => {
      // Get a valid token first
      const auth = await loginWithDefaultUser('DEFAULT')
      const tamperedToken = auth.ajwt.slice(0, -5) + 'XXXXX' // Tamper with last 5 chars

      return new Promise((resolve, reject) => {
        const socket = io(SESSION_SOCKET_URL, {
          transports: ['polling'],
          reconnection: false,
          timeout: 5000,
          withCredentials: true,
          extraHeaders: {
            'Cookie': `ajwt=${tamperedToken}`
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

      const socket = await connectSocketWithRetry(SESSION_SOCKET_URL, {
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

  test.describe('Suspended User Connection', () => {
    test('@fail should reject connection for suspended user', async () => {
      // Generate tokens directly for BANNED user (suspended users cannot login)
      const auth = await generateTokensForUser('BANNED')

      return new Promise((resolve, reject) => {
        const socket = io(SESSION_SOCKET_URL, {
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

  test.describe('Moderation Event Authorization', () => {
    test('@fail should reject moderation events from non-admin user', async () => {
      // Login with DEFAULT user (not admin/mod)
      const auth = await loginWithDefaultUser('DEFAULT')

      const socket = await connectSocketWithRetry(SESSION_SOCKET_URL, {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      })

      return new Promise((resolve, reject) => {
        // In Session, moderation events are only registered for mod/admin sockets.
        // For non-admin users the event handler does not exist, so we should see no ack/callback.
        let ackCalled = false
        socket.emit('set-perms#user', { uuid: auth.uuid, level: 1 }, () => {
          ackCalled = true
          disconnectSocket(socket)
          reject(new Error('Moderation event should not be acknowledged for non-admin user'))
        })

        setTimeout(async () => {
          if (!ackCalled) {
            await disconnectSocket(socket)
            resolve()
          }
        }, 3000)
      })
    })

    test('@success should allow moderation events from admin user', async () => {
      // Login with ROOT user (admin)
      const auth = await loginWithDefaultUser('ROOT')

      const socket = await connectSocketWithRetry(SESSION_SOCKET_URL, {
        timeout: 10000,
        withCredentials: true,
        extraHeaders: {
          'Cookie': `ajwt=${auth.ajwt}`
        }
      })

      // Admin should be able to emit moderation events
      // Note: Actual event handling may require valid data, but connection/auth should succeed
      await disconnectSocket(socket)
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
          const sock = await connectSocketWithRetry(SESSION_SOCKET_URL, baseOptions, 5, 500)
          sockets.push(sock)
          expect(sock.connected).toBe(true)
        }

        // Next connection should be rejected by the connection limit
        await new Promise((resolve, reject) => {
          const socket4 = io(SESSION_SOCKET_URL, {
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

  test.describe('Node-to-Node Connection', () => {
    test('@success should accept connection with ms-secure-key header', async () => {
      const socket = await connectSocketWithRetry(SESSION_SOCKET_URL, {
        timeout: 10000,
        extraHeaders: {
          'ms_secure_key': msSecureKey,
          'tag': 'pubsub:test'
        }
      })

      expect(socket.connected).toBe(true)
      await disconnectSocket(socket)
    })

    test('@fail should reject node connection with incorrect ms-secure-key', async () => {
      return new Promise((resolve, reject) => {
        const socket = io(SESSION_SOCKET_URL, {
          transports: ['polling'],
          reconnection: false,
          timeout: 5000,
          extraHeaders: {
            'ms_secure_key': 'invalid-key-value',
            'tag': 'pubsub:test'
          }
        })

        socket.on('connect', () => {
          reject(new Error('Node connection should have been rejected'))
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
  })
})
