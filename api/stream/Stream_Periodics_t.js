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

const QUALITY_BUCKET_KEYS = Object.freeze([
  '480p_60fps',
  '480p_120fps',
  '720p_60fps',
  '720p_120fps',
  '1080p_60fps',
  '1080p_120fps',
  '1440p_60fps',
  '1440p_120fps',
  '2160p_60fps',
  '2160p_120fps'
])

const buildWatchSecondsDebitPipeline = (take) => {
  const set = {}

  QUALITY_BUCKET_KEYS.forEach((qualityKey, i) => {
    const secsToDebit = take[i] || 0
    if (!secsToDebit) return

    set[`status.balances.watchSeconds.${qualityKey}`] = {
      $max: [
        0,
        {
          $subtract: [
            { $ifNull: [`$status.balances.watchSeconds.${qualityKey}`, 0] },
            secsToDebit
          ]
        }
      ]
    }
  })

  return [{ $set: set }]
}

const applyLocalWatchSecondsDebit = (watchSeconds, take) => {
  if (!watchSeconds) return

  QUALITY_BUCKET_KEYS.forEach((qualityKey, i) => {
    const secsToDebit = take[i] || 0
    if (!secsToDebit) return

    watchSeconds[qualityKey] = Math.max(0, (+watchSeconds[qualityKey] || 0) - secsToDebit)
  })
}

const buildWatchSecondsTake = ({ balances, seconds, qualityKey }) => {
  const bal = QUALITY_BUCKET_KEYS.map(k => +(balances?.[k] || 0))
  const take = QUALITY_BUCKET_KEYS.map(() => 0)
  const preferredIndex = Math.max(0, QUALITY_BUCKET_KEYS.indexOf(qualityKey))
  const orderedIndexes = [
    preferredIndex,
    ...QUALITY_BUCKET_KEYS.map((_, i) => i).filter(i => i > preferredIndex).reverse(),
    ...QUALITY_BUCKET_KEYS.map((_, i) => i).filter(i => i < preferredIndex).reverse()
  ].filter((i, idx, arr) => i >= 0 && arr.indexOf(i) === idx)

  let leftoverSec = seconds
  for (const i of orderedIndexes) {
    if (leftoverSec <= 0) break
    const t = Math.min(bal[i], leftoverSec)
    if (t > 0) { take[i] = t; leftoverSec -= t }
  }

  return { take, consumed: take.reduce((s, n) => s + n, 0), leftoverSec }
}

const getPendingQualityEntries = (acc) => {
  const byQuality = acc.pending_by_quality && typeof acc.pending_by_quality === 'object'
    ? Object.entries(acc.pending_by_quality)
      .map(([qualityKey, seconds]) => [qualityKey, Math.floor(+seconds || 0)])
      .filter(([qualityKey, seconds]) => QUALITY_BUCKET_KEYS.includes(qualityKey) && seconds > 0)
    : []

  if (byQuality.length) return byQuality

  const legacyPending = Math.floor(+acc.pending_pool || 0)
  return legacyPending > 0 ? [[QUALITY_BUCKET_KEYS.at(-1), legacyPending]] : []
}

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
 * @param {Object} CONFIGURATION.storage - In-memory storage (Content, Streams, Users, WatchSeconds Map, Layouts, etc.)
 * @param {Object} CONFIGURATION.cache - In-memory cache
 * @param {Object} CONFIGURATION.drivers - External service drivers (socket, http, etc.)
 * @param {Object} CONFIGURATION.parentComp - Parent component reference (Session node)
 *
 * @example
 * const streamPeriodics = new Stream_Periodics_t({
 *   meta: { name: 'Stream', ip: '127.0.0.1', port: 3005, rootDir: '/path/to/stream' },
 *   storage: { Content: [], Streams: [], Users: [], WatchSeconds: new Map(), Layouts: [] },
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
   * Registers common periodics (suspended user disconnection, content purging, health checks)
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
    this.registerPeriodic({ onTick: this.commonPeriodics.purgeContentPeriodic.bind(this.commonPeriodics) })     // (default) callback frequency (1hz)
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
   * have no remaining watch-seconds in any quality bucket. Content owners (OPs) are exempt from ejection.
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
   * - Requires at least 1 second of watch-time in any quality bucket to remain connected
   * - Content owners (OPs) are never ejected regardless of watch-seconds balance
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
      if (!socket?.connected) { continue }

      // refs
      const usersWatchSeconds = socket?.locals?.references?.db?.userDocRef?.status?.balances?.watchSeconds || {} // fetch connected sockets user docs current watch-seconds ref
      const MIN_WATCH_SECONDS = 1                                                                          // 1 second at least required for any quality bucket to be consumed
      const hasTime = Object.values(usersWatchSeconds).some(s => s > MIN_WATCH_SECONDS)                    // if any quality bucket meets required threshold - continue on
      const streamRef = socket?.locals?.references?.stream?.streamRef
      const isStreamJoined = !!streamRef
      const isOP = normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id) === normalizeSnowflakeId(streamRef?.meta?.contentRef?.meta?.poster?.uuid)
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
   * Tracks elapsed time for every active video consumer and accumulates watch-seconds
   * by delivered quality. Uses nearest-second rounding and carries sub-second remainder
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
   * - Increments once per active video consumer (not paused, seen within 8 seconds)
   * - Accumulates whole seconds only, carries remainder for next tick
   * - Does not persist to database (handled by flushWatchSecondsToDB)
   */
  async incrementWatchSeconds() {
    const now = Date.now()
    const ACTIVE_WINDOW_MS = 8000

    for (const [, acc] of this.appConfig.storage.WatchSeconds) {
      if (acc.lastTickAt == null) acc.lastTickAt = now

      const activeVideoConsumers = Array
        .from(acc.consumers.values())
        .filter(st => st.kind === 'video' && !st.paused && (now - (st.lastPktAt || 0)) < ACTIVE_WINDOW_MS)

      if (!activeVideoConsumers.length) { acc.lastTickAt = now; continue }

      acc.pending_by_quality = acc.pending_by_quality || {}
      activeVideoConsumers.forEach(st => {
        const elapsedMs = now - (st.lastAccruedAt || now)
        if (elapsedMs < 1000) return
        const wholeSec = Math.floor(elapsedMs / 1000)
        const qualityKey = QUALITY_BUCKET_KEYS.includes(st.qualityKey) ? st.qualityKey : QUALITY_BUCKET_KEYS[0]
        acc.pending_by_quality[qualityKey] = (+acc.pending_by_quality[qualityKey] || 0) + wholeSec
        st.lastAccruedAt = (st.lastAccruedAt || now) + wholeSec * 1000
      })
      acc.pending_pool = Object.values(acc.pending_by_quality).reduce((sum, secs) => sum + (+secs || 0), 0)
      acc.lastTickAt = now
    }
  }

  /**
   * Flushes pending watch-seconds to MongoDB by effective delivered quality
   *
   * Consumes pending watch-seconds from in-memory accumulators and applies them to
   * MongoDB. User balances fund the delivered quality from the matching bucket first,
   * then higher/lower available buckets. Content and WatchSeconds usage are recorded
   * against the effective delivered quality.
   *
   * Runs at: Every 30 seconds
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.WatchSeconds (Map)
   * - Makes HTTP requests to: MDBIN node (bulk update endpoint)
   * - Writes to: MongoDB (User, Content, WatchSeconds documents)
   * - Updates: Local storage references (userDocRef, contentDocRef watch-seconds balances)
   * - Emits socket events: 'sync#user' to Session node for affected users
   *
   * @note
   * - Consumes from a working balance snapshot to avoid reusing the same seconds
   *   across multiple pending quality buckets in one flush.
   * - Uses bulk update operations for efficiency
   * - Updates local references after successful database commit
   * - Leftover seconds remain in pending_pool for next flush
   */
  async flushWatchSecondsToDB() {
    const { API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env

    const ops = []
    const afterCommit = []

    for (const [, acc] of this.appConfig.storage.WatchSeconds) {
      const { userDocRef, contentDocRef } = acc
      if (!userDocRef?._id || !contentDocRef?._id) continue

      const uuid = normalizeSnowflakeId(userDocRef._id)
      const cuid = normalizeSnowflakeId(contentDocRef._id)
      const pendingEntries = getPendingQualityEntries(acc)
      if (!pendingEntries.length) continue
      const workingBalances = { ...(userDocRef.status?.balances?.watchSeconds || {}) }

      for (const [qualityKey, need] of pendingEntries) {
        const { take, consumed, leftoverSec } = buildWatchSecondsTake({
          balances: workingBalances,
          seconds: need,
          qualityKey
        })
        if (consumed <= 0) continue
        applyLocalWatchSecondsDebit(workingBalances, take)

        const contentInc = { [`status.balances.watchSeconds.${qualityKey}`]: consumed }
        const wsInc = { [`watchSeconds.${qualityKey}`]: consumed }

        ops.push({ model: 'User', op: 'updateOne', filter: { _id: uuid }, update: buildWatchSecondsDebitPipeline(take), options: { upsert: true } })
        ops.push({ model: 'Content', op: 'updateOne', filter: { _id: cuid }, update: { $inc: contentInc }, options: { upsert: true } })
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
          acc.pending_by_quality = acc.pending_by_quality || {}
          acc.pending_by_quality[qualityKey] = leftoverSec
          acc.pending_pool = Object.values(acc.pending_by_quality).reduce((sum, secs) => sum + (+secs || 0), 0)

          // update local user/content refs
          const userWS = acc.userDocRef?.status?.balances?.watchSeconds
          const contentWS = acc.contentDocRef?.status?.balances?.watchSeconds
          applyLocalWatchSecondsDebit(userWS, take)
          contentWS[qualityKey] = (+contentWS[qualityKey] || 0) + consumed

          LogInfo('Stream', 'Stream_Periodics_t.js', 'uuid:', uuid)
          LogInfo('Stream', 'Stream_Periodics_t.js', 'ws:', Object.values(userWS).join(', '))

          LogInfo('Stream', 'Stream_Periodics_t.js', 'cuid:', cuid)
          LogInfo('Stream', 'Stream_Periodics_t.js', 'ws:', Object.values(contentWS).join(', '))

          // notify clients (optional)
          this.appConfig.childComps?.session?.io?.emit?.('sync#user', { _id: uuid })
        })
      }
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
   * - Writes to: MongoDB (User, Content, WatchSeconds documents, if pending seconds exist)
   * - Deletes from: this.appConfig.storage.WatchSeconds (removes expired accumulators)
   *
   * @note
   * - Only processes accumulators with expiresAt < current time
   * - Flushes pending seconds using same logic as flushWatchSecondsToDB
   * - Always removes expired accumulators to prevent memory leaks
   * - Uses same effective-quality funding logic as flushWatchSecondsToDB
   */
  async pruneExpiredWatchSeconds() {
    const { API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env

    const now = Date.now()
    const ops = []
    const drop = []

    for (const [key, acc] of this.appConfig.storage.WatchSeconds) {
      if (!acc.expiresAt || now < acc.expiresAt) continue

      const hasIds = acc.userDocRef?._id && acc.contentDocRef?._id
      const pendingEntries = getPendingQualityEntries(acc)
      if (pendingEntries.length && hasIds) {
        const uuid = normalizeSnowflakeId(acc.userDocRef._id)
        const cuid = normalizeSnowflakeId(acc.contentDocRef._id)
        const workingBalances = { ...(acc.userDocRef?.status?.balances?.watchSeconds || {}) }

        for (const [qualityKey, need] of pendingEntries) {
          const { take, consumed } = buildWatchSecondsTake({
            balances: workingBalances,
            seconds: need,
            qualityKey
          })
          if (consumed <= 0) continue
          applyLocalWatchSecondsDebit(workingBalances, take)

          const contentInc = { [`status.balances.watchSeconds.${qualityKey}`]: consumed }
          const wsInc = { [`watchSeconds.${qualityKey}`]: consumed }

          ops.push({ model: 'User',  op: 'updateOne', filter: { _id: uuid }, update: buildWatchSecondsDebitPipeline(take), options: { upsert: true } })
          ops.push({ model: 'Content',  op: 'updateOne', filter: { _id: cuid }, update: { $inc: contentInc }, options: { upsert: true } })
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