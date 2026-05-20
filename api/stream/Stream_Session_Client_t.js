// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogInfo, LogWarn, LogErr } from './ps_modules/LogMessage_t.js'
import Session_Client_t             from './ps_modules/Session_Client_t.js'
import * as EI_t                    from './ps_modules/EventIdentifier_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Stream_Session_Client_t.js'

/**
 * Stream Session Client - Socket.IO client for Stream node to communicate with Session node
 * 
 * This class extends Session_Client_t to provide socket event handlers for the Stream microservice
 * to communicate with the Session node. It handles Content synchronization and creates corresponding
 * Stream objects when Content are created.
 * 
 * @class Stream_Session_Client_t
 * @extends {Session_Client_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Content, Streams, Users, WatchSeconds, Layouts, etc.)
 * @param {Object} appConfig.cache - In-memory cache
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.parentComp - Parent component reference (Session node)
 * 
 * @example
 * const streamSessionClient = new Stream_Session_Client_t({
 *   meta: { name: 'Stream', ip: '127.0.0.1', port: 3005, rootDir: '/path/to/stream' },
 *   storage: { Content: [], Streams: [], Users: [], WatchSeconds: new Map(), Layouts: [] },
 *   cache: {},
 *   drivers: { socket: io },
 *   parentComp: sessionNode
 * })
 */
export default
class Stream_Session_Client_t extends Session_Client_t {
  /**
   * Creates an instance of Stream_Session_Client_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig) { super(appConfig) }

  /**
   * Initializes the Stream Session Client
   * 
   * Registers all socket event handlers for Stream-to-Session communication.
   * 
   * @returns {void}
   */
  initialize()
  {
    this.perform_Registrations()
  }

  /**
   * Registers socket event handlers for Stream node
   * 
   * Registers the following events:
   * - `create#content`: Creates Content documents in Session node and corresponding Stream objects
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers socket event listeners via super.registerEvent()
   * - Logs registration start and completion
   */
  perform_Registrations()
  {
    super.perform_Registrations()

    LogInfo(this.appConfig.meta.name, __filename, 'Performing Stream_Session_Client socket.on event registrations...')

    super.registerEvent(socket=>socket.on('create#content', (data,callback)=>this.handle_Create(socket, EI_t.SPEC_CNT, data, callback)))

    // Session node request: node-local cleanup, optionally followed by next-join authorization
    super.registerEvent(socket=>socket.on('force-leave#user', (data,cb)=>this.handle_ForceLeaveUserAndSetJoinReadiness(data, cb)))
    super.registerEvent(socket=>socket.on('force-leave#content', (data,cb)=>this.handle_ForceLeaveContent(data, cb)))

    LogInfo(this.appConfig.meta.name, __filename, 'Stream_Session_Client socket.on event registrations complete.')
  }

  listen()
  {
    // Prepare base client behavior
    super.listen()

    // Logging
    const session_node_addr = this.appConfig.configs.socket[0]
    LogInfo(this.appConfig?.meta.name, __filename, `Emitting data request event to Session node (${session_node_addr})!`)

    // Retry logic: Retry every 3 seconds for up to 30 minutes (600 attempts)
    // Stream needs both Content and Users hydrated for its own storage.
    const retryDelay = 3000 // 3 seconds
    const maxRetries = 600 // 30 minutes total
    let contentAttempts = 0
    let usersAttempts = 0

    const contentInterval = setInterval(() => {
      const contentReceived = Array.isArray(this.appConfig.parentComp.storage?.Content) && this.appConfig.parentComp.storage.Content.length > 0
      
      if (contentReceived) {
        clearInterval(contentInterval)
        LogInfo(this.appConfig?.meta.name, __filename, `Successfully received content data from Session node after ${contentAttempts} attempt(s).`)
        return
      }

      contentAttempts++
      this.client.emit('query.all#content')

      if (contentAttempts >= maxRetries) {
        clearInterval(contentInterval)
        LogErr(this.appConfig?.meta.name, __filename, `Failed to receive content data from Session node after ${maxRetries} attempts (30 minutes). Node will continue but may be missing initial state.`)
      } else {
        LogWarn(this.appConfig?.meta.name, __filename, `Waiting for content data from Session node (attempt ${contentAttempts}/${maxRetries}). Retrying in ${retryDelay/1000}s...`)
      }
    }, retryDelay)

    const usersInterval = setInterval(() => {
      const usersReceived = Array.isArray(this.appConfig.parentComp.storage?.Users) && this.appConfig.parentComp.storage.Users.length > 0
      
      if (usersReceived) {
        clearInterval(usersInterval)
        LogInfo(this.appConfig?.meta.name, __filename, `Successfully received users data from Session node after ${usersAttempts} attempt(s).`)
        return
      }

      usersAttempts++
      this.client.emit('query.all#user')

      if (usersAttempts >= maxRetries) {
        clearInterval(usersInterval)
        LogErr(this.appConfig?.meta.name, __filename, `Failed to receive users data from Session node after ${maxRetries} attempts (30 minutes). Node will continue but may be missing initial state.`)
      } else {
        LogWarn(this.appConfig?.meta.name, __filename, `Waiting for users data from Session node (attempt ${usersAttempts}/${maxRetries}). Retrying in ${retryDelay/1000}s...`)
      }
    }, retryDelay)
  }

  /**
   * Handles query acknowledgment from Session node
   * 
   * Overrides parent method to ensure that when Content are initially pulled from Session,
   * corresponding Stream objects are created in local storage.
   * 
   * @param {string} context - Content context (EI_t.SPEC_CNT, EI_t.SPEC_USR, etc.)
   * @param {Array<Object>} data - Array of document objects received from Session node
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls super.handle_queryAck() to update parent storage
   * - Creates Stream objects for all Content documents (if context is SPEC_CNT)
   */
  handle_queryAck(context, data)
  {
    super.handle_queryAck(context, data)

    // Additional processing
    if (context === EI_t.SPEC_CNT)
    { data?.forEach(doc => this.duple_handle_Create(undefined, context, doc)) }
  }

  /**
   * Handles Content creation events from Session node
   * 
   * Overrides parent method to create corresponding Stream objects when Content are created.
   * 
   * @param {Object} socket - Socket.IO socket object (may be undefined for initial sync)
   * @param {string} contentCtx - Content context (must be EI_t.SPEC_CNT)
   * @param {Object} emitData - Content document data received from Session node
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls super.handle_Create() to update parent storage
   * - Creates Stream objects for Content documents via duple_handle_Create()
   */
  handle_Create(socket, contentCtx, emitData)
  {
    // Parent call ensures state is available
    super.handle_Create(socket, contentCtx, emitData)

    // Do additional work
    this.duple_handle_Create(socket, contentCtx, emitData)
  }

  /**
   * Creates corresponding Stream object when Content is created
   * 
   * When a Content is created or synced from Session node, this method creates a corresponding
   * Stream object in local storage. The Stream object contains member statuses (suspended),
   * impression tracking, and logs for moderation actions.
   * 
   * @param {Object} _ - Socket.IO socket object (unused, may be undefined for initial sync)
   * @param {string} contentCtx - Content context (must be EI_t.SPEC_CNT)
   * @param {Object} emitData - Content document data
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.parentComp.storage.Content, this.appConfig.parentComp.storage.Streams
   * - Writes to: this.appConfig.parentComp.storage.Streams (pushes new Stream object)
   * 
   * @note
   * - Only processes Content contexts (ignores other content types)
   * - Skips creation if Stream object already exists for the Content
   * - Content storage should be updated before this is called (for contentDocRef)
   * - Analytics data (impressions) can be found in Session storage
   */
  duple_handle_Create(_, contentCtx, emitData)
  {
    // Ignoring non-content-related contexts
    if (contentCtx !== EI_t.SPEC_CNT)
      return

    // Fetching helpful data
    const contentId = normalizeSnowflakeId(emitData?._id)

    // Locate the referenced content
    const contentRef = this.appConfig.parentComp.storage.Content.find(content => contentId === normalizeSnowflakeId(content._id))

    // Make sure local state does not already exist
    const isFound = !!this.appConfig.parentComp.storage.Streams.some(stream => normalizeSnowflakeId(stream?.meta?.contentRef?._id) === normalizeSnowflakeId(contentRef?._id))
    if (isFound) return // nothing to do

    // Construct chat data object
    // NOTE: Data such as impressions (views) can be found within the Analytics object with Session storage!
    const newStreamData = {
      meta: {
        contentRef,
        member_statuses: {
          suspended: [/* { uuid, expiration } */]
        }
      },

      impressions: { count: 0, uuids: new Set([]) },

      logs: [
        /**
         * {
         *    action: String,
         *    reason: String, // (optional)
         *    target: {
         *      uuid: 0, // action applied against user
         *      muid: 0  // action applied against message
         *    },
         *    actor: {
         *      uuid: 0,
         *      suid: 0
         *    },
         *    dateEpoch: Epoch
         * }
         */
      ]
    }

    // Push the created chat object
    this.appConfig.parentComp.storage.Streams.push(newStreamData)
  }

  /**
   * Force-leaves active Stream content sessions (device switch) and sets join readiness flag.
   *
   * IMPORTANT:
   * - Does NOT disconnect sockets (global connections are allowed)
   * - Does NOT emit 'leave#stream-ack' (user didn't explicitly leave; they switched devices)
   * - DOES teardown mediasoup peer state (stops SFU egress immediately)
   */
  async handle_ForceLeaveUserAndSetJoinReadiness(data, cb)
  {
    const { userId, flagData } = data
    const targetUserId = normalizeSnowflakeId(userId)

    // Access the Stream_Socketware_t instance (for mediasoup teardown)
    const streamSocketware = this.appConfig?.parentComp?.parentComp?.socketWare

    // Force-leave any active content room for this user
    const socketsMap = this.appConfig?.parentComp?.drivers?.socket?.sockets?.sockets
    if (socketsMap) for (const [, socket] of socketsMap) {
      const socketUserId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      if (socketUserId !== targetUserId) continue

      const contentId = normalizeSnowflakeId(socket?.locals?.references?.db?.contentDocRef?._id)
      if (!contentId) continue // not in a content; nothing to do

      // Kill SFU/mediasoup resources FIRST (requires locals.contentDocRef)
      try {
        await streamSocketware?.teardownPeer?.(socket)
      } catch (e) {
        LogWarn(this.appConfig.meta.name, __filename, 'Failed to teardown mediasoup peer during device switch.', {
          err: e?.message || String(e),
          socketId: socket?.id,
          contentId,
          userId: targetUserId
        })
      }

      // Mirror Stream_Socketware_t.handle_LeaveStream core side-effects (without room broadcast)
      socket.leave(contentId)

      const streamRef =
        socket?.locals?.references?.stream?.streamRef ||
        this.appConfig.parentComp.storage?.Streams?.find(s => normalizeSnowflakeId(s?.meta?.contentRef?._id) === contentId)

      streamRef?.impressions?.uuids?.delete(targetUserId)
      if (streamRef?.impressions?.uuids) {
        streamRef.impressions.count = [...streamRef.impressions.uuids].length
      }

      // Clear socket locals references
      if (socket?.locals?.references?.db) socket.locals.references.db.contentDocRef = undefined
      if (socket?.locals?.references?.stream) socket.locals.references.stream.streamRef = undefined

    }

    if (targetUserId && flagData) {
      this.appConfig.parentComp.cache.JoinReadinessFlags[targetUserId] = flagData
    }

    cb && cb({ success: true, message: 'Force-left user stream sessions and applied join readiness when provided.' })
  }

  async handle_ForceLeaveContent(data, cb)
  {
    const targetContentId = normalizeSnowflakeId(data?.contentId)
    if (!targetContentId) {
      cb && cb({ success: false, message: 'Missing content id.' })
      return
    }

    const streamSocketware = this.appConfig?.parentComp?.parentComp?.socketWare
    const socketsMap = this.appConfig?.parentComp?.drivers?.socket?.sockets?.sockets

    if (socketsMap) for (const [, socket] of socketsMap) {
      const contentId = normalizeSnowflakeId(socket?.locals?.references?.db?.contentDocRef?._id)
      if (contentId !== targetContentId) continue

      const targetUserId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

      try {
        await streamSocketware?.teardownPeer?.(socket)
      } catch (e) {
        LogWarn(this.appConfig.meta.name, __filename, 'Failed to teardown mediasoup peer during content cleanup.', {
          err: e?.message || String(e),
          socketId: socket?.id,
          contentId: targetContentId,
          userId: targetUserId
        })
      }

      socket.leave(targetContentId)

      const streamRef =
        socket?.locals?.references?.stream?.streamRef ||
        this.appConfig.parentComp.storage?.Streams?.find(s => normalizeSnowflakeId(s?.meta?.contentRef?._id) === targetContentId)

      streamRef?.impressions?.uuids?.delete(targetUserId)
      if (streamRef?.impressions?.uuids) {
        streamRef.impressions.count = [...streamRef.impressions.uuids].length
      }

      if (socket?.locals?.references?.db) socket.locals.references.db.contentDocRef = undefined
      if (socket?.locals?.references?.stream) socket.locals.references.stream.streamRef = undefined
    }

    cb && cb({ success: true, message: 'Force-left stream content sessions.' })
  }

}
