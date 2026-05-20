// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import PeriodicsScheduler_t from './ps_modules/PeriodicsScheduler_t.js'
import PubSubClock_t        from './ps_modules/PubSubClock_t.js'
import CommonPeriodics_t    from './ps_modules/CommonPeriodics_t.js'
import { LogInfo }          from './ps_modules/LogMessage_t.js'

import Long from 'long'

const __filename = 'Chat_Periodics_t.js'

// Scheduling periodic tasks
// Note: Event emit computational time is O(1) ensuring cron job completion before stacked periodic(s) start/conclude.
//       Complex computational tasks should be placed within event handlers to prevent memory issues.
// const MIN_PERIODIC_TIME = '0 * * * * *' // callback frequency (0.016hz)

/**
 * Chat Periodics - Scheduled periodic tasks for Chat node
 *
 * This class extends PeriodicsScheduler_t to provide scheduled periodic tasks for the Chat microservice.
 * It handles purging expired or suspended chat objects from in-memory storage.
 *
 * @class Chat_Periodics_t
 * @extends {PeriodicsScheduler_t}
 *
 * @param {Object} CONFIGURATION - Application configuration object
 * @param {Object} CONFIGURATION.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} CONFIGURATION.storage - In-memory storage (Content, Chats, Users, etc.)
 * @param {Object} CONFIGURATION.cache - In-memory cache
 * @param {Object} CONFIGURATION.drivers - External service drivers (socket, http, etc.)
 *
 * @example
 * const chatPeriodics = new Chat_Periodics_t({
 *   meta: { name: 'Chat', ip: '127.0.0.1', port: 3003, rootDir: '/path/to/chat' },
 *   storage: { Content: [], Chats: [], Users: [] },
 *   cache: {},
 *   drivers: { socket: io }
 * })
 */
export default
class Chat_Periodics_t extends PeriodicsScheduler_t {
  /**
   * Creates an instance of Chat_Periodics_t
   *
   * @param {Object} CONFIGURATION - Application configuration object
   */
  constructor (CONFIGURATION)
  {
    super(CONFIGURATION)

    this.commonPeriodics = new CommonPeriodics_t(CONFIGURATION)
  }

  /**
   * Initializes periodic task registrations
   *
   * Registers common periodics (suspended user disconnection, content purging, health checks)
   * and Chat-specific periodics (chat purging).
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers periodic tasks via this.registerPeriodic()
   * - Common periodics run at 1hz (every second)
   * - Chat purge periodic runs at 1hz (every second)
   */
  initialize ()
  {
    // Common Periodic Registrations
    this.registerPeriodic({ onTick: this.commonPeriodics.disconnectSuspendedUsers.bind(this.commonPeriodics) }) // (default) callback frequency (1hz)
    this.registerPeriodic({ onTick: this.commonPeriodics.purgeContentPeriodic.bind(this.commonPeriodics) })        // (default) callback frequency (1hz)
    this.registerPeriodic({ onTick: this.commonPeriodics.queryNodeHealth.bind(this.commonPeriodics) })          // (default) callback frequency (1hz)

    // Chat Periodic Registrations
    this.registerPeriodic({ onTick: this.purgeChatPeriodic.bind(this) }) // (default) callback frequency (1hz)
  }

  /**
   * Purges expired or suspended chat objects from in-memory storage
   *
   * This periodic task ensures that Chat objects are removed from storage when their
   * corresponding Content document has expired or been suspended. It also disconnects
   * all sockets connected to expired/suspended chat rooms.
   *
   * Runs at: 1hz (every second)
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Chats
   * - Writes to: this.appConfig.storage.Chats (removes expired/suspended chats)
   * - Emits socket events: 'expired#content' to affected rooms
   * - Disconnects sockets: Removes all sockets from expired/suspended chat rooms
   *
   * @note
   * - This operation is O(n) where n is the number of chats in storage
   * - Memory safety: Updates storage sequentially to prevent race conditions
   * - If messages are reset or going missing, this may be the cause
   */
  purgeChatPeriodic()
  {
    // TODO: logic can be nearly IDENTICAL to the purgeContent periodic - only difference being how the document time is being referenced
    //       as the Chat objects contain references to their corresponding Content.
    LogInfo(this.appConfig?.meta?.name, __filename, `Periodic (1hz): 'Invalid-Chat Purge' Periodic Called.`)

    // Running list of items to be purged
    let idsOfChatPurgeCandidates = []

    // O(n): Linear time operation
    // Double wammy: Being used to determine new state + manage socket connections
    const purgedChatSet = this.appConfig?.storage?.Chats?.filter(chat => {
      // Retrieve PubSub time structure
      const pubsubClock = new PubSubClock_t(this.appConfig)

      // Retrieve necessary vars
      const expirationEpoch = chat?.meta?.contentDocRef?.meta?.expirationEpoch
      let contentExpiration    = (expirationEpoch?.low && new Long(expirationEpoch?.low, expirationEpoch?.high, expirationEpoch?.unsigned)) || expirationEpoch
      const currentTime     = pubsubClock.getDateTimeAsEpoch()

      // Take away current time from future time to determine if current time
      // has surpassed future time.
      const timeDelta     = contentExpiration - currentTime
      const isTimeExpired = timeDelta <= 0

      // Check if the current permissions of the Content is suspended - if so, remove it.
      const isSuspended = chat?.meta?.contentRef?.status?.permissions?.at(-1)?.level === -1 // -1 indicates suspension

      const isExpiredOrSuspended = isTimeExpired || isSuspended

      // Add Content(s) ids to set of viable object(s) to purge & disconnect
      if (isExpiredOrSuspended) {
        idsOfChatPurgeCandidates = [ ...idsOfChatPurgeCandidates, chat?.meta?.contentRef?._id]
      }

      // Keep only the Content that are still viable
      return !isExpiredOrSuspended
    })

    // Disconnect sockets
    // Note: If you are questioning why the array exists and why the disconnect was not
    //       just done within the above iteration - it is because I want to make it clear
    //       where the disconnect is happening and to keep the operations from being cluttered.
    idsOfChatPurgeCandidates.forEach(contentId => {
      // Log
      LogInfo(this.appConfig?.meta?.name, __filename, `Chat ${contentId} viable for deletion... Disconnecting sockets`)

      // Helpful vars
      const io = this?.appConfig?.drivers?.socket

      // Emit to all clients connected to room to evacuate the room
      io.to(contentId).emit('expired#content')

      // Remove all sockets from room
      io.in(contentId).socketsLeave(contentId)
    })

    // WARNING:
    // NOT SURE IF MEMORY SAFE OPERATION - API IS SINGLE THREADED APPLICATION - SHOULD BE SEQUENTUAL AND UPDATES
    // SHOULD NOT BE MADE IN BETWEEN CALLS 46-81. IF PEOPLE COMPLAIN OF MESSAGES BEING RESET OR GOING MISSING THEN... EHHHH.
    if (this.appConfig.storage.Chats.length !== purgedChatSet.length) {
      LogInfo(this.appConfig?.meta?.name, __filename, `Purged Chat v. Chat internal storage delta detected. Updating internal storage.`)
      this.appConfig.storage.Chats = purgedChatSet
    }
  }
}
