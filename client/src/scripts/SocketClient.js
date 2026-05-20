// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { io } from 'socket.io-client'
import { LogInfo, LogErr, LogWarn } from '../_ps_modules_/LogMessage_t.js'

const MAX_ATTEMPTS = 3

export default
class SocketClient {
  constructor (uri, options) {
    // Useful variables
    this.uri = uri
    this.options = options
    this.socket = io(this.uri, this.options)
    this.isDegraded = false
    this.isJoined = false // used by the application to make sure a user had joined content before performing certain actions
    this.lastConnectError = ''
    
    // Defining Connection Handlers
    this.initialize()
  }

  get isConnected() {
    return !!this?.socket?.connected
  }

  on (event, func) { this.socket.on(event, func) }

  off (event, func) { this.socket.off(event, func) }

  emit (ev, data, func = undefined) { this.socket.emit(ev, data, func) }

  connect() {
    const isConnectionAlreadyEstablished = this.socket.connected

    // Preventing multiple client connections
    if (isConnectionAlreadyEstablished) {
      LogWarn('Client', 'SocketClient.js', 'Connection already established - ignoring.')
      return Promise.resolve(true) // Already connected, success
    }

    // Attempt initial connection
    LogInfo('Client', 'SocketClient.js', 'Attempting to establish a connection...')
    this.lastConnectError = ''

    return new Promise((resolve) => {
      // Define one-time handler for success
      const onConnect = () => {
        cleanup() // Remove listeners to avoid duplicates on future calls
        LogInfo('Client', 'SocketClient.js', 'Established a connection!')
        this.lastConnectError = ''
        resolve(true) // Success - connection established
      }

      // Define one-time handler for failure
      const onConnectError = (error) => {
        cleanup() // Remove listeners
        this.lastConnectError = error?.message || 'Connection failed'
        LogErr('Client', 'SocketClient.js', `Failed to establish a socket connection: ${error.message}`)
        resolve(false) // Failure - connection attempt failed
      }

      // Define cleanup to detach handlers
      const cleanup = () => {
        this.socket.off('connect', onConnect)
        this.socket.off('connect_error', onConnectError)
      }

      // Attach the handlers to Socket.IO events
      this.socket.on('connect', onConnect)
      this.socket.on('connect_error', onConnectError)

      // Initiate the async connection attempt
      this.socket.connect()

      // Optional: Timeout as a safety net if no event fires (e.g., network black hole)
      // setTimeout(() => {
      //   if (!this.socket.connected) {
      //     cleanup()
      //     resolve(false) // Assume failure after timeout
      //   }
      // }, 5000) // 5-second timeout - adjust as needed
    })
  }

  disconnect () { this.socket.disconnect() }

  recursive_reconnect (reconnAttempts = 0, seconds = 4, TIDS = []) {
    // Prevent call on already healthy connection
    if (this.socket.connected) {
      LogErr('Client', 'SocketClient.js:47', 'Ignoring reconnection method - connection already established.')
      this.isDegraded = false
      return
    }

    // Prevent too many connection attempts
    if (reconnAttempts > MAX_ATTEMPTS) {
      LogErr('Client', 'SocketClient.js:47', 'Max socket connection attempts exceeded. Stopping.')
      // Clear timeouts
      TIDS.forEach(tid => clearTimeout(tid))
      // Set socket exausted
      this.isDegraded = true
      return
    }

    // Make another socket connection attempt
    this.socket.connect()

    // Determine health of connection attempt
    if (!this.socket.connected) { // on fail connection
      // Recursive timer call
      const tID = setTimeout(() => {
        LogWarn('Client', 'SocketClient.js:61', `Attempt ${seconds}s reconnection.`)
        this.recursive_reconnect(
          reconnAttempts + 1, // +1 Attempt
          seconds * 1.5, // Update retry time
          [...TIDS, tID] // Update TIDS list
        ) // Recursive call for the next attempt
      }, seconds * 1000)
    } else { // on success connection
      // Inform user of success
      LogInfo('Client', 'SocketClient.js:71', 'Connection re-established successfully.')
      this.isDegraded = true
    }
  }

  getIsDegraded () {
    return !this.socket.connected
  }

  // Defines 'on' event handlers
  initialize () {
    try {
      /* Update Render State Upon Healthy Socket Connection */
      this.socket.on('connect', () => {
        // Inform user
        LogInfo('Client', 'SocketClient.js:87', `Connect event: ${this.uri}!`)
        // Reset connection metrics
        // this.reset() // TODO: Not sure what I was doing here...
      })

      /* Re-Attempt Connection Upon Client-Side Connection Error */
      this.socket.on('connect_error', () => {
        // Inform user
        LogErr('Client', 'SocketClient.js:95', `Connection error event: ${this.uri}.`)
      })

      /* Received Disconnect from Server, reconnect depending on reason */
      this.socket.on('disconnect', () => {
        // Inform user
        LogWarn('Client', 'SocketClient.js:103', `Disconnect: Socket discon/conn-rej event: ${this.uri}!`)
      })
    } catch (e) {
      LogErr('Client', 'SocketClient.js:108', 'Something went wrong with the socket client', e)
    }
  }
}
