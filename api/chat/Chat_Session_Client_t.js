// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogInfo, LogWarn, LogErr } from './ps_modules/LogMessage_t.js'
import Session_Client_t             from './ps_modules/Session_Client_t.js'
import * as EI_t                    from './ps_modules/EventIdentifier_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Chat_Session_Client_t.js'

/**
 * Chat Session Client - Socket.IO client for Chat node to communicate with Session node
 * 
 * This class extends Session_Client_t to provide socket event handlers for the Chat microservice
 * to communicate with the Session node. It handles Card and User synchronization and creates
 * corresponding Chat objects when Cards are created.
 * 
 * @class Chat_Session_Client_t
 * @extends {Session_Client_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Cards, Chats, Users, etc.)
 * @param {Object} appConfig.cache - In-memory cache
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.parentComp - Parent component reference (Session node)
 * 
 * @example
 * const chatSessionClient = new Chat_Session_Client_t({
 *   meta: { name: 'Chat', ip: '127.0.0.1', port: 3003, rootDir: '/path/to/chat' },
 *   storage: { Cards: [], Chats: [], Users: [] },
 *   cache: {},
 *   drivers: { socket: io },
 *   parentComp: sessionNode
 * })
 */
export default
class Chat_Session_Client_t extends Session_Client_t {
  /**
   * Creates an instance of Chat_Session_Client_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig) { super(appConfig) }

  /**
   * Initializes the Chat Session Client
   * 
   * Registers all socket event handlers for Chat-to-Session communication.
   * 
   * @returns {void}
   */
  initialize()
  {
    this.perform_Registrations()
  }

  /**
   * Registers socket event handlers for Chat node
   * 
   * Registers the following events:
   * - `create#card`: Creates Card documents in Session node and corresponding Chat objects
   * - `update#card`: Updates Card documents in Session node and notifies Chat clients
   * - `update#user`: Updates User documents in Session node and notifies Chat clients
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

    LogInfo(this.appConfig.meta.name, __filename, 'Performing Chat_Session_Client socket.on event registrations...')

    super.registerEvent(socket=>socket.on('create#card', (data,callback)=>this.handle_Create(socket, EI_t.SPEC_CRD, data, callback)))
    super.registerEvent(socket=>socket.on('update#card', (data,callback)=>this.handle_Update(socket, EI_t.SPEC_CRD, data, callback)))
    super.registerEvent(socket=>socket.on('update#user', (data,callback)=>this.handle_Update(socket, EI_t.SPEC_USR, data, callback)))
    super.registerEvent(socket=>socket.on('fetch#user-cardids', (data,callback)=>this.handle_FetchUserCardIds(data, callback)))

    // Session node request: node-local cleanup, optionally followed by next-join authorization
    super.registerEvent(socket=>socket.on('force-leave#user', (data,cb)=>this.handle_ForceLeaveUserAndSetJoinReadiness(data, cb)))
    super.registerEvent(socket=>socket.on('force-leave#card', (data,cb)=>this.handle_ForceLeaveCard(data, cb)))

    LogInfo(this.appConfig.meta.name, __filename, 'Chat_Session_Client socket.on event registrations complete.')
  }

  listen()
  {
    // Prepare base client behavior
    super.listen()

    // Logging
    const session_node_addr = this.appConfig.configs.socket[0]
    LogInfo(this.appConfig?.meta.name, __filename, `Emitting data request event to Session node (${session_node_addr})!`)

    // Retry logic: Retry every 3 seconds for up to 30 minutes (600 attempts)
    // Each data type (cards/users) retries independently until its data is received
    const retryDelay = 3000 // 3 seconds
    const maxRetries = 600 // 30 minutes total
    let cardsAttempts = 0
    let usersAttempts = 0

    // Retry interval for cards - clears once cards data is received
    const cardsInterval = setInterval(() => {
      const cardsReceived = Array.isArray(this.appConfig.parentComp.storage?.Cards) && this.appConfig.parentComp.storage.Cards.length > 0
      
      if (cardsReceived) {
        clearInterval(cardsInterval)
        LogInfo(this.appConfig?.meta.name, __filename, `Successfully received cards data from Session node after ${cardsAttempts} attempt(s).`)
        return
      }

      cardsAttempts++
      this.client.emit('query.all#card')

      if (cardsAttempts >= maxRetries) {
        clearInterval(cardsInterval)
        LogErr(this.appConfig?.meta.name, __filename, `Failed to receive cards data from Session node after ${maxRetries} attempts (30 minutes). Node will continue but may be missing initial state.`)
      } else {
        LogWarn(this.appConfig?.meta.name, __filename, `Waiting for cards data from Session node (attempt ${cardsAttempts}/${maxRetries}). Retrying in ${retryDelay/1000}s...`)
      }
    }, retryDelay)

    // Retry interval for users - clears once users data is received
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
   * Overrides parent method to ensure that when Cards are initially pulled from Session,
   * corresponding Chat objects are created in local storage.
   * 
   * @param {string} context - Content context (EI_t.SPEC_CRD, EI_t.SPEC_USR, etc.)
   * @param {Array<Object>} data - Array of document objects received from Session node
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls super.handle_queryAck() to update parent storage
   * - Creates Chat objects for all Card documents (if context is SPEC_CRD)
   */
  handle_queryAck(context, data)
  {
    super.handle_queryAck(context, data)

    // Additional processing
    if (context === EI_t.SPEC_CRD)
    { data?.forEach(doc => this.duple_handle_Create(undefined, context, doc)) }
  }

  /**
   * Handles Card/User creation events from Session node
   * 
   * Overrides parent method to create corresponding Chat objects when Cards are created.
   * 
   * @param {Object} socket - Socket.IO socket object (may be undefined for initial sync)
   * @param {string} contentCtx - Content context (EI_t.SPEC_CRD, EI_t.SPEC_USR, etc.)
   * @param {Object} emitData - Document data received from Session node
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls super.handle_Create() to update parent storage
   * - Creates Chat objects for Card documents via duple_handle_Create()
   */
  handle_Create(socket, contentCtx, emitData)
  {
    // Parent call ensures state is available
    super.handle_Create(socket, contentCtx, emitData)

    // Do additional work
    this.duple_handle_Create(socket, contentCtx, emitData)
  }

  /**
   * Creates corresponding Chat object when Card is created
   * 
   * When a Card is created or synced from Session node, this method creates a corresponding
   * Chat object in local storage. The Chat object contains message history, member statuses
   * (suspended, muted, moderator), and impression tracking.
   * 
   * @param {Object} socket - Socket.IO socket object (may be undefined for initial sync)
   * @param {string} contentCtx - Content context (must be EI_t.SPEC_CRD)
   * @param {Object} emitData - Card document data
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.parentComp.storage.Cards, this.appConfig.parentComp.storage.Chats
   * - Writes to: this.appConfig.parentComp.storage.Chats (pushes new Chat object)
   * 
   * @note
   * - Only processes Card contexts (ignores other content types)
   * - Skips creation if Chat object already exists for the Card
   * - Card storage should be updated before this is called (for cardDocRef)
   * - Analytics data (impressions) can be found in Session storage
   */
  duple_handle_Create(socket, contentCtx, emitData)
  {
    // Ignoring non-card-related contexts
    if (contentCtx !== EI_t.SPEC_CRD)
      return

    // Fetching helpful data
    const cardId = normalizeSnowflakeId(emitData?._id)

    // Locate the referenced card
    const cardRef = this.appConfig.parentComp.storage.Cards.find(card => cardId === normalizeSnowflakeId(card._id))

    // Make sure local state does not already exist
    const isFound = !!this.appConfig.parentComp.storage.Chats.some(chat => normalizeSnowflakeId(chat?.meta?.cardRef?._id) === normalizeSnowflakeId(cardRef?._id))
    if (isFound) return // nothing to do

    // Construct chat data object
    // NOTE: Data such as impressions (views) can be found within the Analytics object with Session storage!
    const newChatData = {
      meta: {
        cardRef,
        member_statuses: {
          suspended: [
            // {
            //   uuid: 0,
            //   expiration: 0
            // }
          ],
          muted: [
            // {
            //   uuid: 0,
            //   expiration: 0
            // }
          ],
          moderator: [
            // {
            //   uuid: 0
            // }
          ]
        }
      },

      impressions: {
        count: 0,
        uuids: new Set([])
      },

      messages: [
        /**
          {
            id: snowflakeID,

            meta: {
              postedEpoch: psClock.getDateTimeAsEpoch(),

              poster: {
                uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
                suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
              }
            },

            contents: {
              text: message
            }
          }
         */
      ],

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
    this.appConfig.parentComp.storage.Chats.push(newChatData)
  }

  handle_FetchUserCardIds(data, callback = ()=>{})
  {
    const targetUserId = normalizeSnowflakeId(data?.userId)

    const cardIds = this.appConfig.parentComp.storage.Chats
      .filter(chat => chat.messages.some(message => normalizeSnowflakeId(message?.meta?.poster?.uuid) === targetUserId))
      .map(chat => normalizeSnowflakeId(chat?.meta?.cardRef?._id))

    callback({
      success: true,
      message: 'Resolved user chat card ids.',
      data: { cardIds }
    })
  }

  /**
   * Force-leaves active Chat card sessions (device switch) and sets join readiness flag.
   *
   * IMPORTANT:
   * - Does NOT disconnect sockets (global connections are allowed)
   * - Does NOT emit 'leave#card-ack' (user didn't explicitly leave; they switched devices)
   */
  handle_ForceLeaveUserAndSetJoinReadiness(data, cb)
  {
    const { userId, flagData } = data
    const targetUserId = normalizeSnowflakeId(userId)

    // Force-leave any active card room for this user
    this.appConfig.parentComp.drivers.socket.sockets.sockets.forEach((socket) => {
      const socketUserId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      if (socketUserId !== targetUserId) return

      const cardId = normalizeSnowflakeId(socket?.locals?.references?.db?.cardDocRef?._id)
      if (!cardId) return // not in a card; nothing to do

      // Mirror Chat_Socketware_t.handle_LeaveChat core side-effects (without room broadcast)
      socket.leave(cardId)

      // Update impressions set/count if available
      const chatRef =
        socket?.locals?.references?.chat?.chatRef ||
        this.appConfig.parentComp.storage?.Chats?.find(c => normalizeSnowflakeId(c?.meta?.cardRef?._id) === cardId)

      chatRef?.impressions?.uuids?.delete(targetUserId)
      if (chatRef?.impressions?.uuids) {
        chatRef.impressions.count = [...chatRef.impressions.uuids].length
      }

      // Clear socket locals references
      if (socket?.locals?.references?.db) socket.locals.references.db.cardDocRef = undefined
      if (socket?.locals?.references?.chat) socket.locals.references.chat.chatRef = undefined

    })

    if (targetUserId && flagData) {
      this.appConfig.parentComp.cache.JoinReadinessFlags[targetUserId] = flagData
    }

    cb && cb({ success: true, message: 'Force-left user chat sessions and applied join readiness when provided.' })
  }

  handle_ForceLeaveCard(data, cb)
  {
    const targetCardId = normalizeSnowflakeId(data?.cardId)
    if (!targetCardId) {
      cb && cb({ success: false, message: 'Missing card id.' })
      return
    }

    this.appConfig.parentComp.drivers.socket.sockets.sockets.forEach((socket) => {
      const cardId = normalizeSnowflakeId(socket?.locals?.references?.db?.cardDocRef?._id)
      if (cardId !== targetCardId) return

      const targetUserId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

      socket.leave(targetCardId)

      const chatRef =
        socket?.locals?.references?.chat?.chatRef ||
        this.appConfig.parentComp.storage?.Chats?.find(c => normalizeSnowflakeId(c?.meta?.cardRef?._id) === targetCardId)

      chatRef?.impressions?.uuids?.delete(targetUserId)
      if (chatRef?.impressions?.uuids) {
        chatRef.impressions.count = [...chatRef.impressions.uuids].length
      }

      if (socket?.locals?.references?.db) socket.locals.references.db.cardDocRef = undefined
      if (socket?.locals?.references?.chat) socket.locals.references.chat.chatRef = undefined
    })

    cb && cb({ success: true, message: 'Force-left chat card sessions.' })
  }

}
