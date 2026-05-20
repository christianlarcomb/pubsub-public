// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import PeriodicsScheduler_t     from './ps_modules/PeriodicsScheduler_t.js'
import CommonPeriodics_t        from './ps_modules/CommonPeriodics_t.js'
import PubSubClock_t            from './ps_modules/PubSubClock_t.js'
import { LogInfo }              from './ps_modules/LogMessage_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Session_Periodics_t.js'

// Scheduling periodic tasks
// Note: Event emit computational time is O(1) ensuring cron job completion before stacked periodic(s) start/conclude.
//       Complex computational tasks should be placed within event handlers to prevent memory issues.
const MIN_PERIODIC_TIME = '0 * * * * *' // callback frequency (0.016hz) (1min)
const SEC_PERIODIC_TIME = '* * * * * *' // callback frequency (1hz) (1sec)

/**
 * Session Periodics - Scheduled periodic tasks for Session node
 *
 * This class extends PeriodicsScheduler_t to provide scheduled periodic tasks for the Session microservice.
 * It handles data synchronization to child nodes (Chat, Stream, Core) and user permission restoration.
 *
 * @class Session_Periodics_t
 * @extends {PeriodicsScheduler_t}
 *
 * @param {Object} CONFIGURATION - Application configuration object
 * @param {Object} CONFIGURATION.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} CONFIGURATION.storage - In-memory storage (Content, Users, Reports, Suggestions, etc.)
 * @param {Object} CONFIGURATION.cache - In-memory cache (SessionBatchData)
 * @param {Object} CONFIGURATION.drivers - External service drivers (socket, http, etc.)
 * @param {Object} SOCKETWARE - Reference to Session_Socketware_t instance for permission restoration
 *
 * @example
 * const sessionPeriodics = new Session_Periodics_t({
 *   meta: { name: 'Session', ip: '127.0.0.1', port: 3002, rootDir: '/path/to/session' },
 *   storage: { Content: [], Users: [], Reports: [], Suggestions: [] },
 *   cache: { SessionBatchData: {} },
 *   drivers: { socket: io }
 * }, socketwareInstance)
 */
export default
class Session_Periodics_t extends PeriodicsScheduler_t {
  /**
   * Creates an instance of Session_Periodics_t
   *
   * @param {Object} CONFIGURATION - Application configuration object
   * @param {Object} SOCKETWARE - Reference to Session_Socketware_t instance
   */
  constructor (CONFIGURATION, SOCKETWARE)
  {
    super(CONFIGURATION)

    this.commonPeriodics = new CommonPeriodics_t(CONFIGURATION)
    this.socketware = SOCKETWARE
  }

  /**
   * Initializes periodic task registrations
   *
   * Registers common periodics (suspended user disconnection, content purging, health checks)
   * and Session-specific periodics (data synchronization, permission restoration).
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers periodic tasks via this.registerPeriodic()
   * - Common periodics run at 1hz (every second)
   * - User/Content data sync runs at 0.016hz (every minute)
   * - Session batch data sync runs at 1hz (every second)
   * - Permission restoration runs at 1hz (every second)
   */
  initialize ()
  {
    // Common Periodic Registrations
    this.registerPeriodic({ onTick: this.commonPeriodics.disconnectSuspendedUsers.bind(this.commonPeriodics) }) // (default) callback frequency (1hz)
    this.registerPeriodic({ onTick: this.commonPeriodics.purgeContentPeriodic.bind(this.commonPeriodics) })     // (default) callback frequency (1hz)
    this.registerPeriodic({ onTick: this.commonPeriodics.queryNodeHealth.bind(this.commonPeriodics) })          // (default) callback frequency (1hz)

    // Session-Specific Periodic Registrations
    // # Pusher User Data to Connected Nodes
    this.registerPeriodic({ cronTime: MIN_PERIODIC_TIME, onTick: this.emitUserDataPeriodic.bind(this) }) // callback frequency (0.016hz)
    // # Push content Data to Connected Nodes
    this.registerPeriodic({ cronTime: MIN_PERIODIC_TIME, onTick: this.emitContentDataPeriodic.bind(this) }) // callback frequency (0.016hz)
    // # Push session-batch data to Connected Nodes
    this.registerPeriodic({ cronTime: SEC_PERIODIC_TIME, onTick: this.emitSessionBatchDataPeriodic.bind(this) }) // callback frequency (1hz)
    // # Reset user permissions to 'default' AFTER suspension expiration.
    this.registerPeriodic({ onTick: this.restoreUserPermissions.bind(this) }) // (default) callback frequency (1hz)
  }

  /**
   * Emits User data to connected Chat and Stream nodes
   *
   * Broadcasts all User documents from Session storage to child nodes (Chat, Stream)
   * for state synchronization. This ensures child nodes have up-to-date user information.
   *
   * Runs at: 0.016hz (every minute)
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Users
   * - Emits socket events: 'query.all#user-ack' to 'pubsub:chat' and 'pubsub:stream' rooms
   *
   * @note
   * - May not be necessary in the future once system stability is guaranteed
   * - Event emit computational time is O(1)
   */
  emitUserDataPeriodic ()
  {
    LogInfo('Session', __filename, 'Periodic (0.016hz): Emitting User data to Voice/Chat nodes.')
    this.appConfig.drivers.socket
      .to('pubsub:chat')
      .to('pubsub:stream')
      .emit('query.all#user-ack', this.appConfig.storage.Users, {self: true})
  }

  /**
   * Emits Content data to connected Chat and Stream nodes
   *
   * Broadcasts all Content documents from Session storage to child nodes (Chat, Stream)
   * for state synchronization. This ensures child nodes have up-to-date content information.
   *
   * Runs at: 0.016hz (every minute)
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Content
   * - Emits socket events: 'query.all#content-ack' to 'pubsub:chat' and 'pubsub:stream' rooms
   *
   * @note
   * - May not be necessary in the future once system stability is guaranteed
   * - Event emit computational time is O(1)
   */
  emitContentDataPeriodic ()
  {
    LogInfo('Session', __filename, 'Periodic (0.016hz): Emitting Content data to Voice/Chat nodes.')
    this.appConfig.drivers.socket
      .to('pubsub:chat')
      .to('pubsub:stream')
      .emit('query.all#content-ack', this.appConfig.storage.Content, {self: true})
  }

  /**
   * Emits Session Batch Data to connected nodes
   *
   * Broadcasts Session Batch Data (session hash and device count) to child nodes
   * (Chat, Stream, Core) for session validation and device limit enforcement.
   *
   * Runs at: 1hz (every second)
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.SessionBatchData
   * - Emits socket events: 'query.all#sbd-ack' to 'pubsub:chat', 'pubsub:stream', and 'pubsub:core' rooms
   *
   * @note
   * - May not be necessary in the future once system stability is guaranteed
   * - Event emit computational time is O(1)
   */
  emitSessionBatchDataPeriodic ()
  {
    LogInfo('Session', __filename, 'Periodic (1hz): Emitting Session Batch Data to nodes.')
    this.appConfig.drivers.socket
      .to('pubsub:chat')
      .to('pubsub:stream')
      .to('pubsub:core')
      .emit('query.all#sbd-ack', this?.appConfig?.cache?.SessionBatchData, { self: true })
  }

  /**
   * Restores user permissions to default after suspension expiration
   *
   * Scans all users in storage and identifies those with expired permission suspensions.
   * For each expired user, calls ResetUserPermissionsViaMDBIN to restore default permissions (level 0).
   *
   * Runs at: 1hz (every second)
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Users
   * - Makes HTTP requests to: MDBIN node (via this.socketware.ResetUserPermissionsViaMDBIN)
   * - Updates: User documents in MongoDB and local storage
   *
   * @note
   * - This operation is O(n) where n is the number of users in storage
   * - Users with expirationEpoch === -1 are never automatically restored (permanent suspensions)
   * - Uses PubSubClock_t for time calculations
   */
  restoreUserPermissions ()
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Periodic (1hz): 'User Permission Restoration' Periodic Called.`)

    // O(n): Linear time operation
    const candidateUsersForPermissionRestore = this.appConfig?.storage?.Users?.filter(user => {
      // Retrieve PubSub time structure
      const pubsubClock = new PubSubClock_t(this.appConfig)

      // Retrieve necessary vars
      const expirationEpoch = user?.status?.permissions?.at(-1)?.expirationEpoch
      const permissionsExp  = normalizeSnowflakeId(expirationEpoch, 'number')
      const currentTime     = pubsubClock.getDateTimeAsEpoch()

      // If expiration is -1, never systematically restore permissions &
      // do not have them be apart of permission restoration list
      if (permissionsExp === -1)
      { return false }

      // Take away current time from future time to determine if current time
      // has surpassed future time.
      const isExpired = (permissionsExp - currentTime) <= 0

      // Return only expired-permission-level users to be restored to default permissions.
      return isExpired
    })

    // Update each user that needs to have their documents updated.
    candidateUsersForPermissionRestore.forEach(async user => {
      // Leveraging calls present in socketware implementation for Sessions node
      await this.socketware.ResetUserPermissionsViaMDBIN(user._id)
    })
  }
}
