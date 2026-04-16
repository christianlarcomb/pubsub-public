// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import PeriodicsScheduler_t from './ps_modules/PeriodicsScheduler_t.js'
import CommonPeriodics_t    from './ps_modules/CommonPeriodics_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'
import axios from 'axios'
import { LogErr, LogInfo } from './ps_modules/LogMessage_t.js'

const __filename = 'Stream_Periodics_t.js'

// Scheduling periodic tasks
// Note: Event emit computational time is O(1) ensuring cron job completion before stacked periodic(s) start/conclude.
//       Complex computational tasks should be placed within event handlers to prevent memory issues.
// const MIN_PERIODIC_TIME = '0 * * * * *' // callback frequency (0.016hz)

/**
 * Stream Periodics - Scheduled periodic tasks for Stream node
 * 
 * This class extends PeriodicsScheduler_t to provide scheduled periodic tasks for the Stream microservice.
 * It handles watch-seconds management (ejection, increment, flush, pruning) for stream viewing time tracking.
 * 
 * @class Stream_Periodics_t
 * @extends {PeriodicsScheduler_t}
 * 
 * @param {Object} CONFIGURATION - Application configuration object
 * @param {Object} CONFIGURATION.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} CONFIGURATION.storage - In-memory storage (Cards, Streams, Users, WatchSeconds Map, Layouts, etc.)
 * @param {Object} CONFIGURATION.cache - In-memory cache
 * @param {Object} CONFIGURATION.drivers - External service drivers (socket, http, etc.)
 * @param {Object} CONFIGURATION.parentComp - Parent component reference (Session node)
 * 
 * @example
 * const streamPeriodics = new Stream_Periodics_t({
 *   meta: { name: 'Stream', ip: '127.0.0.1', port: 3005, rootDir: '/path/to/stream' },
 *   storage: { Cards: [], Streams: [], Users: [], WatchSeconds: new Map(), Layouts: [] },
 *   cache: {},
 *   drivers: { socket: io },
 *   parentComp: sessionNode
 * })
 */
export default
class Stream_Periodics_t extends PeriodicsScheduler_t {
  /**
   * Creates an instance of Stream_Periodics_t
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
   * Registers common periodics (suspended user disconnection, card purging, health checks)
   * and Stream-specific periodics (watch-seconds management).
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers periodic tasks via this.registerPeriodic()
   * - Common periodics run at 1hz (every second)
   * - User ejection runs every 1 second
   * - Watch-seconds increment runs every 5 seconds
   * - Watch-seconds flush/prune run every 30 seconds
   */
  initialize ()
  {
    // Common Periodic Registrations
    this.registerPeriodic({ onTick: this.commonPeriodics.disconnectSuspendedUsers.bind(this.commonPeriodics) }) // (default) callback frequency (1hz)
    this.registerPeriodic({ onTick: this.commonPeriodics.purgeCardPeriodic.bind(this.commonPeriodics) })        // (default) callback frequency (1hz)
    this.registerPeriodic({ onTick: this.commonPeriodics.queryNodeHealth.bind(this.commonPeriodics) })          // (default) callback frequency (1hz)

    // Watch-Seconds Periodic Regsitrations
    this.registerPeriodic({ cronTime: '*/1 * * * * *',  onTick: this.ejectUsersWithDiminishedWatchSeconds.bind(this) }) // every 1  seconds
    this.registerPeriodic({ cronTime: '*/5 * * * * *',  onTick: this.incrementWatchSeconds.bind(this) })                // every 5  seconds
    this.registerPeriodic({ cronTime: '*/30 * * * * *', onTick: this.flushWatchSecondsToDB.bind(this) })                // every 30 seconds
    this.registerPeriodic({ cronTime: '*/30 * * * * *', onTick: this.pruneExpiredWatchSeconds.bind(this) })             // every 30 seconds
  }

  /**
   * Ejects users from streams when they have insufficient watch-seconds
   * 
   * Scans all connected sockets and disconnects users who have joined a stream but
   * have no remaining watch-seconds in any tier. Card owners (OPs) are exempt from ejection.
   * 
   * Runs at: Every 1 second
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.drivers.socket.sockets, socket.locals.references
   * - Emits socket events: 'watch-seconds-depleted' to affected users
   * - Disconnects sockets: Calls teardownPeer() to remove users from SFU rooms
   * 
   * @note
   * - Requires at least 1 second of watch-time in any tier to remain connected
   * - Card owners (OPs) are never ejected regardless of watch-seconds balance
   * - Only processes connected sockets
   */
  async ejectUsersWithDiminishedWatchSeconds() {
    // useful ref
    const io = this.appConfig.drivers.socket
    const socketWare = this.appConfig.parentComp.socketWare
  
    // iterateo over established sockets
    for (const [_id, socket] of io?.sockets?.sockets)
    {
      // ignore non-connected sockets.
      if (!socket?.connected) { return }
      
      // refs
      const usersWatchSeconds = socket?.locals?.references?.db?.userDocRef?.status?.balances?.watchSeconds // fetch connected sockets user docs current watch-seconds ref
      const MIN_WATCH_SECONDS = 1                                                                          // 1 second at least required for any tier to be consumed (since this periodic takes 1 second to fire)
      const hasTime = Object.values(usersWatchSeconds).some(s => s > MIN_WATCH_SECONDS)                    // if any time of any tier meets required threshold - continue on
      const streamRef = socket.locals.references.stream.streamRef
      const isStreamJoined = !!streamRef
      const isOP = normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id) === normalizeSnowflakeId(streamRef?.meta?.cardRef?.meta?.poster?.uuid)
      const isDisconnectReady = !hasTime && isStreamJoined && !isOP
      
      // handle no-time avail and joined to a stream
      if (isDisconnectReady) {
        socket?.emit('watch-seconds-depleted')
        socketWare?.teardownPeer(socket) // disconnects someone from sfu (room)
      }
    }
  }

  /**
   * Increments watch-seconds in-memory accumulator for active stream consumers
   * 
   * Tracks elapsed time for active primary consumers and accumulates watch-seconds
   * in a pending pool. Uses nearest-second rounding and carries sub-second remainder
   * to the next tick for accuracy.
   * 
   * Runs at: Every 5 seconds
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.WatchSeconds (Map)
   * - Writes to: this.appConfig.storage.WatchSeconds[].pending_pool, lastTickAt
   * 
   * @note
   * - Only increments for active primary consumers (not paused, seen within 8 seconds)
   * - Accumulates whole seconds only, carries remainder for next tick
   * - Does not persist to database (handled by flushWatchSecondsToDB)
   */
  async incrementWatchSeconds() {
    const now = Date.now()
    const ACTIVE_WINDOW_MS = 8000

    for (const [, acc] of this.appConfig.storage.WatchSeconds) {
      // pick an active primary consumer seen recently
      let active = null
      for (const st of acc.consumers.values()) {
        if (!st.paused && st.isPrimary && (now - (st.lastPktAt || 0)) < ACTIVE_WINDOW_MS) { active = st; break }
      }
      if (!active) continue

      if (acc.lastTickAt == null) { acc.lastTickAt = now; continue }

      const elapsedMs = now - acc.lastTickAt
      if (elapsedMs < 1000) continue

      const wholeSec = Math.floor(elapsedMs / 1000)
      acc.pending_pool = (+acc.pending_pool || 0) + wholeSec
      acc.lastTickAt += wholeSec * 1000 // keep sub-second remainder for next tick
    }
  }

  /**
   * Flushes pending watch-seconds to MongoDB (highest tier → lowest)
   * 
   * Consumes pending watch-seconds from in-memory accumulators and applies them to
   * MongoDB. Consumes from highest tier (tier 6) to lowest (tier 1), keeping any leftover
   * seconds in the pending pool. Updates User, Card, and WatchSeconds documents.
   * 
   * Runs at: Every 30 seconds
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.WatchSeconds (Map)
   * - Makes HTTP requests to: MDBIN node (bulk update endpoint)
   * - Writes to: MongoDB (User, Card, WatchSeconds documents)
   * - Updates: Local storage references (userDocRef, cardDocRef watch-seconds balances)
   * - Emits socket events: 'sync#user' to Session node for affected users
   * 
   * @note
   * - Consumes from highest tier first (tier 6 → tier 5 → tier 4 → tier 3 → tier 2 → tier 1)
   * - Uses bulk update operations for efficiency
   * - Updates local references after successful database commit
   * - Leftover seconds remain in pending_pool for next flush
   */
  async flushWatchSecondsToDB() {
    const { API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env

    const ops = []
    const afterCommit = []

    for (const [, acc] of this.appConfig.storage.WatchSeconds) {
      const need = Math.floor(+acc.pending_pool || 0)
      if (need <= 0) continue

      const { userDocRef, cardDocRef } = acc
      if (!userDocRef?._id || !cardDocRef?._id) continue

      const uuid = normalizeSnowflakeId(userDocRef._id)
      const cuid = normalizeSnowflakeId(cardDocRef._id)

      const b = userDocRef.status?.balances?.watchSeconds
      const DB_KEYS = ['tier_1', 'tier_2', 'tier_3', 'tier_4', 'tier_5', 'tier_6']
      const bal = DB_KEYS.map(k => +(b?.[k] || 0))
      const take = [0, 0, 0, 0, 0, 0]

      // consume highest → lowest
      let leftoverSec = need
      for (let i = 5; i >= 0 && leftoverSec > 0; i--) {
        const t = Math.min(bal[i], leftoverSec)
        if (t > 0) { take[i] = t; leftoverSec -= t }
      }

      const consumed = take.reduce((s, n) => s + n, 0)
      if (consumed <= 0) continue

      const cardInc = {}, userDec = {}, wsInc = {}
      for (let i = 0; i < 6; i++) if (take[i]) {
        const k = DB_KEYS[i]
        cardInc[`status.balances.watchSeconds.${k}`] = take[i]
        userDec[`status.balances.watchSeconds.${k}`] = -take[i]
        wsInc[`watchSeconds.${k}`] = take[i]
      }

      ops.push({ model: 'User', op: 'updateOne', filter: { _id: uuid }, update: { $inc: userDec }, options: { upsert: true } })
      ops.push({ model: 'Card', op: 'updateOne', filter: { _id: cuid }, update: { $inc: cardInc }, options: { upsert: true } })
      ops.push({
        model: 'WatchSeconds',
        op: 'updateOne',
        filter: { _id: { uuid, cuid } },
        update: {
          $inc: wsInc,
          $setOnInsert: { first_seen_at: new Date() },
          $set: { last_updated_at: new Date() }
        },
        options: { upsert: true }
      })

      afterCommit.push(() => {
        acc.pending_pool = leftoverSec

        // update local user/card refs
        const userWS = acc.userDocRef?.status?.balances?.watchSeconds
        const cardWS = acc.cardDocRef?.status?.balances?.watchSeconds
        for (let i = 0; i < 6; i++) {
          const k = DB_KEYS[i]
          const v = take[i] || 0
          if (!v) continue
          userWS[k] -= v
          cardWS[k] += v
        }

        LogInfo('Stream', 'Stream_Periodics_t.js', 'uuid:', uuid)
        LogInfo('Stream', 'Stream_Periodics_t.js', 'ws:', Object.values(userWS).join(', '))

        LogInfo('Stream', 'Stream_Periodics_t.js', 'cuid:', cuid)
        LogInfo('Stream', 'Stream_Periodics_t.js', 'ws:', Object.values(cardWS).join(', '))

        // notify clients (optional)
        this.appConfig.childComps?.session?.io?.emit?.('sync#user', { _id: uuid })
      })
    }

    if (!ops.length) return

    try {
      await axios.post(
        `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`,
        { ops },
        { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      )
      for (const f of afterCommit) f()
    } catch (err) {
      LogErr('Stream', 'Stream_Periodics_t.js', `bulk flush failed: ${err?.message || err}`)
    }
  }

  /**
   * Prunes expired watch-seconds accumulators and flushes remaining pending seconds
   * 
   * Identifies expired watch-seconds accumulators (based on expiresAt timestamp) and
   * attempts to flush any remaining pending seconds before garbage collecting the
   * accumulator. This prevents memory leaks from abandoned accumulators.
   * 
   * Runs at: Every 30 seconds
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.WatchSeconds (Map)
   * - Makes HTTP requests to: MDBIN node (bulk update endpoint, if pending seconds exist)
   * - Writes to: MongoDB (User, Card, WatchSeconds documents, if pending seconds exist)
   * - Deletes from: this.appConfig.storage.WatchSeconds (removes expired accumulators)
   * 
   * @note
   * - Only processes accumulators with expiresAt < current time
   * - Flushes pending seconds using same logic as flushWatchSecondsToDB
   * - Always removes expired accumulators to prevent memory leaks
   * - Uses same tier consumption logic (highest → lowest)
   */
  async pruneExpiredWatchSeconds() {
    const { API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env

    const now = Date.now()
    const ops = []
    const drop = []

    for (const [key, acc] of this.appConfig.storage.WatchSeconds) {
      if (!acc.expiresAt || now < acc.expiresAt) continue

      const need = Math.floor(+acc.pending_pool || 0)
      const hasIds = acc.userDocRef?._id && acc.cardDocRef?._id
      if (need > 0 && hasIds) {
        const uuid = normalizeSnowflakeId(acc.userDocRef._id)
        const cuid = normalizeSnowflakeId(acc.cardDocRef._id)

        const b = acc.userDocRef?.status?.balances?.watchSeconds || {}
        const DB_KEYS = ['tier_1', 'tier_2', 'tier_3', 'tier_4', 'tier_5', 'tier_6']
        const bal = DB_KEYS.map(k => +(b[k] || 0))
        const take = [0, 0, 0, 0, 0, 0]

        let leftoverSec = need
        for (let i = 5; i >= 0 && leftoverSec > 0; i--) {
          const t = Math.min(bal[i], leftoverSec)
          if (t > 0) { take[i] = t; leftoverSec -= t }
        }

        if (take.some(v => v > 0)) {
          const cardInc = {}, userDec = {}, wsInc = {}
          for (let i = 0; i < 6; i++) if (take[i]) {
            const k = DB_KEYS[i]
            cardInc[`status.balances.watchSeconds.${k}`] = take[i]
            userDec[`status.balances.watchSeconds.${k}`] = -take[i]
            wsInc  [`watchSeconds.${k}`]                 = take[i]
          }
          ops.push({ model: 'User',  op: 'updateOne', filter: { _id: uuid }, update: { $inc: userDec }, options: { upsert: true } })
          ops.push({ model: 'Card',  op: 'updateOne', filter: { _id: cuid }, update: { $inc: cardInc }, options: { upsert: true } })
          ops.push({
            model: 'WatchSeconds',
            op: 'updateOne',
            filter: { _id: { uuid, cuid } },
            update: { $inc: wsInc, $setOnInsert: { first_seen_at: new Date() }, $set: { last_updated_at: new Date() } },
            options: { upsert: true }
          })
        }
      }

      // always drop expired accumulator to avoid leaks
      drop.push(key)
    }

    if (ops.length) {
      try {
        await axios.post(
          `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`,
          { ops },
          { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
        )
      } catch (err) {
        LogErr('Stream', 'Stream_Periodics_t.js', `prune flush failed: ${err?.message || err}`)
      }
    }

    for (const k of drop) this.appConfig.storage.WatchSeconds.delete(k)
  }
}