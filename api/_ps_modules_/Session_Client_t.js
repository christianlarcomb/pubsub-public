// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogInfo, LogDebug, LogErr } from './LogMessage_t.js'
import Socketware_t                 from './Socketware_t.js'
import * as EI_t                    from './EventIdentifier_t.js'

import { io } from 'socket.io-client'

const __filename = 'Session_Client_t.js'

/**
 * Session client for connecting to Session node via Socket.IO
 * 
 * Session_Client_t extends Socketware_t to provide a Socket.IO client connection
 * to the Session node. It handles initial data synchronization by requesting
 * cards, users, and session batch data from the Session node and updating
 * local storage/cache accordingly.
 * 
 * @class Session_Client_t
 * @extends Socketware_t
 */
export default
class Session_Client_t extends Socketware_t {
  /**
   * Creates a new Session_Client_t instance
   * 
   * Establishes a Socket.IO client connection to the Session node and stores
   * a reference in the parent component's childComps.
   * 
   * @param {Object} appConfig - Application configuration object
   * @param {Array} appConfig.configs.socket - Socket.IO client configuration array
   * 
   * @sideeffects
   * - Creates Socket.IO client connection
   * - Writes to: appConfig.parentComp.childComps.session (stores reference to this instance)
   */
  constructor(appConfig)
  {
    const client = io(...appConfig.configs.socket)
    super(appConfig, client)
    this.appConfig = appConfig
    this.client = client
    this.appConfig.parentComp.childComps.session = this
    // Perform preflight checks before initialization
    this.preflightChecks()
  }

  /**
   * Initializes the Session client
   * 
   * Registers Socket.IO event handlers for receiving data from the Session node.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls perform_Registrations() to register event handlers
   */
  initialize()
  {
    this.perform_Registrations()
  }

  /**
   * Registers Socket.IO event handlers for Session node communication
   * 
   * Registers handlers for 'query.all#card-ack', 'query.all#user-ack', and
   * 'query.all#sbd-ack' events. These events are emitted by the Session node
   * in response to data requests. Can be skipped if skipDefaultRegistrations flag is set.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.flags.skipDefaultRegistrations
   * - Registers Socket.IO event handlers via super.registerEvent()
   */
  perform_Registrations()
  {
    // If default registration skip is toggled, do not register the default socket events
    if (this?.appConfig?.flags?.skipDefaultRegistrations) { return }

    // Used by Client Nodes to Fetch Initial Data from Session
    LogInfo(this.appConfig.meta.name, __filename, 'Performing Session_Client socket.on event registrations...')
    
    super.registerEvent(socket => { socket.on('query.all#card-ack', data=>this.handle_queryAck(EI_t.SPEC_CRD, data)) })
    super.registerEvent(socket => { socket.on('query.all#user-ack', data=>this.handle_queryAck(EI_t.SPEC_USR, data)) })
    super.registerEvent(socket => { socket.on('query.all#sbd-ack',  data=>this.handle_queryAck(EI_t.SPEC_SBD, data)) })

    LogInfo(this.appConfig.meta.name, __filename, 'Session_Client socket.on event registrations complete.')
  }

  /**
   * Starts the Session client and requests initial data
   * 
   * Calls the parent listen() method and then emits 'query.all#card' and
   * 'query.all#user' events to request initial data synchronization from
   * the Session node. Retries emitting these events until data is received
   * (up to 30 minutes) to handle cases where Session node isn't ready yet.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls super.listen({ isClient: true })
   */
  listen()
  {
    // Make sure registered callbacks are prepped
    super.listen({ isClient: true })
  }

  /**
   * Handles query acknowledgment events from Session node
   * 
   * Processes data received from the Session node in response to query requests.
   * Updates local storage (for cards/users) or cache (for session batch data)
   * by either replacing the entire structure (for maps) or merging updates (for arrays).
   * 
   * @param {string} context - Content context ('card', 'user', or 'sbd' for session batch data)
   * @param {Array|Object} data - Data received from Session node (array for cards/users, object for session batch)
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.parentComp.storage, appConfig.parentComp.cache
   * - Writes to: appConfig.parentComp.storage[storageKey] (for cards/users), appConfig.parentComp.cache.SessionBatchData (for session batch)
   * 
   * @example
   * // For array updates (cards/users): Merges new data with existing, updating existing items by _id
   * // For map updates (session batch): Replaces entire structure
   */
  handle_queryAck(context, data)
  {
    const firstCharUpper = context?.charAt(0)?.toUpperCase()
    const ctxReformatted = firstCharUpper + context.slice(1)
    LogDebug(this?.appConfig?.meta?.name, __filename, `${ctxReformatted}(s) Query Acknowledgment Received! Processing data...`)

    const storageKey = super.determineStorageKey(context)
    if (!storageKey)
    {
      LogErr(this?.appConfig?.meta?.name, __filename, `Unknown context received for query ack: ${context}`)
      return
    }
    const isSessionBatchData = storageKey === 'SessionBatchData'
    const storageRef = isSessionBatchData ? this.appConfig.parentComp.cache?.SessionBatchData : this.appConfig.parentComp.storage[storageKey]

    // Helpers: map vs array updates
    const performMapUpdate = () => {
      if (isSessionBatchData) {
        this.appConfig.parentComp.cache = this.appConfig.parentComp.cache || {}
        this.appConfig.parentComp.cache.SessionBatchData = data || {}
      } else {
        this.appConfig.parentComp.storage[storageKey] = data || (typeof storageRef === 'object' ? {} : storageRef)
      }
    }
    const performArrayUpdate = () => {
      // This creates a map of references to original items within storage
      const objById = new Map(storageRef.map(obj => [obj._id, obj]))

      // Iterates over the new set and updates internal storage accordingly
      data?.forEach(update => {
        const existing = objById.get(update?._id)
        if (existing) {
          Object.assign(existing, update)
        } else {
          storageRef.push(update)
          objById.set(update?._id, update)
        }
      })
    }

    // If the target storage is not an array, treat payload as a full replace (e.g., maps) - no reference tracking required
    const isArray = Array.isArray(storageRef)

    // Handle update based on storage type
    if (isArray) { performArrayUpdate() } else { performMapUpdate() }

    LogDebug(this?.appConfig?.meta?.name, __filename, `${ctxReformatted}(s) data update success!`)
  } 
}
