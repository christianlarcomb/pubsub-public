// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { io } from 'socket.io-client'

/**
 * Connect to socket with retry logic for transient connection-limit/duplicate errors
 * @param {string} url - Socket URL
 * @param {object} options - Socket.IO options
 * @param {number} maxAttempts - Maximum retry attempts (default: 3)
 * @param {number} retryDelay - Delay between retries in ms (default: 500)
 * @returns {Promise<object>} Socket instance
 */
export function connectSocketWithRetry(url, options = {}, maxAttempts = 3, retryDelay = 500) {
  return new Promise((resolve, reject) => {
    let attempt = 1
    const retryableMessages = ['Connection Already Established', 'Connection Limit Exceeded']

    const tryConnect = () => {
      const socket = io(url, {
        transports: ['polling'],
        reconnection: false,
        ...options
      })

      const timeoutMs = options.timeout || 10000
      const timer = setTimeout(() => {
        socket.disconnect()
        reject(new Error('Connection timeout'))
      }, timeoutMs)

      socket.once('connect', () => {
        clearTimeout(timer)
        resolve(socket)
      })

      socket.once('connect_error', (error) => {
        clearTimeout(timer)
        socket.disconnect()

        const msg = String(error?.message || '')
        const isRetryable = retryableMessages.some((m) => msg.includes(m))

        if (isRetryable && attempt < maxAttempts) {
          attempt++
          return setTimeout(() => tryConnect(), retryDelay * attempt)
        }

        reject(error)
      })
    }

    tryConnect()
  })
}

/**
 * Disconnect socket and wait for cleanup
 * @param {object} socket - Socket instance
 * @param {number} cleanupDelay - Delay after disconnect in ms (default: 200)
 * @returns {Promise<void>}
 */
export async function disconnectSocket(socket, cleanupDelay = 200) {
  if (socket) {
    socket.disconnect()
    await new Promise(resolve => setTimeout(resolve, cleanupDelay))
  }
}
