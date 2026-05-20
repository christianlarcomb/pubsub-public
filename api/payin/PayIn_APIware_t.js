// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t     from './ps_modules/APIware_t.js'
import axios         from 'axios'
import { LogErr, LogInfo } from './ps_modules/LogMessage_t.js'
import express       from 'express'
import cors          from 'cors'
import { stripe }    from './main.js'
/* eslint-disable-next-line no-unused-vars */
import dotenv        from 'dotenv/config'
import { promises as fs } from 'fs'
import { join } from 'path'

const {
  API_MS_SECURE_KEY,
  API_PROTO,

  API_MDBIN_ADDR,
  API_MDBIN_PORT,

  API_CRYPTO_ADDR,
  API_CRYPTO_PORT,

  // Stripe stuff
  API_STRIPE_WEBHOOK_SECRET,
  API_STRIPE_REDIRECT_URL,
  API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR,

  // Bits
  API_STRIPE_PRICE_ID_BIT_BUNDLE_F,
  API_STRIPE_PRICE_ID_BIT_BUNDLE_R,
  API_STRIPE_PRICE_ID_BIT_BUNDLE_E1,
  API_STRIPE_PRICE_ID_BIT_BUNDLE_E2,
  API_STRIPE_PRICE_ID_BIT_BUNDLE_D,
  API_STRIPE_PRICE_ID_BIT_BUNDLE_O,
  API_STRIPE_PRICE_ID_BIT_BUNDLE_M,
  // Access tiers | Sub/Gift
  API_STRIPE_PRICE_ID_TIER_1_SUBS,
  API_STRIPE_PRICE_ID_TIER_1_GIFT,
  API_STRIPE_PRICE_ID_TIER_2_SUBS,
  API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS,
  API_STRIPE_PRICE_ID_TIER_2_GIFT,
  API_STRIPE_PRICE_ID_TIER_3_SUBS,
  API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS,
  API_STRIPE_PRICE_ID_TIER_3_GIFT,
  API_STRIPE_PRICE_ID_TIER_4_SUBS,
  API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS,
  API_STRIPE_PRICE_ID_TIER_4_GIFT,
  API_STRIPE_PRICE_ID_TIER_5_SUBS,
  API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS,
  API_STRIPE_PRICE_ID_TIER_5_GIFT,
  API_STRIPE_PRICE_ID_TIER_6_SUBS,
  API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS,
  API_STRIPE_PRICE_ID_TIER_6_GIFT,

  // api stuff
  API_META_EPOCH
} = process.env

const ACTION_TO_STRIPE_PRICE_ID_MAP_BITS = {
  bit_bundle_f: API_STRIPE_PRICE_ID_BIT_BUNDLE_F,
  bit_bundle_r: API_STRIPE_PRICE_ID_BIT_BUNDLE_R,
  bit_bundle_e1: API_STRIPE_PRICE_ID_BIT_BUNDLE_E1,
  bit_bundle_e2: API_STRIPE_PRICE_ID_BIT_BUNDLE_E2,
  bit_bundle_d: API_STRIPE_PRICE_ID_BIT_BUNDLE_D,
  bit_bundle_o: API_STRIPE_PRICE_ID_BIT_BUNDLE_O,
  bit_bundle_m: API_STRIPE_PRICE_ID_BIT_BUNDLE_M
}
const ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_SUBS = {
  'tier-1_subs': API_STRIPE_PRICE_ID_TIER_1_SUBS,
  'tier-2_subs': API_STRIPE_PRICE_ID_TIER_2_SUBS,
  'tier-2_ads_subs': API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS,
  'tier-3_subs': API_STRIPE_PRICE_ID_TIER_3_SUBS,
  'tier-3_ads_subs': API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS,
  'tier-4_subs': API_STRIPE_PRICE_ID_TIER_4_SUBS,
  'tier-4_ads_subs': API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS,
  'tier-5_subs': API_STRIPE_PRICE_ID_TIER_5_SUBS,
  'tier-5_ads_subs': API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS,
  'tier-6_subs': API_STRIPE_PRICE_ID_TIER_6_SUBS,
  'tier-6_ads_subs': API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS
}
const ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_GIFT = {
  'tier-1_gift': API_STRIPE_PRICE_ID_TIER_1_GIFT,
  'tier-2_gift': API_STRIPE_PRICE_ID_TIER_2_GIFT,
  'tier-3_gift': API_STRIPE_PRICE_ID_TIER_3_GIFT,
  'tier-4_gift': API_STRIPE_PRICE_ID_TIER_4_GIFT,
  'tier-5_gift': API_STRIPE_PRICE_ID_TIER_5_GIFT,
  'tier-6_gift': API_STRIPE_PRICE_ID_TIER_6_GIFT
}

// api request (action) mapped to stripe (price id)
const ACTION_TO_STRIPE_PRICE_ID_MAP = {
  ...ACTION_TO_STRIPE_PRICE_ID_MAP_BITS,
  ...ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_SUBS,
  ...ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_GIFT
}

const ACTION_TO_STRIPE_PRICE_ID_MAP_PURCHASES = {
  ...ACTION_TO_STRIPE_PRICE_ID_MAP_BITS,
  ...ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_GIFT
}

const WATCH_SECONDS_HOURS_BY_LEVEL = Object.freeze({
  0: { '480p_60fps': 660, '720p_60fps': 50, '1080p_60fps': 10 },
  1: { '480p_60fps': 640, '1080p_60fps': 70, '1440p_60fps': 10 },
  2: { '480p_60fps': 510, '1080p_60fps': 150, '1440p_60fps': 50, '2160p_60fps': 10 },
  3: { '480p_60fps': 390, '1080p_60fps': 230, '1440p_60fps': 80, '2160p_60fps': 20 },
  4: { '480p_60fps': 300, '1440p_60fps': 240, '2160p_60fps': 120, '2160p_120fps': 60 },
  5: { '2160p_120fps': 720 }
})

const getWatchSecondsIncrementByQuality = (level) =>
  Object.fromEntries(
    Object.entries(WATCH_SECONDS_HOURS_BY_LEVEL[level] || {})
      .map(([qualityKey, hours]) => [qualityKey, hours * 3600])
  )

/**
 * PayIn APIware - HTTP endpoint handler for PayIn node (Stripe integration)
 * 
 * This class extends APIware_t to provide HTTP endpoint registration for the PayIn microservice.
 * It handles Stripe payment processing, webhook handling, transaction reconciliation, and
 * snapshot persistence. Manages transaction state in-memory and synchronizes with MongoDB.
 * 
 * @class PayIn_APIware_t
 * @extends {APIware_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Transactions array)
 * @param {Object} appConfig.cache - In-memory cache
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.registrations - Event and endpoint registrations
 * @param {Object} appConfig.childComps - Child component references (Session node)
 * 
 * @property {number} #inflight - Number of concurrent Stripe API calls in progress
 * @property {Array<Function>} #queue - Queue of pending Stripe API calls
 * @property {number} #MAX_CONCURRENCY - Maximum concurrent Stripe API calls (8)
 * @property {number} #DELAY_MS_BETWEEN_CALLS - Delay between Stripe API calls (50ms)
 * @property {number} #JITTER_MS - Random jitter to prevent burst requests (25ms)
 * 
 * @example
 * const payInAPIware = new PayIn_APIware_t({
 *   meta: { name: 'PayIn', ip: '127.0.0.1', port: 3004, rootDir: '/path/to/payin' },
 *   storage: { Transactions: [] },
 *   cache: {},
 *   drivers: { socket: io, http: http },
 *   registrations: { events: [], endpoints: [], periodics: [] },
 *   childComps: { session: sessionNode }
 * })
 */
export default
class PayIn_APIware_t extends APIware_t
{
  /**
   * Creates an instance of PayIn_APIware_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig){
    super(appConfig)
    // Perform preflight checks before initialization
    this.preflightChecks()
  }

  /**
   * Preflight checks for PayIn node environment variables
   * 
   * Validates that critical environment variables are not set to development defaults
   * in release environments. Checks Stripe API keys and webhook secrets.
   * 
   * @override
   * 
   * @returns {void}
   * 
   * @throws {Error} If critical environment variables are set to development defaults in release
   * 
   * @sideeffects
   * - Reads from: process.env.NODE_ENV, process.env.API_MS_SECURE_KEY, Stripe-related env vars
   * - May exit process if validation fails in release
   */
  preflightChecks()
  {
    // Call parent preflight checks first
    super.preflightChecks()

    const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
    if (!isProd) {
      return // Skip checks in development
    }

    // Environment variables to check
    const envVars = [
      'API_STRIPE_SECRET_KEY',
      'API_STRIPE_WEBHOOK_SECRET',
      'API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_F',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_R',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_E1',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_E2',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_D',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_O',
      'API_STRIPE_PRICE_ID_BIT_BUNDLE_M',
      'API_STRIPE_PRICE_ID_TIER_1_SUBS',
      'API_STRIPE_PRICE_ID_TIER_1_GIFT',
      'API_STRIPE_PRICE_ID_TIER_2_SUBS',
      'API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS',
      'API_STRIPE_PRICE_ID_TIER_2_GIFT',
      'API_STRIPE_PRICE_ID_TIER_3_SUBS',
      'API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS',
      'API_STRIPE_PRICE_ID_TIER_3_GIFT',
      'API_STRIPE_PRICE_ID_TIER_4_SUBS',
      'API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS',
      'API_STRIPE_PRICE_ID_TIER_4_GIFT',
      'API_STRIPE_PRICE_ID_TIER_5_SUBS',
      'API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS',
      'API_STRIPE_PRICE_ID_TIER_5_GIFT',
      'API_STRIPE_PRICE_ID_TIER_6_SUBS',
      'API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS',
      'API_STRIPE_PRICE_ID_TIER_6_GIFT'
    ]

    for (const envVar of envVars) {
      const value = process.env[envVar]
      const trimmedValue = value?.trim() || ''
      
      // Check if value is empty (blocker for both release and release-candidate)
      if (!value || trimmedValue === '') {
        LogErr('PayIn', __filename, `CRITICAL: ${envVar} is not set. Application cannot start.`)
        process.exit(1)
      }

      // Check if value includes 'REPLACE' (blocker for both release and release-candidate)
      if (value.includes('REPLACE')) {
        LogErr('PayIn', __filename, `CRITICAL: ${envVar} contains prohibited value. Application cannot start.`)
        process.exit(1)
      }
    }
  }

  // Class Constants
  #inflight = 0                // how many currently in flight
  #queue = []                  // all load-ins in queue
  #MAX_CONCURRENCY = 8         // tune under Stripe's limits
  #DELAY_MS_BETWEEN_CALLS = 50 // mild pacing
  #JITTER_MS = 25              // mechanism to prevent spamming Stripe on load

  /**
   * Initializes the PayIn APIware
   * 
   * Registers middleware, endpoints, and loads pending transactions from snapshot file.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers middleware via super.register_Middleware()
   * - Registers endpoints via register_Endpoints()
   * - Loads pending transactions from snapshot file (async, fire-and-forget)
   */
  // @override
  initialize()
  {
    super.register_Middleware()
    this.register_Endpoints()
    super.register_Endpoints()

    super.initialize()

    // best-effort boot load of pending transactions from flat-file
    setTimeout(() => {
      this.loadTransactionsIntoMemory().catch(err => LogErr('PayIn','PayIn_APIware_t.js','loadTransactionsIntoMemory failed', err))
    }, 0)
  }

  /**
   * Registers HTTP endpoints for PayIn node
   * 
   * Registers the following endpoints:
   * - POST /api/v1/payin/stripe/purchase: Create Stripe checkout session
   * - POST /api/v1/payin/stripe/billing-portal: Create Stripe billing-portal session
   * - POST /webhook/v1/payin/stripe/{RANDOM_STR}: Stripe webhook handler
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers Express route handlers via this.express.post()
   * - Purchase endpoint requires ms-secure-key header
   * - Webhook endpoint uses express.raw() for signature verification
   */
  // @override
  register_Endpoints()
  {
    // Prompted by User Request
    this.express.post(`/api/v1/payin/stripe/purchase`,
      /* Middleware */
      cors(),
      express.json(),
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidStripeAction.bind(this),
      this.preventInvalidUserIds.bind(this),
      this.preventDuplicatePendingTransaction.bind(this),
      /* Prep */
      this.prepOrderId.bind(this),
      this.prepStripePayload.bind(this),
      /* Processing */
      this.performStripeTransaction.bind(this))

    this.express.post(`/api/v1/payin/stripe/cancel-pending`,
      cors(),
      express.json(),
      this.middleware.isTrustedSource.bind(this),
      this.preventInvalidUserIds.bind(this),
      this.cancelPendingStripeTransaction.bind(this))

    // Billing portal — lets users manage/cancel their active subscription in Stripe's hosted UI
    this.express.post(`/api/v1/payin/stripe/billing-portal`,
      cors(),
      express.json(),
      this.middleware.isTrustedSource.bind(this),
      this.preventInvalidUserIds.bind(this),
      this.createBillingPortalSession.bind(this))

    // Exposed endpoint explicitly for Stripe to use for continued node communications upon post success
    this.express.post(`/webhook/v1/payin/stripe/${API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR}`,
      // Parse raw inbound update
      express.raw({ type: 'application/json' }),     
      this.parseStripeUpdate.bind(this),
      // Prep
      this.fetchTransactionRef.bind(this),
      // Prevention
      this.preventUnhandledEventTypes.bind(this),
      this.preventMissingTransaction.bind(this),
      this.preventDuplicateProcessedEvent.bind(this),
      this.hydrateStripeState.bind(this),
      this.updateTransactionsRef.bind(this),
      this.setStatusFlags.bind(this),
      this.resolveDisputeOutcome.bind(this),
      this.adjustTTL.bind(this),
      // Sending out updates
      this.handleUpdateViaMdbinNode.bind(this),
      this.handleUpdateViaSessionNode.bind(this),
      // Updating indicators
      this.handleUpdateProcessingIndicators.bind(this))
  }

  /* ~ CLASS-ONLY HELPERS ~ */
  // save/load helpers
  async #throttle (fn) {
    return new Promise((resolve, reject) => {
      const job = async () => {
        this.#inflight++
        try {
          const out = await fn()
          // slight gap + jitter to avoid bursts
          await new Promise(r => setTimeout(r, this.#DELAY_MS_BETWEEN_CALLS + Math.floor(Math.random()*this.#JITTER_MS)))
          resolve(out)
        } catch (e) {
          reject(e)
        } finally {
          this.#inflight--
          const next = this.#queue.shift()
          if (next) next()
        }
      }
      if (this.#inflight < this.#MAX_CONCURRENCY) job()
      else this.#queue.push(job)
    })
  }
  #dataDir () {
    const root = process.cwd()
    return join(root, '_runtime_')
  }
  #snapshotPath () {
    return join(this.#dataDir(), 'pending-transactions.json')
  }
  async #ensureDataDir () {
    try { await fs.mkdir(this.#dataDir(), { recursive: true }) } catch {}
  }
  #sanitizeForPersist (tr) {
    const copy = JSON.parse(JSON.stringify(tr || {}))
    if (copy?.stripe?.session) {
      delete copy.stripe.session.customer_email
      delete copy.stripe.session.customer_details
      delete copy.stripe.session.url
    }
    return copy
  }
  #isPending (tr, now) {
    const ttlAlive = (tr?.ttl ?? (now + 1)) > now
    const needs = tr?.processing?.system?.needed === true
    const notFinalized = !tr?.times?.payment_completed_on
    const risky = ['disputed','refunded','past_due','unpaid','incomplete_expired'].includes(tr?.state)
    const activeSubscription = tr?.action?.endsWith('_subs') &&
      Boolean(tr?._stripe_ids?.subscription || tr?.stripe?.subscription?.id)
    return ttlAlive && (needs || notFinalized || risky || activeSubscription)
  }
  async #readSnapshotFile () {
    try {
      const buf = await fs.readFile(this.#snapshotPath(), 'utf8')
      const arr = JSON.parse(buf)
      return Array.isArray(arr) ? arr : []
    } catch { return [] }
  }
  async #writeSnapshotFile (arr) {
    await this.#ensureDataDir()
    const tmp = this.#snapshotPath() + '.tmp'
    const data = JSON.stringify(arr, null, 0)
    await fs.writeFile(tmp, data, 'utf8')
    await fs.rename(tmp, this.#snapshotPath())
  }
  /**
   * Persists transaction to snapshot file
   * 
   * Saves a transaction to the snapshot file for fail-safety. Sanitizes sensitive
   * data (customer email, customer_details, URL) before persisting.
   * 
   * @param {Object} tr - Transaction object to persist
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: Snapshot file
   * - Writes to: Snapshot file (updates or creates entry)
   * 
   * @note
   * - Fire-and-forget operation (best-effort)
   * - Sanitizes sensitive Stripe data before persisting
   * - Updates existing entry if orderId matches, otherwise appends
   * - Uses atomic file write (tmp file + rename)
   * - Logs success/failure for monitoring
   */
  async persistTransactionSnapshot (tr) {
    try {
      const snap = await this.#readSnapshotFile()
      const sanitized = this.#sanitizeForPersist(tr)
      const idx = snap.findIndex(x => String(x?.orderId) === String(sanitized?.orderId))
      if (idx >= 0) snap[idx] = sanitized
      else snap.push(sanitized)
      await this.#writeSnapshotFile(snap)
      LogInfo('PayIn','PayIn_APIware_t.js','persistTransactionSnapshot: saved', { orderId: tr?.orderId })
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','persistTransactionSnapshot failed', err)
    }
  }
  /**
   * Flushes pending transactions to snapshot file
   * 
   * Writes all pending transactions from memory to snapshot file. Filters transactions
   * by pending criteria before writing. Used for periodic persistence.
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Transactions
   * - Writes to: Snapshot file (overwrites with pending transactions)
   * 
   * @note
   * - Filters transactions by #isPending criteria
   * - Sanitizes sensitive data before writing
   * - Overwrites entire snapshot file (not incremental)
   * - Used by periodics for regular persistence
   * - Fire-and-forget operation (best-effort)
   */
  async flushTransactionsSnapshot () {
    try {
      const now = Math.floor(Date.now()/1000)
      const pending = (this?.appConfig?.storage?.Transactions || [])
        .filter(tr => this.#isPending(tr, now))
        .map(tr => this.#sanitizeForPersist(tr))
      await this.#writeSnapshotFile(pending)
      LogInfo('PayIn','PayIn_APIware_t.js','flushTransactionsSnapshot: wrote snapshot', { count: pending.length })
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','flushTransactionsSnapshot failed', err)
    }
  }
  /**
   * Evicts a transaction from in-memory storage and removes it from the MDBIN pending queue
   * 
   * Used by clearUnfinishedTransactions() and handleUpdateProcessingIndicators() to clean up
   * transactions that are either abandoned or have been fully finalized.
   * 
   * @param {Object} tr - Transaction object to evict
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Writes to: this.appConfig.storage.Transactions (removes entry)
   * - Makes HTTP request to: MDBIN node (pending/delete, fire-and-forget)
   */
  evictTransaction (tr) {
    const txs = this.appConfig.storage.Transactions
    const idx = txs.indexOf(tr)
    if (idx >= 0) txs.splice(idx, 1)
    this.#deletePendingInMDBIN(tr)
  }
  #asSec (x) {
    if (x == null) return null
    return x > 1e11 ? Math.floor(x / 1000) : x // convert ms → sec if needed
  }
  #toSync (tr, stripeEventId = null) {
    return {
      ids: tr?.ids || null,
      orderId: tr?.orderId || null,
      mode: tr?.stripe?.session?.mode || tr?.mode || null,
      state: tr?.state || null,
      reason: tr?.processing?.audit?.reason || null,
      epoch: tr?.processing?.audit?.epoch || null,
      times: {
        created_at: this.#asSec(tr?.times?.created_at),
        payment_completed_on: this.#asSec(tr?.times?.payment_completed_on)
      },
      ttl: tr?.ttl ?? null,
      last_fulfillment_key: tr?._last_fulfillment_key || null,
      last_fulfillment_epoch: this.#asSec(tr?._last_fulfillment_epoch),
      stripe_webhook_event_ids_processed: tr?.stripe?.webhook_event_ids_processed || [],
      stripe_ids: {
        session: tr?.session?.id || tr?.stripe?.session?.id || null,
        payment_intent: tr?.stripe?.payment?.id || null,
        subscription:   tr?.stripe?.subscription?.id || null
      },
      processing: {
        system: {
          needed: tr?.processing?.system?.needed ?? false,
          last_epoch: tr?.processing?.system?.last_epoch ?? null,
          attempts: tr?.processing?.system?.attempts ?? 0,
          err: tr?.processing?.system?.err ?? null,
          mdbinNode: tr?.processing?.system?.mdbinNode === true,
          sessionNode: tr?.processing?.system?.sessionNode === true
        },
        audit: {
          needed: tr?.processing?.audit?.needed ?? false,
          reason: tr?.processing?.audit?.reason ?? null,
          epoch: tr?.processing?.audit?.epoch ?? null,
          ttl_bump: tr?.processing?.audit?.ttl_bump ?? false
        }
      },
      amount_total: tr?.stripe?.session?.amount_total ?? null,
      currency: tr?.stripe?.session?.currency ?? null,
      last_stripe_event_id: stripeEventId
    }
  }
  #toPendingDoc (tr) {
    return {
      buyer_uuid: tr?.ids?.uuid || null,
      orderId: tr?.orderId || null,
      action: tr?.action || null,
      mode: tr?.stripe?.session?.mode || tr?.mode || null,
      state: tr?.state || null,
      ids: tr?.ids || null,
      times: {
        created_at: this.#asSec(tr?.times?.created_at),
        payment_completed_on: this.#asSec(tr?.times?.payment_completed_on)
      },
      ttl: tr?.ttl ?? null,
      last_fulfillment_key: tr?._last_fulfillment_key || null,
      last_fulfillment_epoch: this.#asSec(tr?._last_fulfillment_epoch),
      stripe_webhook_event_ids_processed: tr?.stripe?.webhook_event_ids_processed || [],
      stripe_ids: {
        session: tr?.session?.id || tr?.stripe?.session?.id || null,
        payment_intent: tr?.stripe?.payment?.id || null,
        subscription:   tr?.stripe?.subscription?.id || null
      },
      processing: {
        system: {
          needed: tr?.processing?.system?.needed ?? false,
          last_epoch: tr?.processing?.system?.last_epoch ?? null,
          attempts: tr?.processing?.system?.attempts ?? 0,
          err: tr?.processing?.system?.err ?? null,
          mdbinNode: tr?.processing?.system?.mdbinNode === true,
          sessionNode: tr?.processing?.system?.sessionNode === true
        },
        audit: {
          needed: tr?.processing?.audit?.needed ?? false,
          reason: tr?.processing?.audit?.reason ?? null,
          epoch: tr?.processing?.audit?.epoch ?? null,
          ttl_bump: tr?.processing?.audit?.ttl_bump ?? false
        }
      },
      amount_total: tr?.stripe?.session?.amount_total ?? null,
      currency: tr?.stripe?.session?.currency ?? null,
      created_at: Math.floor(Date.now()/1000)
    }
  }
  async #sendPendingUpsert (tr) {
    try {
      const uri = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/pending/upsert`
      const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      const doc = this.#toPendingDoc(tr)
      await axios.post(uri, { doc }, hdr)
      LogInfo('PayIn','PayIn_APIware_t.js','Pending upserted to MDBIN', { orderId: tr?.orderId })
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','Pending upsert failed', err)
    }
  }
  async #listPendingFromMDBIN () {
    try {
      const uri = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/pending/listAlive`
      const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      const res = await axios.post(uri, {}, hdr)
      return res?.data?.['PubSub Response']?.payload || []
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','listAlive pending failed', err)
      return []
    }
  }
  async #deletePendingInMDBIN (tr) {
    try {
      const uri = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/pending/delete`
      const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      const body = { buyer_uuid: tr?.ids?.uuid, orderId: tr?.orderId }
      await axios.post(uri, body, hdr)
      LogInfo('PayIn','PayIn_APIware_t.js','Deleted pending from MDBIN', body)
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','Delete pending failed', err)
    }
  }
  #fromDoc (doc) {
    const asSec = v => (v == null ? null : (v > 1e11 ? Math.floor(v/1000) : v))

    const tr = {
      ids: doc.ids,
      orderId: doc.orderId,
      action: doc.action || null,
      mode: doc.mode || null,
      state: doc.state || null,
      times: {
        created_at: asSec(doc?.times?.created_at),
        payment_completed_on: asSec(doc?.times?.payment_completed_on)
      },
      ttl: doc.ttl ?? null,

      session: { id: doc?.stripe_ids?.session || null, state: null },

      stripe: {
        session: null,
        payment: null,
        subscription: null,
        webhook_event_ids_processed: doc?.stripe_webhook_event_ids_processed || []
      },

      processing: {
        system: {
          needed: doc?.processing?.system?.needed ?? false,
          last_epoch: doc?.processing?.system?.last_epoch ?? null,
          attempts: doc?.processing?.system?.attempts ?? 0,
          err: doc?.processing?.system?.err ?? null,
          mdbinNode: doc?.processing?.system?.mdbinNode === true,
          sessionNode: doc?.processing?.system?.sessionNode === true
        },
        audit: {
          needed: doc?.processing?.audit?.needed ?? false,
          reason: doc?.processing?.audit?.reason ?? null,
          epoch: doc?.processing?.audit?.epoch ?? null,
          ttl_bump: doc?.processing?.audit?.ttl_bump ?? false
        }
      }
    }

    tr._stripe_ids = {
      payment_intent: doc?.stripe_ids?.payment_intent || null,
      subscription:   doc?.stripe_ids?.subscription || null
    }
    tr._last_fulfillment_key = doc?.last_fulfillment_key || null
    tr._last_fulfillment_epoch = asSec(doc?.last_fulfillment_epoch)

    return tr
  }
  // use this on load

  /* ~ MIDDLEWARE HELPERS ~ */
  async #sendUpdateToMDBIN({res, trRef})
  {
    const { action, orderId } = trRef

    // useful helper vars
    const isAccessSubscription = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_SUBS).includes(action)
    const isAccessGift         = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_GIFT).includes(action)
    const isBitPurchase        = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP_BITS).includes(action)
    const isAdSupportedSubscription = isAccessSubscription && action.includes('_ads_subs')

    const oneMonthFromNowEpoch = (() => {
      const customEpochDate = new Date()
      customEpochDate.setMonth(customEpochDate.getMonth() + 1)
      return customEpochDate.getTime()
    })()

    const determinedAccessLevel = (() => {
      const strToIdxLevel  = {
        'tier-1': 0,
        'tier-2': 1,
        'tier-3': 2,
        'tier-4': 3,
        'tier-5': 4,
        'tier-6': 5
      }
      const determinedTier = action.split('_')[0]
      const rankToIdx      = strToIdxLevel[determinedTier]
      return rankToIdx
    })()

    const generateNecessaryAssets = async (qty) => {
      const accessGiftCodes = await this.#generateAccessGiftCodesViaCrypto({ transaction: trRef, qty })

      const accessGiftCodesHashed    = await this.#hashViaCrypto({ transaction: trRef, strArr: accessGiftCodes })
      const accessGiftCodesEncrypted = await this.#encryptViaCrypto({ transaction: trRef, strArr: accessGiftCodes })

      return [accessGiftCodesHashed, accessGiftCodesEncrypted]
    }

    const determinedUpdatePayload = await (async () => {
      const s       = trRef.stripe.session ?? {}
      const li      = s.line_items?.data?.[0]
      const subItem = s.subscription?.items?.data?.[0]
      const invLine = s.subscription?.latest_invoice?.lines?.data?.[0]

      const {
        id: checkout_session_id,
        customer,
        payment_intent,
        subscription,
        amount_total: amount_cents,
        currency,
        created,
        mode
      } = s

      const priceId = li?.price?.id || subItem?.price?.id || invLine?.price?.id || null
      const productId = typeof (li?.price?.product || subItem?.price?.product || invLine?.price?.product) === 'string'
        ? (li?.price?.product || subItem?.price?.product || invLine?.price?.product)
        : li?.price?.product?.id || subItem?.price?.product?.id || invLine?.price?.product?.id || null

      const qty =
        li?.quantity ??
        subItem?.quantity ??
        invLine?.quantity ??
        (s.metadata?.qty ? Number(s.metadata.qty) : 1)

      // normalize ids that can be strings or objects
      const payment_intent_id = typeof payment_intent === 'string' ? payment_intent : payment_intent?.id || null
      const subscription_id   = typeof subscription   === 'string' ? subscription   : subscription?.id   || null

      // ops-friendly refs
      const latest_invoice_id = s.subscription?.latest_invoice?.id || null
      const latest_charge_id  =
        (typeof s.payment_intent !== 'string' ? s.payment_intent?.latest_charge : null) ||
        s.subscription?.latest_invoice?.payment_intent?.latest_charge || null

      const current_period_end_unix = s.subscription?.current_period_end || null

      const stripeFields = {
        customer_id: customer || null,
        checkout_session_id,
        payment_intent_id,
        subscription_id,
        price_id: priceId,
        product_id: productId,
        mode, // 'payment' | 'subscription'
        quantity: qty,
        amount_total_cents: amount_cents,
        currency: currency || 'usd',
        latest_invoice_id,
        latest_charge_id,
        current_period_end_unix,
        tier: s.metadata?.tier || null,
        ad_support_enabled: s.metadata?.ad_support === 'true',
        bundle_id: s.metadata?.action || null,
        ouid: trRef?.orderId || null, 
        source_event_type: res?.locals?.stripeEvent?.type || null,
        webhook_event_ids_processed: [res?.locals?.stripeEvent?.id].filter(Boolean)
      }

      const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

      const pubsubFields = {
        qty: Number(qty || 1),
        created_at: created ?? Math.floor(Date.now() / 1000),
        completed_at: Math.floor(Date.now() / 1000),
        status: s.payment_status,
        amount_cents,
        amount_dollar_string: fmt.format(amount_cents / 100), // display-only
        currency,
        action
      }

      // ...

      if (isAccessSubscription) {
        const level = determinedAccessLevel
        const exp   = oneMonthFromNowEpoch - API_META_EPOCH
        const fulfillmentKey = trRef?._last_fulfillment_key ||
          stripeFields.latest_invoice_id ||
          stripeFields.payment_intent_id ||
          stripeFields.checkout_session_id ||
          orderId
        const fulfillmentOrderId = `${orderId}:${fulfillmentKey}`
        const SUBS      = { $ifNull: ['$secured.transactions.access.subscriptions', []] }
        const SUB_OUIDS = { $map: { input: SUBS, as: 's', in: '$$s.ouid' } }
        const HAS_FULFILLMENT = { $in: [fulfillmentOrderId, SUB_OUIDS] }
        const watchSecondsIncrementByQuality = getWatchSecondsIncrementByQuality(level)
        const watchSecondsUpdate = Object.fromEntries(
          Object.entries(watchSecondsIncrementByQuality).map(([qualityKey, secsToAdd]) => [
            `status.balances.watchSeconds.${qualityKey}`,
            {
              $cond: [
                HAS_FULFILLMENT,
                { $ifNull: [`$status.balances.watchSeconds.${qualityKey}`, 0] },
                {
                  $add: [
                    { $ifNull: [`$status.balances.watchSeconds.${qualityKey}`, 0] },
                    { $literal: secsToAdd }
                  ]
                }
              ]
            }
          ])
        )

        const accessSubContent = {
          level: { $literal: level },
          adSupport: {
            enabled: { $literal: isAdSupportedSubscription },
            lockedUntilEpoch: { $literal: isAdSupportedSubscription ? exp : null }
          }
        }

        const newRow = {
          ouid: fulfillmentOrderId,
          content: accessSubContent,
          pubsub: pubsubFields,
          stripe: stripeFields
        }

        return {
          action: '$pipeline',
          update: [{
            $set: {
              'status.access': {
                level:           { $literal: level },
                expirationEpoch: { $literal: exp },
                orderNumber:     { $literal: orderId },
                source:          { $literal: 'subscription' },
                reason:          { $literal: 'set' },
                ref: { $literal: {
                  checkout_session_id: stripeFields.checkout_session_id || null,
                  payment_intent_id:   stripeFields.payment_intent_id   || null
                }},
                adSupport: {
                  enabled: { $literal: isAdSupportedSubscription },
                  lockedUntilEpoch: { $literal: isAdSupportedSubscription ? exp : null }
                },
                changed_at: '$$NOW',
                changed_by: { $literal: null }
              },
              ...watchSecondsUpdate,
              'secured.transactions.access.subscriptions': {
                $cond: [
                  HAS_FULFILLMENT,
                  SUBS,
                  { $concatArrays: [SUBS, [newRow]] }
                ]
              }
            }
          }]
        }
      }

      if (isAccessGift) {
        const [hashArr, encArr] = await generateNecessaryAssets(qty)
        const accessLinksSet = hashArr.map((_, i) => ({
          hashed: hashArr[i],
          encrypted: encArr[i],
          level: determinedAccessLevel,
          consumed_by: null
        }))

        const GIFTS      = { $ifNull: ['$secured.transactions.access.gifts', []] }
        const GIFT_OUIDS = { $map: { input: GIFTS, as: 'g', in: '$$g.ouid' } }

        const accessGiftContent = {
          generated_access_codes: { $literal: accessLinksSet }
        }

        const newRow = {
          ouid: orderId,
          content: accessGiftContent,
          pubsub: pubsubFields,
          stripe: stripeFields
        }

        return {
          action: '$pipeline',
          update: [{
            $set: {
              'secured.transactions.access.gifts': {
                $cond: [
                  { $in: [orderId, GIFT_OUIDS] },
                  GIFTS,
                  { $concatArrays: [GIFTS, [newRow]] }
                ]
              }
            }
          }]
        }
      }

      if (isBitPurchase) {
        const perUnit = Number(li?.price?.product?.metadata?.bits_per_unit)
        if (!Number.isFinite(perUnit) || perUnit <= 0) {
          LogErr('PayIn','PayIn_APIware_t.js','Invalid bits_per_unit for Bit Bundle Order.', { 'x-request-id': res?.locals?.correlationId, perUnit, li })
          process.exit(1)
        }
        const delta = perUnit * Number(qty || 1)
        const BAL       = { $ifNull: ['$status.balances.bits', 0] }
        const BITS      = { $ifNull: ['$secured.transactions.bits', []] }
        const BIT_OUIDS = { $map: { input: BITS, as: 'o', in: '$$o.ouid' } }

        const bitBundleContent = {
          bits_per_unit:  { $literal: perUnit },
          bits_delta:     { $literal: delta },
          balance_before: BAL,
          balance_after:  { $add: [BAL, delta] },
          direction:      { $literal: (delta >= 0 ? 'credit' : 'debit') },
        }

        const newRow = {
          ouid: orderId,
          content: bitBundleContent,
          pubsub: pubsubFields,
          stripe: stripeFields,
        }

        return {
          action: '$pipeline',
          update: [{
            $set: {
              'status.balances.bits': { $add: [BAL, delta] },
              'secured.transactions.bits': {
                $cond: [
                  { $in: [orderId, BIT_OUIDS] },
                  BITS,
                  { $concatArrays: [BITS, [newRow]] }
                ]
              }
            }
          }]
        }
      }

      // skip processing
      return null
    })()

    // preventing no found structure from sending req to db
    const payload = determinedUpdatePayload
    if (!payload) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'No matching update payload; skipping DB write.', { 'x-request-id': res?.locals?.correlationId })
      return false
    }

    // prep request
    const REQ_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
    const filter   = { _id: trRef?.ids?.uuid }
    const REQ_HDRS = { headers: { context: 'user', 'ms-secure-key': API_MS_SECURE_KEY } }
    const { update: up, action: ac } = payload // fetch determined payload
    const REQ_BODY = { filter, update: up, action: ac }
    try {
      await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
      LogInfo('PayIn', 'PayIn_APIware_t.js', `Positive response for update on user ${filter._id}`, { 'x-request-id': res?.locals?.correlationId })
      return true // success
    } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', `Negative response for update on user ${filter._id}`, { 'x-request-id': res?.locals?.correlationId, error: err })
      return false // failed
    }
  }
  async #sendUpdateToSession(transactionsRef)
  {
    // Communicate to session client of updated access given completed transaction
    const { ids, action, orderId } = transactionsRef

    // determine if this is a chargeback/refund path
    const reason = transactionsRef?.processing?.audit?.reason
    const isChargeback = transactionsRef?.state === 'refunded' ||
      reason === 'charge_refund' || reason === 'dispute_lost'

    const payload = isChargeback
      ? { ids, action, orderId, chargeback: { reason } }
      : { ids, action, orderId }

    this.appConfig.childComps.session.client.emit('feedback#pay:stripe', payload)
  }
  async #sendChargebackToMDBIN (trRef) {
    try {
      const {
        API_MS_SECURE_KEY,
        API_PROTO,
        API_MDBIN_ADDR,
        API_MDBIN_PORT
      } = process.env

      const uri = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/chargebacks/enqueue`
      const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      const body = {
        buyer_uuid: trRef?.ids?.uuid || null,
        ouid: trRef?.orderId || null,
        mode: trRef?.stripe?.session?.mode || trRef?.mode || null,
        amount_cents: trRef?.stripe?.session?.amount_total ?? null,
        currency: trRef?.stripe?.session?.currency || 'usd',
        stripe_ids: {
          session: trRef?.stripe?.session?.id || trRef?.session?.id || null,
          payment_intent: trRef?.stripe?.payment?.id || null,
          subscription: trRef?.stripe?.subscription?.id || null
        },
        reason: trRef?.processing?.audit?.reason || 'chargeback',
        created_at: Math.floor(Date.now() / 1000)
      }

      await axios.post(uri, body, hdr)
      LogInfo('PayIn','PayIn_APIware_t.js','Enqueued chargeback with MDBIN', { ouid: body.ouid })
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','Failed to enqueue chargeback with MDBIN', { error: err })
    }
  }
  async #generateSnowFlakeViaCrypto (correlationId = null) {
    const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
    const REQ_BDY = undefined
    const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'snowflake' } }
    try {
      const stat = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
      const snowflake = stat.data['PubSub Response']?.payload?.snowflake
      LogInfo('PayIn', 'PayIn_APIware_t.js', `Snowflake generation via crypto complete: ${snowflake}`, correlationId ? { 'x-request-id': correlationId } : {})
      return snowflake
    } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'Snowflake generation via crypto failed.', correlationId ? { 'x-request-id': correlationId, error: err?.message || String(err) } : { error: err?.message || String(err) })
      return undefined
    }
  }
  async #generateAccessGiftCodesViaCrypto ({ transaction: tr, qty }) {
    const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
    const REQ_BDY = { amount: qty, bytes: 6, parts: 1 }
    const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'access-keys' } }
    try {
      // 1) get random segments from Crypto
      const stat = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
      const randSegments = stat.data['PubSub Response']?.payload || []

      // 2) prepare prefix buyerIdB36-ouidB36
      const toB36 = (s) => {
        try { return (s !== null && s !== undefined) ? (BigInt(String(s))).toString(36) : '' } catch { return '' }
      }
      const buyerIdB36 = toB36(tr?.ids?.uuid)
      const ouidB36    = toB36(tr?.orderId)
      const prefix     = buyerIdB36 && ouidB36 ? `${buyerIdB36}-${ouidB36}` : (buyerIdB36 || ouidB36 || '')

      // 3) compose final codes: <buyerIdB36>-<ouidB36>-<rand>
      const accessGiftCodes = randSegments.map(seg => prefix ? `${prefix}-${seg}` : String(seg))

      LogInfo('PayIn', 'PayIn_APIware_t.js', `Access gift-code(s) generation for order-id (${tr.orderId}) success.`)

      return accessGiftCodes // array
    } catch (_err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', `Access gift-code(s) generation for order-id (${tr.orderId}) failed.`)
      return undefined
    }
  }
  async #encryptViaCrypto ({ transaction: tr, strArr }) {
    const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
    const REQ_BDY = { array: strArr }
    const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes' } }
    try {
      const stat = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
      const strsEncrypted = stat?.data['PubSub Response']?.payload

      LogInfo('PayIn', 'PayIn_APIware_t.js', `String encryption via crypto for order-id (${tr.orderId}) succeeded: ${strsEncrypted}.`)

      return strsEncrypted
    } catch (_err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'String encryption via crypto for order-id (${tr.orderId}) failed.')
      return undefined
    }
  }
  async #hashViaCrypto ({ transaction: tr, strArr }) {
    const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
    const REQ_BDY = { array: strArr }
    const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256' } }
    try {
      const stat       = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
      const strsHashed = stat?.data['PubSub Response']?.payload

      LogInfo('PayIn', 'PayIn_APIware_t.js', `String hashing via crypto for order-id (${tr.orderId}) succeeded: ${strsHashed}.`)

      return strsHashed // str
    } catch (_err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', `String hashing via crypto for order-id (${tr.orderId}) failed.`)
      return undefined
    }
  }
  #ensureProcessing (tr) {
    tr.processing = tr.processing || {}
    tr.processing.system = tr.processing.system || { needed:false, last_epoch:null, attempts:0, err:null, mdbinNode:false, sessionNode:false }
    tr.processing.audit  = tr.processing.audit  || { needed:false, reason:null, epoch:null, ttl_bump:false }
    tr.processing.system.mdbinNode = tr?.processing?.system?.mdbinNode === true
    tr.processing.system.sessionNode = tr?.processing?.system?.sessionNode === true
  }
  #markSystemProcessingNeeded (tr) {
    this.#ensureProcessing(tr)
    tr.processing.system.needed = true
    tr.processing.system.mdbinNode = false
    tr.processing.system.sessionNode = false
  }

  /**
   * Runs webhook processing pipeline for a transaction (periodic / reconcile)
   * 
   * Executes the same processing pipeline as webhook handlers but without signature
   * verification. Used for periodic transaction recovery, transaction reconciliation,
   * and on-boot processing. Fabricates a minimal webhook event structure.
   * 
   * @param {Object} transactionRef - Transaction object from storage
   * @param {Object} [ids] - Optional ID overrides
   * @param {string} [ids.sessionId] - Checkout session ID override
   * @param {string} [ids.piId] - Payment intent ID override
   * @param {string} [ids.subId] - Subscription ID override
   * @param {Object} [options] - Processing options
   * @param {string} [options.context] - Processing context ('periodic', 'reconcile')
   * @param {string} [options.type] - Stripe event type (default: 'checkout.session.completed')
   * 
   * @returns {Promise<Object>} Processing statistics object
   * 
   * @sideeffects
   * - Runs full webhook processing pipeline (without signature verification)
   * - Updates transaction in memory and MongoDB
   * - Notifies Session node of completion
   * 
   * @note
   * - Intentionally skips express.raw() and parseStripeUpdate (signature verification)
   * - Fabricates minimal webhook event structure for pipeline compatibility
   * - Context parameter marks the processing source for logging/debugging
   * - Returns statistics object with processing results
   */
  /* ~ ON LOAD FUNCS ~ */
  // run the same webhook pipeline for a given transactionRef (periodic / reconcile / on-boot)
  async runPrepAndProcess (transactionRef, ids = {}, { context = 'periodic', type = 'checkout.session.completed' } = {})
  {
    // NOTE: we intentionally skip express.raw + parseStripeUpdate here:
    // - express.raw is an express body-parser, not runnable standalone
    // - parseStripeUpdate does Stripe signature verify, which fails for emulated events
    const chain = [
      this.fetchTransactionRef?.bind(this),
      this.preventUnhandledEventTypes.bind(this),
      this.preventMissingTransaction.bind(this),
      this.preventDuplicateProcessedEvent.bind(this),
      this.hydrateStripeState.bind(this),
      this.updateTransactionsRef.bind(this),
      this.setStatusFlags.bind(this),
      this.resolveDisputeOutcome.bind(this),
      this.adjustTTL.bind(this),
      this.handleUpdateViaMdbinNode.bind(this),
      this.handleUpdateViaSessionNode.bind(this),
      this.handleUpdateProcessingIndicators.bind(this)
    ]

    const now = Math.floor(Date.now() / 1000)

    // fabricate a minimal webhook-like event (uuid is the join key)
    const fakeEvent = {
      id: `evt_${context}_${Math.random().toString(16).slice(2)}`,
      type,
      created: now,
      livemode: process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate',
      object: 'event',
      data: {
        object: {
          id: ids.sessionId || transactionRef?.session?.id || transactionRef?.stripe?.session?.id || null,
          object: 'checkout.session',
          metadata: { uuid: transactionRef?.ids?.uuid || null },
          status: transactionRef?.stripe?.session?.status || 'complete',
          payment_status: transactionRef?.stripe?.session?.payment_status || 'paid',
          payment_intent: ids.piId || transactionRef?._stripe_ids?.payment_intent || transactionRef?.stripe?.payment?.id || null,
          subscription:  ids.subId || transactionRef?._stripe_ids?.subscription   || transactionRef?.stripe?.subscription?.id || null,
          mode: transactionRef?.stripe?.session?.mode || transactionRef?.mode || 'payment'
        }
      }
    }

    // fake req/res like express would
    const req = {
      headers: { 'stripe-signature': `${context}-emulated` },
      body: Buffer.from(JSON.stringify(fakeEvent))
    }
    const res = {
      locals: {
        now,
        stripeEvent: fakeEvent,        // pre-seeded so downstream has webhook shape
        transactionRef,                // fetchTransactionRef can confirm/overwrite if desired
        stats: {}
      },
      status () { return this },
      send () { return this },
      json () { return this }
    }

    // tiny runner
    let i = 0
    const next = async (err) => {
      if (err) throw err
      const mw = chain[i++]
      if (!mw) return
      const out = mw(req, res, next)
      if (out?.then) await out
    }
    await next()

    return res.locals.stats
  }
  /**
   * Reconciles orphaned transactions (production)
   * 
   * Identifies transactions that need processing (stale, not finalized, risky states)
   * and runs them through the webhook processing pipeline. Processes in batches
   * to avoid overwhelming Stripe API.
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Transactions
   * - Makes HTTP requests to: Stripe API (via runPrepAndProcess), MDBIN node
   * - Updates: Transaction objects in memory and MongoDB
   * 
   * @note
   * - Processes transactions in batches of 200
   * - 500ms pause between batches to avoid bursty API calls
   * - Candidate filter: TTL-alive, has session ID, aged >30 minutes, not queued, or stale/risky
   * - Stale: last_epoch < (now - 30 minutes)
   * - Risky states: disputed, refunded, past_due, unpaid, incomplete_expired
   * - Uses 'reconcile' context when calling runPrepAndProcess
   */
  async runReconcileLikeThing () {
    const now = Math.floor(Date.now() / 1000)
    const trx = this.appConfig?.storage?.Transactions || []
    const GRACE_SECS = 30 * 60
    const BATCH = 200

    // tight candidate filter
    const candidates = trx.filter(tr => {
      const ttlAlive = (tr?.ttl ?? (now + 1)) > now
      if (!ttlAlive) return false

      const hasSid = Boolean(tr?.session?.id || tr?.stripe?.session?.id)
      if (!hasSid) return false

      const needs = tr?.processing?.system?.needed === true
      const notFinalized = !tr?.times?.payment_completed_on
      const risky = ['disputed','refunded','past_due','unpaid','incomplete_expired'].includes(tr?.state)
      const stale = (tr?.processing?.system?.last_epoch ?? 0) < (now - GRACE_SECS)

      return needs || notFinalized || risky || stale
    })

    for (let i = 0; i < candidates.length; i += BATCH) {
      const slice = candidates.slice(i, i + BATCH)

      // run through the same webhook pipeline (minus raw+sig verify; handled inside)
      for (const tr of slice) {
        try {
          await this.runPrepAndProcess(tr, {
            sessionId: tr?.session?.id || tr?.stripe?.session?.id,
            piId: tr?._stripe_ids?.payment_intent || tr?.stripe?.payment?.id || null,
            subId: tr?._stripe_ids?.subscription   || tr?.stripe?.subscription?.id || null
          }, { context: 'reconcile', type: 'checkout.session.completed' })
        } catch (err) {
          LogErr('PayIn', 'PayIn_APIware_t.js', 'runReconcileLikeThink item failed', { orderId: tr?.orderId, err })
        }
      }

      // tiny pause between batches to avoid bursty hydrations
      await new Promise(r => setTimeout(r, 500))
    }

    LogInfo('PayIn', 'PayIn_APIware_t.js', 'runReconcileLikeThink done', { checked: candidates.length })
  }
  /**
   * Loads pending transactions into memory on startup
   * 
   * Loads pending transactions from MDBIN node (preferred) or snapshot file (fallback).
   * Runs reconciliation to process any transactions that need attention.
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: MDBIN node (pending/listAlive), Snapshot file
   * - Writes to: this.appConfig.storage.Transactions
   * - Makes HTTP requests to: MDBIN node, Stripe API (via runReconcileLikeThing)
   * - Writes to: Snapshot file (flushTransactionsSnapshot)
   * 
   * @note
   * - Prefers MDBIN pending queue over snapshot file
   * - Filters transactions by pending criteria (#isPending)
   * - Deduplicates by orderId before adding to storage
   * - Runs reconciliation after loading
   * - Flushes snapshot after loading to clean up stale data
   * - Called on node startup (fire-and-forget)
   */
  async loadTransactionsIntoMemory () {
    try {
      const now = Math.floor(Date.now()/1000)
      // Prefer DB-backed pending, fallback to flat-file if empty
      // MDBIN pending docs are in #toPendingDoc format — normalize via #fromDoc before use
      const rawFromMdbin = await this.#listPendingFromMDBIN()
      let txs
      if (Array.isArray(rawFromMdbin) && rawFromMdbin.length > 0) {
        txs = rawFromMdbin.map(doc => this.#fromDoc(doc))
      } else {
        const snap = await this.#readSnapshotFile()
        // snapshot entries are already in full transaction shape (no normalization needed)
        txs = (snap || []).filter(tr => this.#isPending(tr, now))
      }
      if (txs.length) {
        const ref = this.appConfig.storage.Transactions
        const seen = new Set(ref.map(x => String(x?.orderId)))
        for (const tr of txs) {
          if (!seen.has(String(tr?.orderId))) ref.push(tr)
        }
        LogInfo('PayIn','PayIn_APIware_t.js','loadTransactionsIntoMemory: loaded pending from snapshot', { count: txs.length })
      }
      await this.flushTransactionsSnapshot()
      await this.runReconcileLikeThing()
    } catch (err) {
      LogErr('PayIn','PayIn_APIware_t.js','loadTransactionsIntoMemory failed', err)
    }
  }

  /**
   * Validates user IDs in purchase request
   * 
   * Ensures that UUID and SUID are provided and are valid strings.
   * 
   * Endpoint: POST /api/v1/payin/stripe/purchase
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @param {Object} req.body.ids - User IDs object
   * @param {string} req.body.ids.uuid - User UUID
   * @param {string} req.body.ids.suid - Session UUID
   * 
   * @returns {void} Calls next() if valid, or sends 400 response
   * 
   * @throws {400} Bad Request - Invalid or missing user IDs
   */
  /* ~ GENERIC PURCHASE MIDDLEWARE ~ */
  preventInvalidUserIds(req,res,next) {
    const { ids={ uuid: undefined, suid: undefined } } = req.body

    const isAllCredsValid = Object.values(ids).every(v=>typeof v === 'string')
    if (!isAllCredsValid)
    {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'Invalid credentials provided', { 'x-request-id': res?.locals?.correlationId })
      return res.status(400).send({
        'PubSub Response': {
          header: {
            code: 400,
            status: 'Error',
            message: 'Invalid credentials provided.'
          }
        }
      })
    }

    return next()
  }
  /**
   * Prepares order ID for purchase request
   * 
   * Generates a unique snowflake ID via Crypto node to use as order ID for the transaction.
   * Stores the order ID in res.locals for use by subsequent middleware.
   * 
   * Endpoint: POST /api/v1/payin/stripe/purchase
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {Promise<void>} Calls next() if successful, or sends 500 response
   * 
   * @sideeffects
   * - Makes HTTP requests to: Crypto node (snowflake generation)
   * - Writes to: res.locals.orderId
   * 
   * @throws {500} Internal Server Error - Failed to generate order ID
   */
  async prepOrderId(req,res,next) {
    // perform crypto call
    const orderId = await this.#generateSnowFlakeViaCrypto(res?.locals?.correlationId)

    // prevent bad id
    if (!orderId) {
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 500,
            node: 'PayIn',
            message: 'Failed to generate order id via crypto node.'
          }
        }
      })
    }

    // proceed per usual if all is good
    res.locals.orderId = orderId
    return next()
  }

  /**
   * Validates Stripe action in purchase request
   * 
   * Ensures that the action is a supported Stripe purchase action (bit bundles, subscriptions, gifts).
   * 
   * Endpoint: POST /api/v1/payin/stripe/purchase
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @param {string} req.body.action - Purchase action (must be in ACTION_TO_STRIPE_PRICE_ID_MAP)
   * 
   * @returns {void} Calls next() if valid, or sends 400 response
   * 
   * @throws {400} Bad Request - Invalid action provided
   */
  /* ~ STRIPE PURCHASE MIDDLEWARE ~ */
  preventInvalidStripeAction(req,res,next){ 
    const { action=undefined } = req.body

    const isValidAction = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP).includes(action)
    if (!isValidAction)
    {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'Invalid action provided', { 'x-request-id': res?.locals?.correlationId, action })
      return res.status(400).send({
        'PubSub Response': {
          header: {
            code: 400,
            status: 'Error',
            message: 'Invalid action provided.'
          }
        }
      })
    }

    return next()
  }
  /**
   * Prevents duplicate pending transactions
   * 
   * Checks if user already has a recent unfinished transaction in storage. Prevents
   * concurrent purchase attempts for the same user within a 5-minute window.
   * Transactions older than 5 minutes are considered abandoned and ignored here;
   * clearUnfinishedTransactions() will evict them from memory on its next run.
   * 
   * Endpoint: POST /api/v1/payin/stripe/purchase
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next() if no duplicate, or sends 409 response
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Transactions
   * 
   * @throws {409} Conflict - Recent unfinished transaction found
   * 
   * @note
   * - clearUnfinishedTransactions() evicts abandoned transactions every 2 minutes
   * - Only blocks purchases started within the last 5 minutes that are not yet complete
   */
  preventDuplicatePendingTransaction(req,res,next)
  {
    const { ids } = req.body
    const now = Math.floor(Date.now() / 1000)
    const STALE_THRESHOLD_SECS = 5 * 60

    const pendingTransaction = this.appConfig.storage.Transactions.find(tr => {
      if (tr?.ids?.uuid !== ids?.uuid) return false
      if (tr?.times?.payment_completed_on) return false // already completed
      const createdAt = tr?.times?.created_at
      const createdSec = createdAt > 1e11 ? Math.floor(createdAt / 1000) : createdAt
      return (now - (createdSec || 0)) < STALE_THRESHOLD_SECS
    })

    if (pendingTransaction)
    {
      const err = 'A purchase is already in progress. Complete or wait for the current checkout to expire before starting a new one.'
      LogErr('PayIn', 'PayIn_APIware_t.js', err, { 'x-request-id': res?.locals?.correlationId })
      return res.status(409).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 409,
            node: 'PayIn'
          },
          err
        }
      })
    }

    return next()
  }
  /**
   * Prepares Stripe checkout session payload
   * 
   * Constructs the Stripe checkout session payload based on the action type (subscription or purchase).
   * Sets up success/cancel URLs, metadata, and line items. Stores payload in res.locals.
   * 
   * Endpoint: POST /api/v1/payin/stripe/purchase
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @param {string} req.body.action - Purchase action
   * @param {Object} req.body.ids - User IDs (uuid, suid)
   * 
   * @returns {Promise<void>} Calls next() if successful
   * 
   * @sideeffects
   * - Reads from: res.locals.orderId, req.body
   * - Writes to: res.locals.stripePayload
   * 
   * @note
   * - Subscriptions: mode='subscription', fixed quantity=1
   * - Purchases: mode='payment', adjustable quantity (1-99)
   * - Metadata includes: uuid, suid, orderId, action
   * - Success/cancel URLs include action parameter for client handling
   */
  async prepStripePayload(req,res,next){
    const { action, ids } = req.body

    const isSubscription = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_SUBS).includes(action)
    const isPurchase     = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP_PURCHASES).includes(action)
    const isAccessGift   = Object.keys(ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_GIFT).includes(action)
    const tier           = isSubscription || isAccessGift ? action?.split?.('_')?.[0] || null : null
    const isAdSupported  = action?.includes?.('_ads_subs') || false
    const metadata       = { ...ids, orderId: res.locals.orderId, action, tier, ad_support: String(isAdSupported) }

    const stripePayloadBase = {
      payment_method_types: ['card'],                                                       // Only accepting Card payments
      currency: 'usd',                                                                      // Only accepting USD (for now)
      success_url: `${API_STRIPE_REDIRECT_URL}/app?stripe_status=success&action=${action}`, // Client redirect on payment success (push notification of success)
      cancel_url: `${API_STRIPE_REDIRECT_URL}/app?stripe_status=canceled`,                  // Client redirect on payment failure (push notification of cancellation)
      metadata
    }

    if (isSubscription) {
      res.locals.stripePayload = {
        ...stripePayloadBase,

        mode: 'subscription',
        subscription_data: { metadata },
        line_items: [{
          price: ACTION_TO_STRIPE_PRICE_ID_MAP_ACCESS_SUBS[action],
          quantity: 1 // forced quantity
        }],
      }
    } else if (isPurchase) {
      res.locals.stripePayload = {
        ...stripePayloadBase,

        mode: 'payment',
        line_items: [{
          price: ACTION_TO_STRIPE_PRICE_ID_MAP_PURCHASES[action],
          quantity: 1, // init
          adjustable_quantity: { // approved adjustments
            enabled: true,
            minimum: 1,
            maximum: 99
          }
        }]
      }
    }

    return next()
  }
  /**
   * Performs Stripe checkout session creation
   * 
   * Creates a Stripe checkout session using the prepared payload, stores the transaction
   * in memory, persists to snapshot file, and sends to MDBIN pending queue. Returns checkout URL.
   * 
   * Endpoint: POST /api/v1/payin/stripe/purchase
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * 
   * @param {string} req.body.action - Purchase action
   * @param {Object} req.body.ids - User IDs (uuid, suid)
   * 
   * @returns {Promise<void>} Sends HTTP response with checkout URL or error
   * 
   * @sideeffects
   * - Reads from: res.locals.stripePayload, res.locals.orderId, req.body
   * - Makes HTTP requests to: Stripe API (checkout.sessions.create)
   * - Writes to: this.appConfig.storage.Transactions (pushes transaction)
   * - Writes to: Snapshot file (persistTransactionSnapshot)
   * - Makes HTTP requests to: MDBIN node (pending/upsert endpoint)
   * 
   * @throws {200} Success - Returns Stripe checkout URL
   * @throws {500} Internal Server Error - Stripe API communication failed
   * 
   * @note
   * - Transaction stored in memory for webhook/reconciliation processing
   * - Snapshot file provides fail-safety for transaction persistence
   * - MDBIN pending queue allows database-backed transaction tracking
   * - Checkout URL is used by client to redirect user to Stripe payment page
   */
  async performStripeTransaction(req,res)
  {
    const { ids, action } = req.body

    // Establish session with Stripe API
    let session
    try { session = await stripe.checkout.sessions.create(res.locals.stripePayload) } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'Something went wrong communicating with Stripe API. Rejecting.', { 'x-request-id': res?.locals?.correlationId, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 500,
            node: 'PayIn',
            message: 'Something went wrong communicating with Stripe API. Rejecting.'
          }
        }
      })
    }

    // Forming transaction object for future reference by periodics/webhooks to conclude the transaction
    const transaction = { 
      ids,
      action,
      orderId: res.locals.orderId,
      session: { id: session?.id || null, state: session?.status || null },
      stripe: {
        session,            // created on construction
        payment:      null, // update later in periodics
        subscription: null  // update later in periodics
      },
      times: { created_at: Date.now(), payment_completed_on: null },
      processing: {
        system: {
          needed: false,
          last_epoch: null,
          attempts: 0,
          err: null,
          mdbinNode: false,
          sessionNode: false
        },
        audit: {
          needed: false,
          reason: null,
          epoch: null,
          ttl_bump: false
        }
      }
    }

    // Log info
    LogInfo('PayIn', 'PayIn_APIware_t.js', 'Stripe payment initiated.', {
      'x-request-id': res?.locals?.correlationId,
      orderId: transaction?.orderId,
      checkout_session_id: transaction?.stripe?.checkout_session_id,
      payment_intent_id: transaction?.stripe?.payment_intent_id,
      created_at: transaction?.times?.created_at
    })

    // Store the transaction in state for further management with webhook or manual
    // checks upon API failure.
    // NOTE: The Transactions set in storage is iterated over to manually confirm
    //       session status in the event of Stripe API webhook failure
    // NOTE: Should we omit the session URL so that its not stored in storage?
    //       Which data-points do we absolutely need retain vs. not?
    //       Would reducing object increase performance and security? etc.
    this.appConfig.storage.Transactions.push(transaction)

    // Persist to flat-file snapshot for fail-safety (fire-and-forget)
    this.persistTransactionSnapshot(transaction)

    // Persist to MDBIN pending (fire-and-forget)
    this.#sendPendingUpsert(transaction)

    // Return to the request node status
    // Note: The orderId does not need to be sent to the user yet - it will be provided
    //       to the client upon backend confirmation.
    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'OK', code: 200, node: 'PayIn', message: 'Successfully created Stripe session.' },
        body: { url: session?.url } // Used to redirect the user to the custom hosted stripe page
      }
    })
  }

  /**
   * Cancels the latest unfinished Stripe checkout for a user
   *
   * Explicitly expires the active Stripe Checkout session after the user returns
   * via the cancel flow, then evicts the pending transaction from local storage so
   * a retry is not blocked by the duplicate-pending guard.
   *
   * Endpoint: POST /api/v1/payin/stripe/cancel-pending
   *
   * @param {Object} req - Express request object
   * @param {Object} req.body.ids - User IDs (uuid, suid)
   * @param {Object} res - Express response object
   *
   * @returns {Promise<void>} Sends HTTP response describing whether a pending checkout was released
   */
  async cancelPendingStripeTransaction(req,res)
  {
    const { ids } = req.body
    const now = Math.floor(Date.now() / 1000)
    const cancelableStates = new Set(['disputed', 'refunded', 'past_due', 'unpaid', 'incomplete_expired'])
    const asSec = (value) => value > 1e11 ? Math.floor(value / 1000) : value

    const pendingTransaction = [...(this.appConfig?.storage?.Transactions || [])]
      .reverse()
      .find((tr) => {
        if (tr?.ids?.uuid !== ids?.uuid) return false
        if (tr?.times?.payment_completed_on) return false
        if (cancelableStates.has(tr?.state)) return false

        const createdSec = asSec(tr?.times?.created_at || 0) || 0
        return (now - createdSec) < (5 * 60)
      })

    if (!pendingTransaction) {
      return res.status(200).send({
        'PubSub Response': {
          header: {
            status: 'OK',
            code: 200,
            node: 'PayIn',
            message: 'No pending Stripe checkout found to cancel.'
          }
        }
      })
    }

    const sessionId = pendingTransaction?.session?.id || pendingTransaction?.stripe?.session?.id
    if (sessionId) {
      try {
        await stripe.checkout.sessions.expire(sessionId)
      } catch (err) {
        const message = String(err?.message || err)
        const alreadyTerminal = /already (expired|complete)|cannot expire/i.test(message)

        if (!alreadyTerminal) {
          LogErr('PayIn', 'PayIn_APIware_t.js', 'Failed to expire Stripe checkout session during cancellation.', {
            'x-request-id': res?.locals?.correlationId,
            orderId: pendingTransaction?.orderId,
            sessionId,
            error: message
          })
          return res.status(502).send({
            'PubSub Response': {
              header: {
                status: 'Error',
                code: 502,
                node: 'PayIn',
                message: 'Failed to cancel the current Stripe checkout session.'
              }
            }
          })
        }

        LogInfo('PayIn', 'PayIn_APIware_t.js', 'Stripe checkout session already terminal during cancellation.', {
          orderId: pendingTransaction?.orderId,
          sessionId,
          message
        })
      }
    }

    this.evictTransaction(pendingTransaction)
    await this.flushTransactionsSnapshot()

    return res.status(200).send({
      'PubSub Response': {
        header: {
          status: 'OK',
          code: 200,
          node: 'PayIn',
          message: 'Canceled pending Stripe checkout.'
        },
        body: {
          orderId: pendingTransaction?.orderId || null
        }
      }
    })
  }

  /**
   * Parses and verifies Stripe webhook event
   * 
   * Verifies the Stripe webhook signature and parses the event. Extracts transaction
   * reference from storage and populates res.locals with event and transaction data.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @param {Buffer} req.body - Raw request body (from express.raw())
   * @param {string} req.headers['stripe-signature'] - Stripe webhook signature
   * 
   * @returns {void} Calls next() if valid, or sends 401 response
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Transactions
   * - Writes to: res.locals.stripeEvent, res.locals.transactionRef, res.locals.now, res.locals.stats
   * 
   * @throws {401} Unauthorized - Invalid webhook signature (CRITICAL - update Stripe URL immediately)
   * 
   * @note
   * - Uses Stripe webhook signature verification for security
   * - Finds transaction by metadata.uuid from event
   * - Logs error if metadata.uuid is missing
   * - Critical security: Invalid signature means webhook URL may be compromised
   */
  /* ~ WEBHOOK MIDDLEWARE ~ */
  // Parse
  parseStripeUpdate (req, res, next) {
    let stripeEvent
    try {
      stripeEvent = stripe.webhooks.constructEvent(
        req.body,
        req.headers['stripe-signature'],
        API_STRIPE_WEBHOOK_SECRET
      )

      const uuid = stripeEvent?.data?.object?.metadata?.uuid
      if (!uuid) LogErr('PayIn','PayIn_APIware_t.js','webhook missing metadata.uuid', { 'x-request-id': res?.locals?.correlationId })

      LogInfo('PayIn', 'PayIn_APIware_t.js', 'webhook verified', { 'x-request-id': res?.locals?.correlationId })
    } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'CRITICAL: webhook signature failed — update Stripe URL **immediately**', { 'x-request-id': res?.locals?.correlationId, err: String(err?.message || err) })
      return res.status(401).send()
    }

    const uuid = stripeEvent?.data?.object?.metadata?.uuid
    const txs  = this.appConfig?.storage?.Transactions || []
    const transactionRef = txs.find(tr => tr?.ids?.uuid === uuid)

    res.locals.stats          = res.locals.stats || {}
    res.locals.stripeEvent    = stripeEvent
    res.locals.transactionRef = transactionRef
    res.locals.now            = Math.floor(Date.now() / 1000)

    return next()
  }

  /**
   * Prevents processing webhooks for missing transactions
   * 
   * Checks if transaction reference exists in local storage. If not found, returns
   * success (no-op) to acknowledge webhook receipt without processing.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next() if transaction exists, or sends 200 response (no-op)
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef
   * 
   * @note
   * - Returns 200 OK if transaction not found (idempotent webhook handling)
   * - Logs event type for debugging
   */
  // Prevention
  preventMissingTransaction (_, res, next) {
    const tr = res.locals.transactionRef
    if (!tr) {
      const type = res.locals?.stripeEvent?.type || ''
      LogInfo('PayIn', 'PayIn_APIware_t.js', 'preventMissingTransaction: no matching tx (noop)', { type })
      return res.status(200).send('ok')
    }
    return next()
  }
  /**
   * Prevents processing unhandled Stripe event types
   * 
   * Filters webhook events to only process supported event types. Returns success
   * for unsupported events without processing.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next() if event type is supported, or sends 200 response (no-op)
   * 
   * @sideeffects
   * - Reads from: res.locals.stripeEvent.type
   * 
   * @note
   * - Supported events: checkout.session.completed, payment_intent.*, charge.*, invoice.*, customer.subscription.*
   * - Returns 200 OK for unsupported events (idempotent webhook handling)
   * - Logs dropped event types for monitoring
   */
  preventUnhandledEventTypes (_, res, next) {
    const allowed = new Set([
      'checkout.session.completed',
      'payment_intent.succeeded',
      'payment_intent.payment_failed',
      'charge.dispute.created',
      'charge.dispute.closed',
      'charge.refunded',
      'invoice.paid',
      'invoice.payment_failed',
      'customer.subscription.updated',
      'customer.subscription.created',
      'customer.subscription.deleted'
    ])
    const type = res.locals?.stripeEvent?.type || ''
    if (!allowed.has(type)) {
      LogInfo('PayIn', 'PayIn_APIware_t.js', 'preventUnhandledEventTypes: dropped', { 'x-request-id': res?.locals?.correlationId, type })
      return res.status(200).send('ok')
    }
    return next()
  }
  /**
   * Prevents duplicate webhook event processing
   * 
   * Checks if the Stripe event ID has already been processed for this transaction.
   * Implements idempotency to prevent duplicate processing of the same webhook event.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next() if event not processed, or sends 200 response (no-op)
   * 
   * @sideeffects
   * - Reads from: res.locals.stripeEvent.id, res.locals.transactionRef.sync.last_stripe_event_id
   * 
   * @note
   * - Returns 200 OK if event already processed (idempotent webhook handling)
   * - Logs duplicate events for monitoring
   * - Compares event ID against transaction's last processed event ID
   */
  preventDuplicateProcessedEvent(_,res,next) {
    // idempotency: skip if we already processed this exact Stripe event id
    const evId = res.locals?.stripeEvent?.id
    const tr   = res.locals.transactionRef
    const already = tr?.sync?.last_stripe_event_id && tr.sync.last_stripe_event_id === evId
    if (already) {
      LogInfo('PayIn','PayIn_APIware_t.js','duplicate stripe event (skip)', { evId, orderId: tr?.orderId })
      return res.status(200).send('ok')
    }
    return next()
  }

  /**
   * Hydrates Stripe state from API (session, payment intent, subscription)
   * 
   * Fetches fresh data from Stripe API for checkout session, payment intent, and subscription.
   * Uses throttling to respect Stripe rate limits. Only hydrates if data is stale or missing.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {Promise<void>} Calls next() if successful, or sends 200 response (no-op on error)
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef, res.locals.stripeEvent, res.locals.now
   * - Makes HTTP requests to: Stripe API (sessions.retrieve, paymentIntents.retrieve, subscriptions.retrieve)
   * - Writes to: res.locals.transactionRef.stripe (session, payment, subscription), res.locals.stats.hydrated
   * 
   * @note
   * - Uses throttling (#throttle) to respect Stripe rate limits (max 8 concurrent, 50ms delay)
   * - Only hydrates if data is stale (>45 seconds old) or missing critical fields
   * - Removes sensitive customer data (email, customer_details) before storing
   * - Expands related objects (line_items, payment_intent, subscription, invoices)
   * - Tracks last hydration timestamp to avoid unnecessary API calls
   * - Gracefully handles errors (returns 200 OK to acknowledge webhook)
   */
  // Prep
  async hydrateStripeState (_, res, next) {
    const tr   = res.locals.transactionRef
    const ev   = res.locals.stripeEvent || {}
    const obj  = ev.data?.object || {}
    const now  = res.locals.now

    // resolve ids from event → cache → fallbacks
    const sid = (obj?.object === 'checkout.session' ? obj.id : null) ||
      tr?.session?.id ||
      tr?.stripe?.session?.id ||
      null
    const piid =
      (typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent?.id) ||
      tr?.stripe?.payment?.id ||
      tr?._stripe_ids?.payment_intent ||
      null
    const subid =
      (typeof obj.subscription === 'string' ? obj.subscription : obj.subscription?.id) ||
      (obj?.object === 'subscription' ? obj.id : null) ||
      tr?.stripe?.subscription?.id ||
      tr?._stripe_ids?.subscription ||
      null

    tr.stripe = tr.stripe || {}
    tr._stripe_last = tr._stripe_last || { session: 0, pi: 0, sub: 0 }
    const fresh = ts => Boolean(ts && (now - ts) < 45)

    // decide if we must hydrate session right now
    const s0   = tr.stripe.session
    const mode = s0?.mode || tr?.mode || obj.mode || (subid ? 'subscription' : undefined)
    const piKey =
      typeof (s0?.payment_intent ?? obj?.payment_intent) === 'string'
        ? (s0?.payment_intent ?? obj?.payment_intent)
        : (s0?.payment_intent?.id ?? obj?.payment_intent?.id)
    const invKey = s0?.subscription?.latest_invoice?.id || null
    const fulfillmentKey = mode === 'payment' ? piKey : invKey

    const missingCritical =
      (mode === 'payment' && !s0?.line_items) ||
      (!s0?.customer && !!obj?.customer)

    const newKey = fulfillmentKey && tr._last_hydrated_key !== fulfillmentKey
    const mustHydrateSession = Boolean(sid) && (newKey || missingCritical || !fresh(tr._stripe_last.session))

    try {
      // session (authoritative hydrate)
      if (mustHydrateSession) {
        const ses = await this.#throttle(() =>
          stripe.checkout.sessions.retrieve(sid, {
            expand: [
              'line_items',
              'line_items.data.price.product',
              'payment_intent',
              'subscription',
              'subscription.items',
              'subscription.latest_invoice.lines',
              'subscription.latest_invoice.payment_intent'
            ]
          })
        )

        delete ses.customer_email
        delete ses.customer_details

        tr.stripe.session = ses
        tr._stripe_last.session = now
        if (fulfillmentKey) tr._last_hydrated_key = fulfillmentKey

        // prime children + ids for follow-on hydrates
        if (ses?.payment_intent) tr.stripe.payment = ses.payment_intent
        if (ses?.subscription)   tr.stripe.subscription = ses.subscription
      }

      // re-resolve ids after possible session hydrate
      const s    = tr.stripe.session
      const piId = piid ||
        (typeof s?.payment_intent === 'string' ? s?.payment_intent : s?.payment_intent?.id) ||
        null
      const subId = subid || s?.subscription?.id || null

      // payment intent (for disputes/refunds)
      const needPi = !!piId &&
        (!tr.stripe.payment || tr.stripe.payment.id !== piId || !fresh(tr._stripe_last.pi))
      if (needPi) {
        tr.stripe.payment = await this.#throttle(() =>
          stripe.paymentIntents.retrieve(piId, {
            expand: ['latest_charge.dispute', 'latest_charge.refunds']
          })
        )
        tr._stripe_last.pi = now
      }

      // subscription (kept for completeness even if you don’t use invoices)
      const needSub = !!subId &&
        (!tr.stripe.subscription || tr.stripe.subscription.id !== subId || !fresh(tr._stripe_last.sub))
      if (needSub) {
        tr.stripe.subscription = await this.#throttle(() =>
          stripe.subscriptions.retrieve(subId, {
            expand: [
              'latest_invoice.payment_intent.latest_charge.dispute',
              'latest_invoice.payment_intent.latest_charge.refunds'
            ]
          })
        )
        tr._stripe_last.sub = now
      }

      res.locals.stats.hydrated = true
      return next()
    } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'hydrateStripeState failed', { 'x-request-id': res?.locals?.correlationId, orderId: tr?.orderId, error: err?.message || String(err) })
      return res.status(200).send('ok')
    }
  }
  /**
   * Updates transaction reference with session state
   * 
   * Updates the transaction's session object with the latest Stripe session state.
   * Ensures processing structure exists for downstream middleware.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef.stripe.session
   * - Writes to: res.locals.transactionRef.session, res.locals.transactionRef.processing, res.locals.stats.updated
   * 
   * @note
   * - Syncs session.id and session.state from hydrated Stripe data
   * - Ensures processing structure exists (#ensureProcessing)
   */
  updateTransactionsRef (_, res, next) {
    const tr = res.locals.transactionRef

    if (tr?.session?.id && tr?.stripe?.session?.id) {
      tr.session = { id: tr.stripe.session.id, state: tr.stripe.session.status }
    } else if (tr?.stripe?.session?.id && !tr?.session) {
      tr.session = { id: tr.stripe.session.id, state: tr.stripe.session.status }
    }

    this.#ensureProcessing(tr)
    res.locals.stats.updated = true
    return next()
  }
  /**
   * Sets transaction status flags based on Stripe state
   * 
   * Analyzes Stripe session and payment/subscription state to determine transaction status.
   * Sets payment_completed_on timestamp, processing flags, and state transitions (disputed, refunded, etc.).
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef.stripe, res.locals.stripeEvent, res.locals.now
   * - Writes to: res.locals.transactionRef (times, processing, state, stripe.webhook_event_ids_processed)
   * 
   * @note
   * - Payment mode: Checks payment_intent for disputes and refunds
   * - Subscription mode: Checks subscription status for unpaid/past_due/incomplete_expired
   * - Sets processing.system.needed = true when payment completes
   * - Tracks processed event IDs for idempotency
   * - State transitions: disputed, refunded, active, unpaid, past_due, incomplete_expired
   */
  setStatusFlags (_, res, next) {
    const now = res.locals.now
    const tr  = res.locals.transactionRef
    const s   = tr?.stripe?.session

    const isComplete       = s?.status === 'complete'
    const isPaid           = ['paid','no_payment_required'].includes(s?.payment_status)
    const isPaidComplete   = isComplete && isPaid

    const piId  = typeof s?.payment_intent === 'string' ? s.payment_intent : s?.payment_intent?.id
    const invId = s?.subscription?.latest_invoice?.id
    const fulfillmentKey = s?.mode === 'payment' ? piId : invId

    const evId = res?.locals?.stripeEvent?.id
    tr.stripe = tr.stripe || {}
    tr.stripe.webhook_event_ids_processed = tr.stripe.webhook_event_ids_processed || []
    const alreadySawEvent = evId && tr.stripe.webhook_event_ids_processed.includes(evId)

    const isNewUpdate =
      isPaidComplete &&
      Boolean(fulfillmentKey) &&
      tr._last_fulfillment_key !== fulfillmentKey &&
      (!evId || !alreadySawEvent)

    if (isPaidComplete && isNewUpdate) {
      tr.times = tr.times || {}
      if (!tr.times.payment_completed_on) tr.times.payment_completed_on = now

      this.#markSystemProcessingNeeded(tr)
      tr._last_fulfillment_key = fulfillmentKey
      tr._last_fulfillment_epoch = now
      if (evId) tr.stripe.webhook_event_ids_processed.push(evId)
    }

    if (s?.mode === 'payment') {
      const latest   = tr?.stripe?.payment?.latest_charge
      const disputed = Boolean(latest?.dispute)
      const refunded = Boolean(latest?.refunded) || (latest?.refunds?.total_count > 0)

      if (disputed && tr.state !== 'disputed') {
        tr.state = 'disputed'
        tr.processing.audit.needed   = true
        tr.processing.audit.reason   = 'charge_dispute'
        tr.processing.audit.epoch    = now
        tr.processing.audit.ttl_bump = true
        this.#markSystemProcessingNeeded(tr)
      }
      if (refunded && tr.state !== 'refunded') {
        tr.state = 'refunded'
        tr.processing.audit.needed   = true
        tr.processing.audit.reason   = 'charge_refund'
        tr.processing.audit.epoch    = now
        tr.processing.audit.ttl_bump = true
        this.#markSystemProcessingNeeded(tr)
      }
    }

    if (s?.mode === 'subscription') {
      const sub = tr?.stripe?.subscription
      const map = { unpaid:'subscription_unpaid', past_due:'subscription_past_due', incomplete_expired:'subscription_incomplete_expired' }

      const isBad = sub?.status && Object.prototype.hasOwnProperty.call(map, sub.status)
      const isNew = tr.state !== sub?.status

      if (isBad && isNew) {
        tr.state = sub.status
        tr.processing.audit.needed   = true
        tr.processing.audit.reason   = map[sub.status]
        tr.processing.audit.epoch    = now
        tr.processing.audit.ttl_bump = true
        this.#markSystemProcessingNeeded(tr)
      }

      const becameActive = sub?.status === 'active' && tr.state !== 'active'
      if (becameActive) {
        tr.state = 'active'
        tr.processing.audit.needed   = true
        tr.processing.audit.reason   = 'subscription_active'
        tr.processing.audit.epoch    = now
        this.#markSystemProcessingNeeded(tr)
      }
    }

    return next()
  }
  /**
   * Resolves dispute outcome from Stripe webhook
   * 
   * Handles charge.dispute.closed events to update transaction state based on dispute
   * resolution (won or lost). Updates processing flags accordingly.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next() if not dispute close event, or processes and calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef.stripe.payment, res.locals.stripeEvent, res.locals.now
   * - Writes to: res.locals.transactionRef (state, processing)
   * 
   * @note
   * - Only processes charge.dispute.closed events
   * - Won: Clears disputed state, sets processing flags
   * - Lost: Sets state to 'refunded', triggers chargeback processing
   * - TTL bump: Lost disputes extend TTL for audit purposes
   */
  resolveDisputeOutcome (_, res, next) {
    const now  = res.locals.now
    const tr   = res.locals.transactionRef
    const type = res.locals?.stripeEvent?.type || ''

    const isCloseEvent = type === 'charge.dispute.closed'
    if (!isCloseEvent) return next()

    const latest = tr?.stripe?.payment?.latest_charge
    const status = latest?.dispute?.status || null

    const won  = status === 'won'
    const lost = status === 'lost'

    if (!won && !lost) return next()

    this.#ensureProcessing(tr)

    if (won) {
      if (tr.state === 'disputed') tr.state = null
      tr.processing.audit.needed   = true
      tr.processing.audit.reason   = 'dispute_won'
      tr.processing.audit.epoch    = now
      tr.processing.audit.ttl_bump = false
      this.#markSystemProcessingNeeded(tr)
    }

    if (lost) {
      tr.state = 'refunded'
      tr.processing.audit.needed   = true
      tr.processing.audit.reason   = 'dispute_lost'
      tr.processing.audit.epoch    = now
      tr.processing.audit.ttl_bump = true
      this.#markSystemProcessingNeeded(tr)
    }

    return next()
  }
  /**
   * Adjusts transaction TTL based on completion and audit flags
   * 
   * Updates transaction TTL (time-to-live) based on payment completion and audit requirements.
   * Extends TTL for completed transactions and audit scenarios (chargebacks, disputes).
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef (times, processing), res.locals.now
   * - Writes to: res.locals.transactionRef.ttl, res.locals.transactionRef.processing.audit.ttl_bump
   * 
   * @note
   * - Completed transactions: TTL = payment_completed_on + 180 days
   * - Audit TTL bump: TTL = now + 30 days (for chargebacks, disputes)
   * - Lost disputes: TTL = now + 60 days (extended audit retention)
   * - Always uses Math.max to preserve existing longer TTLs
   */
  adjustTTL (_, res, next) {
    const now = res.locals.now
    const tr  = res.locals.transactionRef

    const hasCompletedAt = Boolean(tr?.times?.payment_completed_on)
    if (hasCompletedAt) {
      const activeSubscription = tr?.action?.endsWith('_subs') &&
        Boolean(tr?._stripe_ids?.subscription || tr?.stripe?.subscription?.id)
      const ttlAnchor = activeSubscription
        ? tr?._last_fulfillment_epoch || tr.times.payment_completed_on
        : tr.times.payment_completed_on
      const target = ttlAnchor + 180 * 24 * 3600
      tr.ttl = Math.max(tr?.ttl ?? 0, target)
    }

    const needBump = tr?.processing?.audit?.ttl_bump === true
    if (needBump) {
      const target = now + 30 * 24 * 3600
      tr.ttl = Math.max(tr?.ttl ?? 0, target)
      tr.processing.audit.ttl_bump = false
    }

    const lostCase = tr?.processing?.audit?.reason === 'dispute_lost'
    if (lostCase) {
      const target = now + 60 * 24 * 3600
      tr.ttl = Math.max(tr?.ttl ?? 0, target)
    }

    return next()
  }

  /**
   * Fetches transaction reference from storage (fallback)
   * 
   * Fallback method to find transaction reference if not already set by parseStripeUpdate.
   * Searches by checkout session ID or payment intent ID.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.stripeEvent, this.appConfig.storage.Transactions
   * - Writes to: res.locals.transactionRef
   * 
   * @note
   * - Only runs if transactionRef not already set
   * - Searches by session ID first, then payment intent ID
   * - Logs error if IDs are missing
   * - Logs info if no match found (may be expected for some events)
   */
  // Conclude
  fetchTransactionRef (_, res, next) {
    const ev   = res.locals.stripeEvent
    const obj  = ev?.data?.object
    const sid  = obj?.object === 'checkout.session' ? obj?.id : null
    const piid = typeof obj?.payment_intent === 'string'
      ? obj?.payment_intent
      : obj?.payment_intent?.id
    const subid = (typeof obj?.subscription === 'string'
      ? obj?.subscription
      : obj?.subscription?.id) ||
      (obj?.object === 'subscription' ? obj?.id : null)

    const txs = this.appConfig?.storage?.Transactions || []
    const fallbackRef = res.locals.transactionRef || null
    let tr = sid ? txs.find(t => t?.session?.id === sid) : null

    if (!tr && piid) tr = txs.find(t => t?.stripe?.payment?.id === piid || t?._stripe_ids?.payment_intent === piid)
    if (!tr && subid) tr = txs.find(t =>
      t?._stripe_ids?.subscription === subid ||
      t?.stripe?.subscription?.id === subid
    )

    res.locals.transactionRef = tr || fallbackRef || null

    if (!sid && !piid && !subid) LogErr('PayIn','fetchTransactionRef','missing ids', { 'x-request-id': res?.locals?.correlationId })
    else if (!tr)                LogInfo('PayIn','fetchTransactionRef','no match', { 'x-request-id': res?.locals?.correlationId, sid, piid, subid })

    return next()
  }
  /**
   * Handles transaction update to MDBIN node
   * 
   * Sends transaction sync data to MDBIN node for MongoDB persistence. Only processes
   * if processing is needed and TTL is alive. Skips if no changes detected (signature comparison).
   * Enqueues chargeback if transaction is in chargeback/refund state.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {Promise<void>} Calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef, res.locals.now, res.locals.stripeEvent
   * - Makes HTTP requests to: MDBIN node (update endpoint, chargebacks/enqueue endpoint)
   * - Writes to: MongoDB (User document transactions), res.locals.transactionRef.__last_sync_sig,
   *   res.locals.transactionRef.processing.system.mdbinNode
   * 
   * @note
   * - Only processes if processing.system.needed === true and TTL is alive
   * - Builds sync payload (#toSync) with transaction summary
   * - Uses signature comparison to skip writes if no changes
   * - Enqueues chargeback to MDBIN if state is refunded or reason is charge_refund/dispute_lost
   * - Updates user document with transaction data (access level, bits, gift codes, etc.)
   */
  /**
   * Creates a Stripe Billing Portal session for an authenticated user
   * 
   * Looks up the user's Stripe customer_id from their most recent subscription record in
   * MDBIN, then calls Stripe to create a hosted billing-portal URL. The portal lets the user
   * cancel, update payment details, and view invoice history without any additional server-side
   * cancellation logic needed.
   * 
   * Endpoint: POST /api/v1/payin/stripe/billing-portal
   * 
   * @param {Object} req - Express request object ({ body: { ids: { uuid } } })
   * @param {Object} res - Express response object
   * 
   * @returns {void} Sends 200 with portal URL or 4xx/5xx on error
   * 
   * @sideeffects
   * - Reads from: MDBIN (user subscription records)
   * - Makes HTTP requests to: Stripe API (billingPortal.sessions.create)
   */
  async createBillingPortalSession (req, res) {
    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_STRIPE_REDIRECT_URL
    } = process.env

    const { uuid } = req.body?.ids || {}

    try {
      // Look up user's subscriptions from MDBIN to get the Stripe customer_id.
      // Must use 'secured' depth — 'secured-transactions_only' strips the stripe field.
      const queryUri  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const queryBody = {
        findType:   'one',
        filterBy:   { _id: uuid },
        queryDepth: 'secured'
      }
      const queryHdrs = { headers: { context: 'user', 'ms-secure-key': API_MS_SECURE_KEY } }

      const queryRes   = await axios.post(queryUri, queryBody, queryHdrs)
      const userDoc    = queryRes?.data?.['PubSub Response']?.payload?.[0]
      const subs       = userDoc?.secured?.transactions?.access?.subscriptions || []

      // Find the most recent subscription that has a customer_id
      const latestSub  = [...subs].reverse().find(s => s?.stripe?.customer_id)
      const customerId = latestSub?.stripe?.customer_id

      if (!customerId) {
        return res.status(404).send({
          'PubSub Response': { header: { status: 'Error', code: 404, node: 'PayIn' }, err: 'No active subscription found.' }
        })
      }

      const session = await stripe.billingPortal.sessions.create({
        customer:   customerId,
        return_url: `${API_STRIPE_REDIRECT_URL}/app`
      })

      return res.status(200).send({
        'PubSub Response': { header: { status: 'OK', code: 200, node: 'PayIn' }, body: { url: session.url } }
      })
    } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', 'createBillingPortalSession failed', { 'x-request-id': res?.locals?.correlationId, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': { header: { status: 'Error', code: 500, node: 'PayIn' }, err: 'Failed to create billing portal session.' }
      })
    }
  }
  /**
   * Cancels all prior Stripe subscriptions for a user when a new one is activated
   * 
   * Called fire-and-forget after a new subscription is successfully written to MDBIN.
   * Looks up the user's subscription records and cancels any active Stripe subscriptions
   * whose subscription_id differs from the newly activated one. This handles the tier-upgrade
   * case (e.g. tier 1 → tier 2) so the old subscription stops billing immediately.
   * 
   * @param {string|number} uuid          - User's internal UUID (MDBIN _id)
   * @param {string}        newSubId      - The newly activated Stripe subscription ID to keep
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: MDBIN (user subscription records)
   * - Makes HTTP requests to: Stripe API (subscriptions.cancel, fire-and-forget per old sub)
   * 
   * @note
   * - Errors are caught per subscription so one failure does not block the others
   * - Uses `cancel_at_period_end: false` to cancel immediately (user already on new tier)
   */
  async #cancelPreviousSubscriptions (uuid, newSubId) {
    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    try {
      const queryUri  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const queryBody = {
        findType:   'one',
        filterBy:   { _id: uuid },
        queryDepth: 'secured'
      }
      const queryHdrs = { headers: { context: 'user', 'ms-secure-key': API_MS_SECURE_KEY } }

      const queryRes = await axios.post(queryUri, queryBody, queryHdrs)
      const userDoc  = queryRes?.data?.['PubSub Response']?.payload?.[0]
      const subs     = userDoc?.secured?.transactions?.access?.subscriptions || []

      for (const sub of subs) {
        const subId = sub?.stripe?.subscription_id
        if (!subId || subId === newSubId) continue
        stripe.subscriptions.cancel(subId).catch(err =>
          LogErr('PayIn', 'PayIn_APIware_t.js', '#cancelPreviousSubscriptions: cancel failed', { subId, error: err?.message || String(err) })
        )
      }
    } catch (err) {
      LogErr('PayIn', 'PayIn_APIware_t.js', '#cancelPreviousSubscriptions: query failed', { uuid, error: err?.message || String(err) })
    }
  }
  async handleUpdateViaMdbinNode (_, res, next) {
    const now = res.locals.now
    const tr  = res.locals.transactionRef

    const ttlAlive   = (tr?.ttl ?? (now + 1)) > now
    const shouldShip = tr?.processing?.system?.needed === true && ttlAlive
    if (!shouldShip) return next()
    if (tr?.processing?.system?.mdbinNode === true) return next()

    // build durable mongo doc from transactionRef
    tr.sync = this.#toSync(tr, res.locals?.stripeEvent?.id)

    // change detection: skip write if no change
    const nextSig = JSON.stringify(tr.sync)
    const prevSig = tr.__last_sync_sig
    if (nextSig === prevSig) {
      tr.processing.system.mdbinNode = true
      return next()
    }

    try {
      await this.#sendUpdateToMDBIN({res, trRef: tr }) // upsert tr.sync into MongoDB
      tr.__last_sync_sig = nextSig
      tr.processing.system.mdbinNode = true

      // chargeback enqueue (fire-and-forget) when in chargeback/refund state
      const reason = tr?.processing?.audit?.reason
      const isChargeback = tr?.state === 'refunded' || reason === 'charge_refund' || reason === 'dispute_lost'
      if (isChargeback) {
        this.#sendChargebackToMDBIN(tr)
      }

      // cancel any prior subscriptions for this user now that a new tier is active
      const isNewSub = tr?.action?.endsWith('_subs') && tr?.stripe?.subscription?.id
      if (isNewSub) {
        this.#cancelPreviousSubscriptions(tr?.ids?.uuid, tr.stripe.subscription.id)
      }
    } catch (err) {
      tr.processing.system.mdbinNode = false
      LogErr('PayIn', 'PayIn_APIware_t.js', 'handleUpdateViaMdbinNode failed', { 'x-request-id': res?.locals?.correlationId, orderId: tr?.orderId, error: err?.message || String(err) })
    }

    return next()
  }
  /**
   * Handles transaction update to Session node
   * 
   * Notifies Session node of transaction completion via socket event. Only processes
   * if processing is needed and TTL is alive. Includes chargeback information if applicable.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {Promise<void>} Calls next()
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef, res.locals.now
   * - Emits socket events: 'feedback#pay:stripe' to Session node
   * - Writes to: res.locals.transactionRef.processing.system.sessionNode
   * 
   * @note
   * - Only processes if processing.system.needed === true and TTL is alive
   * - Sends transaction data (ids, action, orderId) to Session node
   * - Includes chargeback reason if transaction is in chargeback/refund state
   * - Session node updates user state based on transaction completion
   */
  async handleUpdateViaSessionNode (_, res, next) {
    const now = res.locals.now
    const tr  = res.locals.transactionRef

    const ttlAlive   = (tr?.ttl ?? (now + 1)) > now
    const shouldShip = tr?.processing?.system?.needed === true && ttlAlive
    if (!shouldShip) return next()
    if (tr?.processing?.system?.sessionNode === true) return next()

    try {
      await this.#sendUpdateToSession(tr)
      tr.processing.system.sessionNode = true
    } catch (err) {
      tr.processing.system.sessionNode = false
      LogErr('PayIn', 'PayIn_APIware_t.js', 'handleUpdateViaSessionNode failed', { 'x-request-id': res?.locals?.correlationId, orderId: tr?.orderId, error: err?.message || String(err) })
    }

    return next()
  }
  /**
   * Handles final processing indicator updates
   * 
   * Finalizes transaction processing by clearing processing flags, updating timestamps,
   * and deleting from MDBIN pending queue. Sends final webhook response.
   * 
   * Endpoint: POST /webhook/v1/payin/stripe/{RANDOM_STR}
   * 
   * @param {Object} _ - Express request object (unused)
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @returns {void} Sends 200 OK response
   * 
   * @sideeffects
   * - Reads from: res.locals.transactionRef, res.locals.now
   * - Writes to: res.locals.transactionRef.processing, res.locals.stats.localStored
   * - Makes HTTP requests to: MDBIN node (pending/delete endpoint)
   * 
   * @note
   * - Only finalizes if processing.system.needed === true and TTL is alive
   * - Clears processing.system.needed and processing.audit.needed flags
   * - Updates last_epoch and increments attempts counter
   * - Deletes transaction from MDBIN pending queue (best-effort)
   * - Always returns 200 OK to acknowledge webhook receipt
   */
  handleUpdateProcessingIndicators (_, res) {
    const now = res.locals.now
    const tr  = res.locals.transactionRef

    const ttlAlive      = (tr?.ttl ?? (now + 1)) > now
    const mdbinDone = tr?.processing?.system?.mdbinNode === true
    const sessionDone = tr?.processing?.system?.sessionNode === true
    const shouldFinalize = tr?.processing?.system?.needed === true && ttlAlive && mdbinDone && sessionDone

    if (shouldFinalize) {
      tr.processing.system.needed     = false
      tr.processing.system.last_epoch = now
      tr.processing.system.attempts   = (tr.processing.system.attempts ?? 0) + 1
      if (tr?.processing?.audit?.needed === true) tr.processing.audit.needed = false
      res.locals.stats.localStored = true

      // Evict from memory unless still at risk of future dispute/chargeback webhooks.
      // Risky transactions must remain in memory so fetchTransactionRef can locate them
      // when charge.dispute.closed or charge.refunded webhooks arrive later.
      const isRisky = ['disputed','refunded','past_due','unpaid','incomplete_expired'].includes(tr?.state)
      const isActiveSubscription = tr?.action?.endsWith('_subs') &&
        Boolean(tr?.stripe?.subscription?.id || tr?._stripe_ids?.subscription)
      if (!isRisky && !isActiveSubscription) {
        this.evictTransaction(tr)
      } else {
        // Keep active subscriptions addressable for later invoice/subscription webhooks.
        if (isActiveSubscription) this.#sendPendingUpsert(tr)
        else this.#deletePendingInMDBIN(tr)
      }
    }

    // finalize webhook response here
    return res.status(200).send('ok')
  }
}
