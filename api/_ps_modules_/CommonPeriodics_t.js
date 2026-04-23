// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { normalizeSnowflakeId } from './CommonHelperFuncs_t.js'
import { LogInfo, LogErr, LogDebug } from './LogMessage_t.js'
import PubSubClock_t from './PubSubClock_t.js'
import Long from 'long'
const __filename = 'CommonPeriodics_t.js'

/**
 * Common periodic tasks for PubSub nodes
 * 
 * Provides shared periodic task implementations used across nodes:
 * - Node health status reporting
 * - Expired/suspended card purging
 * - Suspended user disconnection
 * 
 * @class CommonPeriodics_t
 */
export default
class CommonPeriodics_t {
  /**
   * Creates a new CommonPeriodics_t instance
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig) 
  { 
    this.appConfig = appConfig
  }

  /**
   * Emits node health status via Socket.IO
   * 
   * Periodic task that emits a health status message via Socket.IO to indicate
   * the node is healthy. Typically runs at 1Hz (once per second).
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Emits Socket.IO event: 'node#health' with health status message
   */
  queryNodeHealth()
  {
    LogDebug(this.appConfig.meta.name, __filename, `Periodic (1hz): 'Health Status Check' Periodic Called.'`)
    this.appConfig.drivers.socket.emit('node#health', `PubSub ${this?.appConfig?.meta?.name} Node Status: HEALTHY`)
  }

  /**
   * Purges expired or suspended cards from in-memory storage
   * 
   * Periodic task that removes cards from in-memory storage if they are expired
   * (expirationEpoch <= current time) or suspended (permission level === -1).
   * Also clears socket references for purged cards. Typically runs at 1Hz.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.storage.Cards
   * - Writes to: appConfig.storage.Cards (removes expired/suspended cards)
   * - Updates socket.locals.references for users in purged card rooms
   * 
   * @example
   * // Removes cards where expirationEpoch <= current time or status.permissions.at(-1).level === -1
   */
  purgeCardPeriodic()
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Periodic (1hz): 'Expired or Suspended Card Purge' Periodic Called.`)

    // Running list of items to be purged
    let idsOfCardPurgeCandidates = []
  
    // O(n): Linear time operation
    const purgedCardSet = this.appConfig?.storage?.Cards?.filter(card => {
      // Retrieve PubSub time structure
      const pubsubClock = new PubSubClock_t(this.appConfig)

      // Perform time calculations
      const expirationEpoch = card?.meta?.expirationEpoch
      let cardExpiration    = (expirationEpoch?.low && new Long(expirationEpoch?.low, expirationEpoch?.high, expirationEpoch?.unsigned)) || expirationEpoch
      const currentTime     = pubsubClock.getDateTimeAsEpoch()

      // Take away current time from future time to determine if current time
      // has surpassed future time.
      const timeDelta     = cardExpiration - currentTime
      const isTimeExpired = timeDelta <= 0

      // Check if the current permissions of the Card is suspended - if so, remove it.
      const isSuspended = card?.status?.permissions?.at(-1)?.level === -1 // TODO: make sure this check is valid
      
      const isExpiredOrSuspended = isTimeExpired || isSuspended

      // Add Card(s) ids to set of viable object(s) to purge & disconnect
      if (isExpiredOrSuspended)
      {
        // Update IDs of Purge Cards Set
        idsOfCardPurgeCandidates = [ ...idsOfCardPurgeCandidates, card._id]

        // Fetch all sockets (locals) js-references and update their current connected states
        const io = this.appConfig.drivers.socket
        const roomId = normalizeSnowflakeId(card._id)
        io
          .in(roomId)
          .fetchSockets()
          .then(sockets => sockets?.forEach(socket => {
            try {
              // Clearing connected card/chat reference for the user
              // as the card is no-longer available for communication
              socket.locals.references.chat.chatRef = undefined
              socket.locals.references.db.cardDocRef = undefined
            } catch (_err) {
              LogErr(this.appConfig?.meta?.name, __filename, 'Failed to clear user card/chat references upon card suspension detection.')
            }
          }))
      }

      // Keep only the Cards that are still viable
      return !isExpiredOrSuspended
    })

    // Update internal state
    // Note: this does NOT break references given the nature of filter function
    if (this?.appConfig?.storage?.Cards?.length !== purgedCardSet?.length) {
      LogInfo(this.appConfig?.meta?.name, __filename, `Purged Card v. Card internal storage delta detected. Updating internal storage.`)
      this.appConfig.storage.Cards = purgedCardSet
    }
  }

  /**
   * Disconnects users with active suspensions
   * 
   * Periodic task that identifies users with active suspensions (permission level === -1)
   * and disconnects their Socket.IO connections. Only disconnects users whose
   * suspension is still active (not expired). Typically runs at 1Hz.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.storage.Users
   * - Disconnects Socket.IO connections for suspended users
   * 
   * @example
   * // Disconnects users where status.permissions.level === -1 and suspension is not expired
   */
  disconnectSuspendedUsers()
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Periodic (1hz): 'Suspended-User Purge' Periodic Called.`)
  
    // O(n): Linear time operation
    // Being used to determine new state 
    const setOfSuspendedUsers = this.appConfig?.storage?.Users?.filter(user => {
      // Retrieve PubSub time structure
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const currentEpoch = pubsubClock.getDateTimeAsEpoch()

      // Determine Expiration Level
      const permissionLevel = user?.status?.permissions?.level

      // Do not continue processing - user is not suspended
      if (permissionLevel !== -1 )
      { return false }

      // User is presumed suspended!

      // Determine Permission Expiration
      const expirationEpoch         = user?.status?.permissions?.expirationEpoch
      const expirationEpochFiltered = (expirationEpoch?.low && new Long(expirationEpoch?.low, expirationEpoch?.high, expirationEpoch?.unsigned)) || expirationEpoch

      // Take away current time from future time to determine if current time
      // has surpassed future time.
      const timeDelta = expirationEpochFiltered - currentEpoch
      const isTimeActive = timeDelta > 0 || timeDelta === -1 // either time is postive (active) or permanent (-1) (active)

      // Keep only the epoch time-active suspended users for the set for disconnect
      return isTimeActive
    })

    // Disconnect user sockets
    setOfSuspendedUsers.forEach(user => {
      const id = normalizeSnowflakeId(user?._id)
      // Log
      LogInfo(this.appConfig?.meta?.name, __filename, `User ${id} is suspended... Disconnecting sockets.`)

      // Find socket of user id and disconnect it
      io.in(id).fetchSockets().then((sockets) => sockets.forEach((socket) => socket.disconnect(true)))
    })
  }
}
