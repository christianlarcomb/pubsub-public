// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

//
import PeriodicsScheduler_t from './ps_modules/PeriodicsScheduler_t.js'
import CommonPeriodics_t    from './ps_modules/CommonPeriodics_t.js'
import { LogErr, LogInfo }  from './ps_modules/LogMessage_t.js'
import { stripe } from './main.js'

const __filename = 'PayIn_Periodics_t.js'

/**
 * PayIn Periodics - Scheduled periodic tasks for PayIn node
 * 
 * This class extends PeriodicsScheduler_t to provide scheduled periodic tasks for the PayIn microservice.
 * It handles transaction reconciliation, transaction hydration/completion, and snapshot persistence.
 * 
 * @class PayIn_Periodics_t
 * @extends {PeriodicsScheduler_t}
 * 
 * @param {Object} CONFIGURATION - Application configuration object
 * @param {Object} CONFIGURATION.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} CONFIGURATION.storage - In-memory storage (Transactions array)
 * @param {Object} CONFIGURATION.cache - In-memory cache
 * @param {Object} CONFIGURATION.drivers - External service drivers (socket, http, etc.)
 * @param {Object} apiWare - Reference to PayIn_APIware_t instance for transaction processing
 * 
 * @example
 * const payInPeriodics = new PayIn_Periodics_t({
 *   meta: { name: 'PayIn', ip: '127.0.0.1', port: 3004, rootDir: '/path/to/payin' },
 *   storage: { Transactions: [] },
 *   cache: {},
 *   drivers: { socket: io, http: http }
 * }, payInAPIware)
 */
export default
class PayIn_Periodics_t extends PeriodicsScheduler_t {
  /**
   * Creates an instance of PayIn_Periodics_t
   * 
   * @param {Object} CONFIGURATION - Application configuration object
   * @param {Object} apiWare - Reference to PayIn_APIware_t instance
   */
  constructor (CONFIGURATION, apiWare) {
    super(CONFIGURATION)
    this.apiWare = apiWare
    this.commonPeriodics = new CommonPeriodics_t(CONFIGURATION)
  }

  /**
   * Initializes periodic task registrations
   * 
   * Registers node health checks, transaction reconciliation, transaction hydration/completion,
   * and snapshot persistence.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers periodic tasks via this.registerPeriodic()
   * - Health check runs at 1hz (every second)
   * - Orphan scrubber runs every 15 minutes
   * - Transaction hydrator/completer runs every 10 seconds
   * - Snapshot flush runs every 30 seconds
   */
  initialize () {
    // node health
    this.registerPeriodic({ onTick: this.commonPeriodics.queryNodeHealth.bind(this.commonPeriodics) })

    // cross-environment hydrator/completer: poll + push through same pipeline. every 10s
    this.registerPeriodic({ cronTime: '*/10 * * * * *', onTick: this.hydrateAndFinalizeTransactions.bind(this) })

    // evict transactions that were started but never completed within 5 minutes. every 2 min
    this.registerPeriodic({ cronTime: '0 */2 * * * *', onTick: this.clearUnfinishedTransactions.bind(this) })

    // fail-safe: periodically flush pending transactions snapshot (every 30s)
    this.registerPeriodic({ cronTime: '*/30 * * * * *', onTick: async () => {
      try { await this.apiWare.flushTransactionsSnapshot() } catch {}
    } })
  }

  /**
   * Gets current Unix timestamp in seconds
   * 
   * @private
   * @returns {number} Current Unix timestamp in seconds
   */
  #now () { return Math.floor(Date.now()/1000) }

  /**
   * Hydrates Stripe transaction state and finalizes pending purchases
   * 
   * Polls candidate transactions with Stripe session IDs across environments and runs
   * them through the same webhook processing pipeline. This provides a fast recovery
   * path when Stripe webhooks are delayed, missed, or a downstream update needs retry.
   * 
   * Runs at: Every 10 seconds
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Transactions
   * - Makes HTTP requests to: Stripe API (session retrieval, via this.apiWare.runPrepAndProcess)
   * - Updates: Transaction objects in memory (pre-hydrates Stripe session data)
   * 
   * @note
   * - Pre-hydrates Stripe session data to speed up pipeline processing
   * - Candidate filter: TTL-alive, has session ID, and needs processing or completion
   * - Uses 'periodic' context when calling runPrepAndProcess
   * - Removes sensitive customer data (email, customer_details) before storing
   */
  async hydrateAndFinalizeTransactions () {
    const now = this.#now()
    LogInfo(this.appConfig?.meta?.name, __filename, 'hydrateAndFinalizeTransactions: begin')

    const trx = this?.appConfig?.storage?.Transactions || []

    const candidates = trx.filter(tr => {
      const ttlAlive = (tr?.ttl ?? (now + 1)) > now
      const hasSid   = Boolean(tr?.session?.id)
      const needs = tr?.processing?.system?.needed === true
      const notFinalized = !tr?.times?.payment_completed_on
      const risky = ['disputed','refunded','past_due','unpaid','incomplete_expired'].includes(tr?.state)
      return ttlAlive && hasSid && (needs || notFinalized || risky)
    })

    // optional pre-hydrate of session to speed pipeline (not required)
    for (const tr of candidates) {
      const sid = tr?.session?.id
      if (!sid) continue
      try {
        const s = await stripe.checkout.sessions.retrieve(sid, {
          expand: ['payment_intent','subscription','subscription.latest_invoice.payment_intent']
        })
        delete s.customer_email; delete s.customer_details
        tr.stripe = tr.stripe || {}
        tr.stripe.session = s
      } catch (err) {
        LogErr('PayIn', __filename, 'hydrateAndFinalizeTransactions pre-hydrate failed', { orderId: tr?.orderId, err })
      }
    }

    for (const tr of candidates) {
      try {
        const ids = { sessionId: tr?.session?.id, piId: tr?.stripe?.payment?.id, subId: tr?.stripe?.subscription?.id }
        // NOTE: reuse the same pipeline; context marks periodic recovery flow
        await this.apiWare.runPrepAndProcess(tr, ids, { context: 'periodic', type: 'checkout.session.completed' })
      } catch (err) {
        LogErr('PayIn', __filename, 'hydrateAndFinalizeTransactions failed', { orderId: tr?.orderId, err })
      }
    }

    LogInfo(this.appConfig?.meta?.name, __filename, 'hydrateAndFinalizeTransactions: done', { processed: candidates.length })
  }

  /**
   * Evicts transactions that were started but never completed within 5 minutes
   * 
   * Cleans up abandoned checkout sessions — e.g. a user opened Stripe but never paid,
   * or a webhook was permanently lost. Removes these from in-memory storage and the
   * MDBIN pending queue so users can start a new purchase without being blocked.
   * 
   * Runs at: Every 2 minutes
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Transactions
   * - Writes to: this.appConfig.storage.Transactions (removes stale entries)
   * - Makes HTTP requests to: MDBIN node (pending/delete, fire-and-forget)
   * 
   * @note
   * - Threshold: 5 minutes (matches preventDuplicatePendingTransaction staleness window)
   * - Does not evict transactions in risky states (disputed, refunded, etc.)
   * - Does not evict transactions that have payment_completed_on set
   */
  clearUnfinishedTransactions () {
    const now = this.#now()
    const STALE_THRESHOLD_SECS = 5 * 60

    const txs = this.appConfig?.storage?.Transactions || []
    const stale = txs.filter(tr => {
      if (tr?.times?.payment_completed_on) return false
      const isRisky = ['disputed','refunded','past_due','unpaid','incomplete_expired'].includes(tr?.state)
      if (isRisky) return false
      const createdAt = tr?.times?.created_at
      const createdSec = createdAt > 1e11 ? Math.floor(createdAt / 1000) : createdAt
      return (now - (createdSec || 0)) > STALE_THRESHOLD_SECS
    })

    if (!stale.length) return

    for (const tr of stale) {
      this.apiWare.evictTransaction(tr)
    }

    LogInfo(this.appConfig?.meta?.name, __filename, 'clearUnfinishedTransactions: evicted', { count: stale.length })
  }
}