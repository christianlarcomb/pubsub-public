// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import Socketware_t from './ps_modules/Socketware_t.js'
import * as EI_t from './ps_modules/EventIdentifier_t.js'
import { LogInfo, LogWarn, LogErr } from './ps_modules/LogMessage_t.js'
import axios from 'axios'
import { normalizeSnowflakeId, collapseTrailingArrays } from './ps_modules/CommonHelperFuncs_t.js'
import PubSubClock_t from './ps_modules/PubSubClock_t.js'
import NcmecClient from './helpers/ncmec-client.js'
import { SearchEngine } from './helpers/search-engine.js'

const __filename = 'Session_Socketware_t.js'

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

/** Must match `status.balances.watchSeconds` keys on User model (mdbin). */
const USER_WATCH_SECONDS_QUALITY_KEYS = new Set([
  '480p_60fps', '480p_120fps', '720p_60fps', '720p_120fps',
  '1080p_60fps', '1080p_120fps', '1440p_60fps', '1440p_120fps',
  '2160p_60fps', '2160p_120fps'
])

/** `mod-panel-action#assign-access-level` — how to touch `status.balances.watchSeconds.*` */
const ASSIGN_ACCESS_WATCH_MODES = new Set(['omit', 'append', 'hard_set'])

const resolveAssignAccessWatchSecondsMode = (data, accessLevel) => {
  const raw = data?.watchSecondsMode
  if (typeof raw === 'string' && ASSIGN_ACCESS_WATCH_MODES.has(raw)) {
    return raw
  }
  if (typeof data?.syncWatchSecondsToTier === 'boolean') {
    return data.syncWatchSecondsToTier ? 'hard_set' : 'omit'
  }
  return accessLevel >= 0 ? 'append' : 'omit'
}

const MAX_ADMIN_ACCESS_END_MS = () => Date.now() + 100 * 365 * 86400000
const MAX_ADMIN_WATCH_SECONDS_DELTA = 100 * 365 * 24 * 3600

const computeAccessExpirationEpochFromDuration = (accessDuration) => {
  const API_META_EPOCH_NUM = Number(process.env.API_META_EPOCH || 0)
  if (!accessDuration || typeof accessDuration !== 'object') {
    return { err: 'Missing accessDuration.' }
  }
  const { unit } = accessDuration
  if (unit === 'infinite') {
    return { exp: -1 }
  }
  const amount = Number(accessDuration.amount)
  if (!Number.isInteger(amount) || amount < 1) {
    return { err: 'Invalid access duration amount.' }
  }
  const DAY_MS = 86400000
  const nowMs = Date.now()
  const capEndMs = MAX_ADMIN_ACCESS_END_MS()
  let endMs
  if (unit === 'day') {
    endMs = nowMs + amount * DAY_MS
  } else if (unit === 'week') {
    endMs = nowMs + amount * 7 * DAY_MS
  } else if (unit === 'year') {
    endMs = nowMs + amount * 365 * DAY_MS
  } else if (unit === 'month') {
    const d = new Date(nowMs)
    d.setMonth(d.getMonth() + amount)
    endMs = d.getTime()
  } else {
    return { err: 'Invalid access duration unit.' }
  }
  if (!Number.isFinite(endMs) || endMs > capEndMs) {
    return { err: 'Access duration too long.' }
  }
  return { exp: endMs - API_META_EPOCH_NUM }
}

const convertWatchAmountUnitToSeconds = (amount, unit) => {
  const n = Number(amount)
  if (!Number.isInteger(n) || n < 0) {
    return { err: 'Amount must be a non-negative integer.' }
  }
  let sec
  if (unit === 'seconds') {
    sec = n
  } else if (unit === 'minutes') {
    sec = n * 60
  } else if (unit === 'hours') {
    sec = n * 3600
  } else if (unit === 'days') {
    sec = n * 24 * 3600
  } else {
    return { err: 'Invalid watch-seconds unit.' }
  }
  if (sec > MAX_ADMIN_WATCH_SECONDS_DELTA) {
    return { err: 'Watch-seconds grant too large.' }
  }
  return { sec }
}

/**
 * Session Socketware - Socket.IO event handlers for Session node
 *
 * This class extends Socketware_t to provide Socket.IO event handlers for the Session microservice.
 * It handles data synchronization, search/query operations, user reports/suggestions, moderation
 * actions, purchase handling, gift code redemption, and NCMEC reporting.
 *
 * @class Session_Socketware_t
 * @extends {Socketware_t}
 *
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Content, Users, Reports, Suggestions, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.middleware - Common socket middleware instance
 *
 * @property {SearchEngine} searchEngine - Search engine instance for Content/User search
 *
 * @example
 * const sessionSocketware = new Session_Socketware_t({
 *   meta: { name: 'Session', ip: '127.0.0.1', port: 3002, rootDir: '/path/to/session' },
 *   storage: { Content: [], Users: [], Reports: [], Suggestions: [] },
 *   cache: { SessionBatchData: {} },
 *   drivers: { socket: io },
 *   middleware: commonSocketMiddleware
 * })
 */
export default
class Session_Socketware_t extends Socketware_t {
  /**
   * Creates an instance of Session_Socketware_t
   *
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig){
    super(appConfig)
    // Perform preflight checks before initialization
    this.preflightChecks()

    this.searchEngine = new SearchEngine({
      storage: this.appConfig.storage,
      fieldMap: {
        user: {
          id:          u => u?._id,
          username:    u => u?.identifier?.username?.at(-1)?.content,
          createdAt:   u => u?.identifier?.username?.at(-1)?.dateEpoch,
          accessLevel: u => u?.status?.access?.level
        },
        content: {
          // identity
          id:       c => normalizeSnowflakeId(c?._id),
          authorId: c => normalizeSnowflakeId(c?.meta?.poster?.uuid),

          // text
          title:       c => c?.content?.text?.title,
          description: c => c?.content?.text?.description,

          // prefs → attributes
          tags:         [], // ignore for now
          type:         c => c?.preferences?.at(-1)?.content.type,
          nsfw:         c => c?.preferences?.at(-1)?.content.safety.isNSFW,
          ppv:          c => c?.preferences?.at(-1)?.content.monetization.payPerView.enabled,
          visibility:   c => c?.preferences?.at(-1)?.content.visibility, // public|unlisted|invite
          language:     c => c?.preferences?.at(-1)?.content?.language,
          chatRestricted: c => {
            const chatAccess = c?.preferences?.at(-1)?.content?.chat.access
            const chatMode = c?.preferences?.at(-1)?.content?.chat.mode
            return (chatAccess !== 'open') || (chatMode !== 'normal')
          },
          isSuspended:  c => c?.status?.permissions?.at(-1)?.level === -1, // hard exclude if true

          // TODO: zeroed-out for now - deteremine if trend-like behavior is ideal for the platform. hurts discoverability? do people *really* want this?
          //       figure possible better metrics to deteremine ideal content to serve to our users - get community feedback after figuring/implementing
          views:        0, // total views
          likes:        0, // total likes
          viewsPerHour: 0, // trending velocity

          // timestamps (ms)
          createdAt:    c => c?.meta?.dateEpoch,
          updatedAt:    c => c?.meta?.dateEpoch, // TODO: re-consider if content immutability is reconsidered in the future
          expireAt:     c => c?.meta?.expirationEpoch
        }
      }
    })
  }

  /**
   * Initializes the Session Socketware
   *
   * Configures middleware, retrieves initial state from MDBIN node, and registers all socket event handlers.
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Configures socket middleware via super.configure_Middleware()
   * - Retrieves Content, Users, Reports, Suggestions from MDBIN node
   * - Registers event handlers via perform_EventRegistrations()
   */
  initialize()
  {
    // Perform Socketware_t tasks
    super.configure_Middleware()
    this.RetrieveStateFromMDBINNode()
    this.perform_EventRegistrations()

    super.initialize()
  }

  /**
   * Registers socket event handlers for Session node
   *
   * Registers the following event categories:
   * - Data sync: `sync#user`, `sync#content` (MDBIN -> Session synchronization)
   * - Search/Query: `fetch#content`, `fetch#suggestions`, `fetch#transactions`, `fetch#mfa`
   * - Gift redemption: `redeem#gift-code`
   * - Purchase handling: `purchase#content:stripe`, `purchase#content:pubsub`, `feedback#pay:stripe`
   * - Reports/Suggestions: `report`, `suggestion`
   * - Moderation: `set-perms#user`, `set-perms#content`, `sequester#user`, `sequester#content`, `sequester#message`
   * - Mod panel: `mod-panel#content`, `mod-panel#users`, `mod-panel#reports`, `mod-panel#suggestions`, `mod-panel#aics`
   * - Mod panel actions: `mod-panel-action#report`, `mod-panel-action#suggestion`, `mod-panel-action#aic`, `mod-panel-action#assign-access-level`, `mod-panel-action#assign-watch-seconds`, `mod-panel-action#assign-bits`
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers socket event listeners via this.registerEvent()
   * - Calls super.perform_EventRegistrations() for base handlers
   *
   * @note
   * - Moderation events require isUserModOrAdmin AND isVPNConnected flags (VPN-only access)
   */
  perform_EventRegistrations()
  {
    // SEARCH/QUERY HANDLING (client view)
    this.registerEvent(socket=>socket.on('fetch#content',      (data,callback)=>this.handle_FilteredContentDataFetch(socket, data, callback)))
    this.registerEvent(socket=>socket.on('fetch#suggestions',  (data,callback)=>this.handle_FetchSuggestions(socket, data, callback)))
    this.registerEvent(socket=>socket.on('fetch#transactions', (data,callback)=>this.handle_FilteredTransactionDataFetch(socket, callback)))
    this.registerEvent(socket=>socket.on('fetch#mfa',          (data,callback)=>this.handle_FilteredMFADataFetch(socket, callback)))
    this.registerEvent(socket=>socket.on('fetch#devices',      (data,callback)=>this.handle_FetchDevices(socket, callback)))
    this.registerEvent(socket=>socket.on('engage#content',     (data,callback)=>this.handle_ContentEngagement(socket, data, callback)))
    this.registerEvent(socket=>socket.on('follow#user',        (data,callback)=>this.handle_UserFollowing(socket, data, callback)))
    this.registerEvent(socket=>socket.on('disconnect#devices',  (data,callback)=>this.handle_DisconnectDevices(socket, data, callback)))

    // GIFT REDEMPTION HANDLING
    this.registerEvent(socket=>socket.on('redeem#gift-code', (data,callback)=>this.handle_GiftCodeRedemption(socket, data, callback)))

    // PURCHASE HANDLING
    // User driven
    this.registerEvent(socket=>socket.on('purchase#content:stripe',    (data,callback)=>this.handle_StripePurchaseContent(socket, data, callback)))
    this.registerEvent(socket=>socket.on('purchase#content:pubsub',    (data,callback)=>this.handle_PubSubPurchaseContent(socket, data, callback)))
    this.registerEvent(socket=>socket.on('cancel#purchase:stripe',     (data,callback)=>this.handle_StripeCancelPendingPurchase(socket, data, callback)))
    this.registerEvent(socket=>socket.on('manage#subscription:stripe', (data,callback)=>this.handle_StripeManageSubscription(socket, data, callback)))

    // JOIN COORDINATION
    this.registerEvent(socket=>socket.on('join#content', (data,callback)=>this.handle_JoinContent(socket, data, callback)))
    this.registerEvent(socket=>socket.on('leave#content', (_,callback)=>this.handle_LeaveContent(socket, callback)))

    // REPORT/SUGGESTION HANDLING
    this.registerEvent(socket=>socket.on('report',     (data,callback)=>this.handle_UserGeneratedReport(socket, data, callback)))
    this.registerEvent(socket=>socket.on('suggestion', (data,callback)=>this.handle_UserGeneratedSuggestion(socket, data, callback)))

    // PERMISSION HANDLING (Moderation) [protected - requires VPN]
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('set-perms#user',    (data,callback)=>this.MOD_handle_UpdatePermissions(EI_t.SPEC_USR, socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('set-perms#content', (data,callback)=>this.MOD_handle_UpdatePermissions(EI_t.SPEC_CNT, socket, data, callback)))

    // NCMEC HANDLING (Severe Moderation) [protected - requires VPN]
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('sequester#user',    (data,callback)=>this.MOD_handle_Sequester(EI_t.SPEC_USR, socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('sequester#content', (data,callback)=>this.MOD_handle_Sequester(EI_t.SPEC_CNT, socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('sequester#message', (data,callback)=>this.MOD_handle_Sequester(EI_t.SPEC_MSG, socket, data, callback)))

    // MOD-PANEL DATA (FETCHING) (Moderation) [protected - requires VPN]
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel#content',     (data,callback)=>this.MOD_handle_ModPanelDataPull(EI_t.SPEC_CNT, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel#users',       (data,callback)=>this.MOD_handle_ModPanelDataPull(EI_t.SPEC_USR, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel#reports',     (data,callback)=>this.MOD_handle_ModPanelDataPull(EI_t.SPEC_REP, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel#suggestions', (data,callback)=>this.MOD_handle_ModPanelDataPull(EI_t.SPEC_SUG, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel#aics',        (data,callback)=>this.MOD_handle_ModPanelDataPull(EI_t.SPEC_AIC, callback)))

    // MOD-PANEL DATA (PUSHING) (Moderation) [protected - requires VPN]
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel-action#report',     (data,callback)=>this.MOD_handle_ModPanelActionReport(socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel-action#suggestion', (data,callback)=>this.MOD_handle_ModPanelActionSuggestion(socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel-action#aic',        (data,callback)=>this.MOD_handle_ModPanelActionAIC(socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel-action#assign-access-level', (data,callback)=>this.MOD_handle_assignAccessLevel(socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel-action#assign-watch-seconds', (data,callback)=>this.MOD_handle_assignWatchSeconds(socket, data, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isUserModOrAdmin && socket?.locals?.flags?.isVPNConnected) && socket.on('mod-panel-action#assign-bits', (data,callback)=>this.MOD_handle_assignBits(socket, data, callback)))

    // TRUSTED SERVICE REGISTRATIONS (Internal Communication) [protected - requires trusted source + auth keys]
    // PayIn -> Session | Perform session actions based on PayIn transaction status
    this.registerEvent(socket=>(socket?.locals?.flags?.isTrustedSource) && socket.on('feedback#pay:stripe', (data)=>this.handle_StripeTransactionStatusUpdate(socket, data)))
    // Core -> Session | Core indicates to session to sync storage with data from MdbIn
    this.registerEvent(socket=>(socket?.locals?.flags?.isTrustedSource) && socket.on('sync#user',    (data,callback)=>this.handle_Sync(EI_t.SPEC_USR, { ...data, sessionContentId: socket?.locals?.references?.session?.contentId }, callback)))
    this.registerEvent(socket=>(socket?.locals?.flags?.isTrustedSource) && socket.on('sync#content', (data,callback)=>this.handle_Sync(EI_t.SPEC_CNT, data, callback)))

    // Generic registrations
    super.perform_EventRegistrations()
  }

  handle_FetchDevices(socket, callback)
  {
    const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const sessionBatchData = this.appConfig?.cache?.SessionBatchData?.[uuid]
    const devices = Object.values(sessionBatchData?.devices || {})
      .map(device => ({
        ...device,
        suid: normalizeSnowflakeId(device?.suid),
        dateEpoch: Number(device?.connectedAt || device?.dateEpoch || device?.lastSeenAt) || 0
      }))
      .filter(device => !!device.suid)
      .sort((a, b) => b.dateEpoch - a.dateEpoch)

    callback && callback({ success: true, data: devices })
  }

  releaseSessionDevices(uuid, suids)
  {
    const normalizedUuid = normalizeSnowflakeId(uuid)
    const dedupedSuids = [...new Set((Array.isArray(suids) ? suids : []).map(suid => normalizeSnowflakeId(suid)).filter(Boolean))]
    if (!normalizedUuid || dedupedSuids.length === 0) {
      return { success: false, message: 'Invalid device release request.' }
    }

    const mapRef = this?.appConfig?.cache?.SessionBatchData
    const userSessionData = mapRef?.[normalizedUuid]
    if (userSessionData) {
      userSessionData.devices = userSessionData.devices || {}
      dedupedSuids.forEach(suid => { delete userSessionData.devices[suid] })
    }

    const sockets = Array.from(this.appConfig?.drivers?.socket?.sockets?.sockets?.values?.() || [])
    let disconnectedCount = 0
    sockets.forEach(candidateSocket => {
      const socketUuid = normalizeSnowflakeId(candidateSocket?.locals?.authentication?.ajwtData?.ids?.uuid)
      const socketSuid = normalizeSnowflakeId(candidateSocket?.locals?.authentication?.ajwtData?.ids?.suid)
      if (socketUuid === normalizedUuid && dedupedSuids.includes(socketSuid)) {
        disconnectedCount += 1
        candidateSocket.emit('force-logout#session', {
          reason: 'device-disconnected',
          message: 'This device was disconnected from another session.'
        })
        setTimeout(() => candidateSocket.disconnect(true), 100)
      }
    })

    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    return {
      success: true,
      suids: dedupedSuids,
      disconnectedCount,
      deviceCount: Object.keys(userSessionData?.devices || {}).length,
      devices: Object.values(userSessionData?.devices || {})
    }
  }

  async markUserSessionsInactive(uuid, suids)
  {
    const normalizedUuid = normalizeSnowflakeId(uuid)
    const dedupedSuids = [...new Set((Array.isArray(suids) ? suids : []).map(suid => normalizeSnowflakeId(suid)).filter(Boolean))]
    if (!normalizedUuid || dedupedSuids.length === 0) return

    const { API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env
    const uri = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
    const headers = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
    const ops = dedupedSuids.map(suid => ({
      model: 'User',
      op: 'updateOne',
      filter: { _id: normalizedUuid },
      update: { $set: { 'secured.sessions.$[session].active': false } },
      options: { arrayFilters: [{ 'session.suid': suid }] }
    }))

    await axios.post(uri, { ops }, headers)
  }

  async handle_DisconnectDevices(socket, data, callback)
  {
    const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const currentSuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
    const requestedSuids = Array.isArray(data?.suids) ? data.suids : []
    const dedupedSuids = [...new Set(requestedSuids.map(suid => normalizeSnowflakeId(suid)).filter(Boolean))]

    if (!uuid || dedupedSuids.length === 0) {
      callback && callback({ success: false, message: 'Select at least one device to disconnect.' })
      return
    }

    const userDoc = socket?.locals?.references?.db?.userDocRef
    const knownSuids = new Set((userDoc?.secured?.sessions || []).map(session => normalizeSnowflakeId(session?.suid)).filter(Boolean))
    const hasUnknownSuid = knownSuids.size > 0 && dedupedSuids.some(suid => !knownSuids.has(suid))
    if (hasUnknownSuid) {
      callback && callback({ success: false, message: 'Invalid device selection.' })
      return
    }

    try {
      await this.markUserSessionsInactive(uuid, dedupedSuids)
      const releaseResult = this.releaseSessionDevices(uuid, dedupedSuids)
      try { await this.handle_Sync(EI_t.SPEC_USR, { _id: uuid }) } catch {}
      callback && callback({
        success: true,
        message: 'Devices disconnected.',
        data: {
          disconnectedCount: releaseResult.disconnectedCount,
          deviceCount: releaseResult.deviceCount,
          includesCurrentSession: dedupedSuids.includes(currentSuid)
        }
      })
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'Failed to disconnect selected devices.', { uuid, err: err?.message || String(err) })
      callback && callback({ success: false, message: 'Failed to disconnect selected devices.' })
    }
  }

  /**
   * Retrieves initial state from MDBIN node on startup
   *
   * Fetches all Content, Users, Reports, and Suggestions from MongoDB via MDBIN node
   * and populates local storage. This ensures Session node has up-to-date state on startup.
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Makes HTTP requests to: MDBIN node (query endpoint)
   * - Writes to: this.appConfig.storage.Content, Users, Reports, Suggestions
   *
   * @note
   * - Runs once on node initialization
   * - Uses 'multi' findType and 'unsecured' queryDepth
   * - Normalizes all document IDs from object to string format
   * - Logs success/failure for each context type
   */
  async RetrieveStateFromMDBINNode()
  {
    const {
      API_MS_SECURE_KEY,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_PROTO
    } = process.env
    const API_MDBIN_NODE_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
    const REQ_BODY = {
      "findType": "multi",
      "queryDepth": "unsecured",
      "filterBy": {}
    }

    const capitalizeFirstLetter = (str) => (typeof str !== 'string' || str.length === 0) ? str : str.charAt(0).toUpperCase() + str.slice(1)

    /** Maps mdbin `context` header to api/session/main.js `storage` keys. `content`+suffix must be `Content`, not `Contents`. */
    const storageKeyForContext = (ctx) => {
      switch (ctx) {
      case 'user': return 'Users'
      case 'content': return 'Content'
      case 'engagement': return 'Engagements'
      case 'following': return 'Followings'
      case 'report': return 'Reports'
      case 'suggestion': return 'Suggestions'
      default: return capitalizeFirstLetter(ctx) + 's'
      }
    }

    const performDataPull = async (context, { maxRetries = 600, retryDelay = 3000, emptyPayloadAllowed = true } = {}) => {
      const storageKey = storageKeyForContext(context)

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        // Make the request to MDBIN
        try {
          const REQ_HDR = {
            headers: {
              context,
              'ms-secure-key': API_MS_SECURE_KEY
            }
          }
          const res = await axios.post(API_MDBIN_NODE_URI, REQ_BODY, REQ_HDR)
          let payload = res?.data?.['PubSub Response']?.payload || []

          // Normalize the IDs from object -> string: convenience
          payload = payload?.map(content => ({ ...content, _id: normalizeSnowflakeId(content?._id) }))

          const isPayloadEmpty = payload.length === 0
          // If payload is empty and empty payload is not allowed, throw error and continue retry loop
          if (isPayloadEmpty && !emptyPayloadAllowed) {
            LogErr(this.appConfig.meta.name, __filename, `Failed to retrieve ${context} data from MDBIN for storage ${storageKey}. Reason: No valid payload received.`)
            if (attempt < maxRetries) {
              LogWarn(this.appConfig.meta.name, __filename, `Retrying in ${retryDelay/1000}s... (attempt ${attempt}/${maxRetries})`)
              await new Promise(resolve => setTimeout(resolve, retryDelay))
            }
            continue // retry
          }
          // If payload is empty and empty payload is allowed, log info and return
          else if (isPayloadEmpty && emptyPayloadAllowed) {
            LogInfo(this.appConfig.meta.name, __filename, `No ${context} data found in MDBIN for storage ${storageKey}. Continuing...`)
            return // Fine, empty payload is allowed - exit retry loop
          }
          // If payload is not empty, update storage and return
          else {
            // Assumed populated - permit updating of storage
            this.appConfig.storage[storageKey] = payload
            return // Success - exit retry loop
          }
        } catch (err) {
          const errMsg = err?.response?.data?.['PubSub Response']?.header?.message || err.message || 'Unknown error'

          if (attempt < maxRetries) {
            LogWarn(this.appConfig.meta.name, __filename, `Failed to retrieve ${context} data from MDBIN for storage ${storageKey} (attempt ${attempt}/${maxRetries}). Reason: ${errMsg}. Retrying in ${retryDelay/1000}s...`)
            await new Promise(resolve => setTimeout(resolve, retryDelay))
          } else {
            // Final attempt failed
            LogErr(this.appConfig.meta.name, __filename, `Failed to retrieve ${context} data from MDBIN for storage ${storageKey} after ${maxRetries} attempts. Reason: ${errMsg}. Session will start but may be missing initial state.`)
          }
        }
      }
    }

    await performDataPull('user', { emptyPayloadAllowed: false })
    await performDataPull('content')
    await performDataPull('engagement')
    await performDataPull('following')
    await performDataPull('report')
    await performDataPull('suggestion')
  }

  /**
   * Resets user permissions to default (level 0) via MDBIN node
   *
   * Updates a user's permissions to default level (0) with infinite expiration (-1).
   * Typically called after suspension expiration to restore normal user status.
   *
   * @param {string|number} uuid - User UUID to reset permissions for
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Makes HTTP requests to: MDBIN node (update endpoint)
   * - Writes to: MongoDB (User document permissions)
   * - Triggers: handle_Sync() to update local storage
   * - Emits socket events: 'set-perms#user-ack' to all clients
   *
   * @note
   * - Sets permission level to 0 (default user)
   * - Sets expirationEpoch to -1 (infinite)
   * - Reason key: 'permission_expiration'
   * - Enactor UUID/SUID set to 0 (system action)
   * - Logs error if UUID is invalid
   */
  async ResetUserPermissionsViaMDBIN(uuid)
  {
    if (!uuid)
    {
      LogErr(this.appConfig.meta.name, __filename, 'Invalid UUID provided for ResetUserPermissionsViaMDBIN call. This should NOT be happening and should be address immediately.')
      return
    }

    const {
      API_MS_SECURE_KEY,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_PROTO
    } = process.env
    const API_MDBIN_NODE_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`

    const REQ_HDR = {
      headers: {
        context: 'user',
        'ms-secure-key': API_MS_SECURE_KEY
      }
    }
    const REQ_BODY = {
      location: 'status.permissions',
      filter: { _id: normalizeSnowflakeId(uuid) },
      update: {
        level: 0,
        expirationEpoch: -1,
        moderation: {
          reasonKey: 'permission_expiration',
          enactor: {
            uuid: 0,
            suid: 0,
          }
        }
      }
    }

    try {
      {
        // Making update call for user
        const res = await axios.post(API_MDBIN_NODE_URI, REQ_BODY, REQ_HDR)
        const { data } = res
        const { header } = data['PubSub Response']

        // Making sure update was a success
        if (header.code === 200)
          LogInfo(this.appConfig.meta.name, __filename, 'Successfully updated User data from MDBIN. Updating local store.')

        // Trigger self-sync
        this.handle_Sync(EI_t.SPEC_USR, { _id: uuid }, ({ success }) => {
          // Check if doc is valid (assumed successful operation)
          if (success)
          {
            // Emit of set perms update to clients
            const io = this.appConfig.drivers.socket
            const DEFAULT_PERM_LVL = 0
            const setPermsAckUpdate= { _id: uuid, permissionsLevel: DEFAULT_PERM_LVL }
            io.emit('set-perms#user-ack', setPermsAckUpdate)
          }
        })
      }
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'Failed to retrieve data from MDBIN.', err)
    }
  }

  /* ~~~ */

  /**
   * Handles user-generated content reports
   *
   * Processes user reports on content (users, content, messages). Validates report limits,
   * creates report document in MongoDB, updates local storage, and notifies moderators.
   *
   * Socket Event: `report`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Report data
   * @param {string} data.context - Content type: 'user', 'content', 'message'
   * @param {string} data._id - Content ID being reported
   * @param {Array<string>} data.reasonKeys - Array of reason keys for the report
   * @param {string} [data.otherMessage] - Optional additional message
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Reports
   * - Makes HTTP requests to: MDBIN node (create endpoint), Crypto node (snowflake ID)
   * - Writes to: MongoDB (Report document), this.appConfig.storage.Reports
   * - Emits socket events: 'report-ack' to moderator/admin rooms
   *
   * @throws {callback} { success: false, err: string } - Validation failed or limit exceeded
   * @throws {callback} { success: true } - Success
   *
   * @note
   * - Prevents duplicate reports: same user, same content, same reason within 24 hours
   * - Maximum 3 reports per user per content within 24 hours
   * - Report status initialized as 'open' with reasonKey 'init'
   * - Notifies moderators (level 1) and admins (level 2) via socket rooms
   */
  async handle_UserGeneratedReport(socket, data, callback)
  {
    let {
      context,     // type of content
      _id,         // content id being reported
      reasonKeys,  // reason 'keys' for report
      otherMessage // extra 'string' info if desired
    } = data

    let reportDoc

    // Action Functions
    const sendReportToMdbin = async () => {
      // Requirements:
      const { API_MDBIN_ADDR, API_MDBIN_PORT } = process.env

      // Parse the config for proper request body construction
      const REQ_URI  = `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/create`
      const REQ_BODY = {
        report: {
          meta: {
            enactor: {
              uuid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid, 'string'),
              suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid, 'string')
            }
          },
          content: {
            context,
            id: normalizeSnowflakeId(_id, 'string'),
            reasonKeys,
            otherMessage
          }
        }
      }
      const REQ_HDRS = {
        headers: {
          context: 'report',
          'ms-secure-key': process.env.API_MS_SECURE_KEY
        }
      }

      try {
        const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)

        // Retrieving the Id of the report
        const reportId = res.data['PubSub Response']?.payload?.snowflakeID // saving ID for local storage

        // Updating local report doc for prep in push to storage
        reportDoc = {
          _id: reportId,

          meta: {
            dateEpoch: normalizeSnowflakeId(Date.now(), 'number') - normalizeSnowflakeId(process.env.API_META_EPOCH, 'number'),

            enactor: {
              uuid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid, 'string'),
              suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid, 'string')
            }
          },

          content: {
            context,
            id: normalizeSnowflakeId(_id, 'string'),
            reasonKeys,
            otherMessage
          },

          actions: [{
            status: 'open',
            reasonKey: 'init'
          }]
        }

        LogInfo(
          this?.appConfig?.meta?.name,
          __filename,
          'Document create was a success.')
      } catch (err) {
        LogErr(
          this?.appConfig?.meta?.name,
          __filename,
          'Document create failed when communicating with MDBIN.',
          err)
        throw 'Document Upload Failed'
      }
    }

    const sendUpdateToStorage = () => {
      // Note: Not using handle_Sync - leveraging a different possibly faster approach

      // Adding report to local storage
      this.appConfig.storage.Reports.push(reportDoc)
    }

    const sendUpdateToModeratorAndAdminClients = () => {
      // Get socket reference
      const io = this?.appConfig?.drivers?.socket

      // Emit to moderators of new report
      io
        .to('permission_level:1') // moderator emit
        .to('permission_level:2') // admin emit
        .emit(`report-ack`, { doc: reportDoc })
    }

    // Prevention Function Calls
    const isReportCountBeyondLimit = () => {
      // Prevent duplicate report
      //       Check same user, same content being reported, same reason.
      //       Prevent duplicate report for same reason for 24 hours. This ensures valuable reports per unique user.
      const reportArrayCopy = [...this.appConfig.storage.Reports]

      // Iterate over existing reports
      const foundItems = reportArrayCopy.filter(report => {
        // Locating reports by User
        const socketUuidRef    = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
        const docReportersUuid = normalizeSnowflakeId(report?.meta?.enactor?.uuid)
        const isReportersReportFound = socketUuidRef === docReportersUuid

        // Checking report already exists given content
        const docReportId = normalizeSnowflakeId(report?.content?.id)
        const isContentReportFound = normalizeSnowflakeId(_id) === docReportId

        // Checking if report found, if found, was within 24 hours
        const docReportedEpoch = normalizeSnowflakeId(report?.meta?.dateEpoch, 'number')
        const currEpoch = Date.now()
        const HOUR_24_AS_EPOCH = 24 * 60 * 60 * 1000 // 24 hr * 60 min * 60 seconds * 1000 ms
        const isReportWithin24Hours = (currEpoch - docReportedEpoch) < HOUR_24_AS_EPOCH

        // Recent user report found within 24 hours
        return isReportersReportFound && isContentReportFound && isReportWithin24Hours
      })

      const MAX_NUM_REPORTS_PER_USER_PER_CONTENT = 3
      const isLimitExceeded = foundItems?.length >= MAX_NUM_REPORTS_PER_USER_PER_CONTENT

      // Log
      if (isLimitExceeded)
      {
        LogWarn('Session', 'Session_Socketware_t.js', `UUID (${normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.uuid)}) attempting to report content (${normalizeSnowflakeId(_id)}}) more than 3 times within 24 hour window. Severe content or report abuse.`)
        throw 'Report Limit Exceeded'
      }
    }

    /* ~~~ */

    try {
      // Prevention calls
      isReportCountBeyondLimit()

      // Action Function Calls
      await sendReportToMdbin()
      sendUpdateToStorage()
      sendUpdateToModeratorAndAdminClients()

      // Response
      callback && callback({ success: true })
    } catch (err) {
      // Response
      callback && callback({ success: false, err })
    }
  }

  /**
   * Handles user-generated application suggestions
   *
   * Processes user suggestions for application improvements. Creates suggestion document
   * in MongoDB, updates local storage, and notifies moderators.
   *
   * Socket Event: `suggestion`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Suggestion data
   * @param {string} data.suggestion - Suggestion text content
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Suggestions
   * - Makes HTTP requests to: MDBIN node (create endpoint), Crypto node (snowflake ID)
   * - Writes to: MongoDB (Suggestion document), this.appConfig.storage.Suggestions
   * - Emits socket events: 'suggestion-ack' to moderator/admin rooms
   *
   * @throws {callback} { success: false, err: string } - Validation failed or limit exceeded
   * @throws {callback} { success: true } - Success
   *
   * @note
   * - Prevents duplicate suggestions: same user within 24 hours
   * - Maximum 3 suggestions per user within 24 hours
   * - Suggestion status initialized as 'open' with reasonKey 'init'
   * - Notifies moderators (level 1) and admins (level 2) via socket rooms
   */
  async handle_UserGeneratedSuggestion(socket, data, callback)
  {
    let { suggestion } = data

    let suggestionDoc

    // Action Functions
    const sendSuggestToMdbin = async () => {
      // Requirements:
      const { API_MDBIN_ADDR, API_MDBIN_PORT } = process.env

      // Parse the config for proper request body construction
      const REQ_URI  = `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/create`
      const REQ_BODY = {
        suggestion: {
          meta: {
            dateEpoch: normalizeSnowflakeId(Date.now(), 'number') - normalizeSnowflakeId(process.env.API_META_EPOCH, 'number'),

            enactor: {
              uuid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid),
              suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
            }
          },
          content: { suggestion }
        }
      }
      const REQ_HDRS = {
        headers: {
          context: 'suggestion',
          'ms-secure-key': process.env.API_MS_SECURE_KEY
        }
      }

      try {
        const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)

        // Retrieving the Id of the report
        const suggestId = res.data['PubSub Response']?.payload?.snowflakeID // saving ID for local storage

        // Updating local report doc for prep in push to storage
        suggestionDoc = {
          _id: suggestId,

          meta: {
            dateEpoch: normalizeSnowflakeId(Date.now(), 'number') - normalizeSnowflakeId(process.env.API_META_EPOCH, 'number'),

            enactor: {
              uuid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid, 'string'),
              suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid, 'string')
            }
          },

          content: { suggestion },

          actions: [{
            status: 'open',
            reasonKey: 'init'
          }]
        }

        LogInfo(
          this?.appConfig?.meta?.name,
          __filename,
          'Document create was a success.')
      } catch (err) {
        LogErr(
          this?.appConfig?.meta?.name,
          __filename,
          'Document create failed when communicating with MDBIN.',
          err)
        throw 'Document Upload Failed'
      }
    }

    const sendUpdateToStorage = () => {
      // Note: Not using handle_Sync - leveraging a different possibly faster approach

      // Adding report to local storage
      this.appConfig.storage.Suggestions.push(suggestionDoc)
    }

    const sendUpdateToModeratorAndAdminClients = () => {
      // Get socket reference
      const io = this?.appConfig?.drivers?.socket

      // Emit to moderators of new report
      io
        .to('permission_level:1') // moderator emit
        .to('permission_level:2') // admin emit
        .emit(`suggest-ack`, { doc: suggestionDoc })
    }

    // Prevention Function Calls
    const isSuggestCountBeyondLimit = () => {
      // Note: Limiting to 50 suggestions per 24 hours
      const suggestArrayCopy = [...this.appConfig.storage.Reports]

      // Iterate over existing reports
      const foundItems = suggestArrayCopy.filter(report => {
        // Locating reports by User
        const socketUuidRef    = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
        const docReportersUuid = normalizeSnowflakeId(report?.meta?.enactor?.uuid)
        const isReportersReportFound = socketUuidRef === docReportersUuid

        // Checking if report found, if found, was within 24 hours
        const docReportedEpoch = normalizeSnowflakeId(report?.meta?.dateEpoch, 'number')
        const currEpoch = Date.now()
        const HOUR_24_AS_EPOCH = 24 * 60 * 60 * 1000 // 24 hr * 60 min * 60 seconds * 1000 ms
        const isReportWithin24Hours = (currEpoch - docReportedEpoch) < HOUR_24_AS_EPOCH

        // Recent user report found within 24 hours
        return isReportersReportFound && isReportWithin24Hours
      })

      const MAX_NUM_REPORTS_PER_USER_PER_CONTENT = 25
      const isLimitExceeded = foundItems?.length >= MAX_NUM_REPORTS_PER_USER_PER_CONTENT

      // Log
      if (isLimitExceeded)
      {
        LogWarn('Session', 'Session_Socketware_t.js', `UUID (${normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.uuid)}) attempting to suggest more than ${MAX_NUM_REPORTS_PER_USER_PER_CONTENT} times within 24 hour window. Severe content or report abuse.`)
        throw 'Suggest Limit Exceeded'
      }
    }

    /* ~~~ */

    try {
      // Prevention calls
      isSuggestCountBeyondLimit()

      // Action Function Calls
      await sendSuggestToMdbin()
      sendUpdateToStorage()
      sendUpdateToModeratorAndAdminClients()

      // Response
      callback && callback({ success: true })
    } catch (err) {
      // Response
      callback && callback({ success: false, err })
    }
  }

  /**
   * Handles moderator panel actions on reports
   *
   * Processes moderator actions on user-generated reports. Supports three violation levels:
   * 0 (no violation - dismiss), 1 (TOS violation - suspend), 2 (NCMEC violation - sequester).
   * Updates report status, applies content/user suspensions, and handles NCMEC reporting.
   *
   * Socket Event: `mod-panel-action#report` (protected - requires moderator/admin)
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Mod panel action data
   * @param {number} data.tosViolationLevel - Violation level: 0 (none), 1 (TOS), 2 (NCMEC)
   * @param {string} data.reportId - Report ID to action
   * @param {string} data.contentId - Content ID being reported
   * @param {string} data.reportedContentContext - Content type: 'user', 'content', 'message'
   * @param {Array<string>} data.reasonKeys - Array of reason keys for the violation
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Reports
   * - Makes HTTP requests to: MDBIN node (update endpoint)
   * - Writes to: MongoDB (Report document actions), this.appConfig.storage.Reports
   * - Calls: MOD_handle_UpdatePermissions (for TOS violations)
   * - Calls: MOD_handle_Sequester (for NCMEC violations)
   *
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Only usable by moderators/admins (isUserModOrAdmin flag required)
   * - Validates reason keys against supported list
   * - Cannot action already-closed reports
   * - NCMEC violations require 'child_protection' reason key
   * - Level 0: Dismisses report (no action)
   * - Level 1: Suspends content/user (calls UpdatePermissions)
   * - Level 2: Sequesters content and reports to NCMEC (calls Sequester)
   */
  async MOD_handle_ModPanelActionReport(socket, data, callback)
  {
    const {
      tosViolationLevel=0, // 0 (no violation), 1 (standard violation w/ reason keys), 2 (severe NCMEC violation)
      reportId=undefined,
      contentId=undefined,
      reportedContentContext=undefined, // supported: content, user, message
      reasonKeys=[]
    } = data

    let reportUpdate

    const isValidReasonKeysProvided = () => {
      const supportedKeys = [
        'hateful_content',
        'harassment_abuse',
        'threatening_language',
        'child_protection',
        'privacy_violations',
        'illegal_activities',
        'spam_fraud',
        'self_harm_suicide',
        'disturbing_media',
        'impersonation',
        'extremist_hate_groups'
      ]
      const isValidReasonKeys = reasonKeys?.every(reasonKey => supportedKeys.includes(reasonKey))
      return isValidReasonKeys
    }
    const isAlreadyClosed = () => {
      const reportRef = this.appConfig.storage.Reports.find(report => normalizeSnowflakeId(report._id) === normalizeSnowflakeId(reportId))
      const latestAction = reportRef.actions.at(-1)
      return latestAction?.status === 'closed'
    }
    const isValidContext = () => {
      const supportedContext = ['user', 'content']
      return supportedContext.includes(reportedContentContext)
    }
    const isValidNCMECViolationAction = () => {
      return reasonKeys.includes('child_protection') && tosViolationLevel === 2
    }

    if (!isValidReasonKeysProvided())
    { return callback && callback({ success: false, message: `Invalid reason-keys provided: ${reasonKeys.join(', ')}` }) }
    if (isAlreadyClosed())
    { return callback && callback({ success: false, message: 'Report is already closed. No further actions required.' }) }
    if (!isValidContext())
    { return callback && callback({ success: false, message: `Invalid content context provided: ${reportedContentContext}` }) }
    if (!isValidNCMECViolationAction())
    { return callback && callback({ success: false, message: `Cannot perform NCMEC policy violation actions on reports that do not contain reason key 'child_protection'.` }) }

    // Action-specific function defs
    const handleNonTOSViolation = async () => {
      // 1.) Report update - used by MDBIN and Local Storage Update
      reportUpdate = {
        status: 'closed',
        reasonKey: 'non_tos_violation',
        otherMessage: 'Report dismissed.',

        enactor: {
          uuid: normalizeSnowflakeId(socket.locals?.authentication?.ajwtData?.ids?.uuid),
          suid: normalizeSnowflakeId(socket.locals?.authentication?.ajwtData?.ids?.suid)
        }
      }
    }

    const handleTOSViolation = async () => {
      // 1.) Call Session suspension logic
      const SES_REQ_BODY = {
        _id: contentId,
        permLevelToSet: -1,
        reasonKeys,
        otherMessage: 'mod-panel'
      }
      this.MOD_handle_UpdatePermissions(reportedContentContext, socket, SES_REQ_BODY, callback)

      // 2.) Report update - used by MDBIN and Local Storage Update
      reportUpdate = {
        status: 'closed',
        reasonKey: 'actioned-tos_violation',
        otherMessage: `Content actioned with reporters reported reasonKeys: ${reasonKeys.join(', ')}`,

        enactor: {
          uuid: normalizeSnowflakeId(socket.locals?.authentication?.ajwtData?.ids?.uuid),
          suid: normalizeSnowflakeId(socket.locals?.authentication?.ajwtData?.ids?.suid)
        }
      }
    }

    const handleNCMECViolation = async () => {
      // 1.) Call Session NCMEC (violation) logic
      const SEQ_REQ_BODY = { _id: contentId }
      this.MOD_handle_Sequester(reportedContentContext, socket, SEQ_REQ_BODY, callback) // Note: This call is content agnostic. Meaning: no matter which is reported (user/content) it will suspend BOTH and perform CDN management of specified content.

      // 2.) Report update - used by MDBIN and Local Storage Update
      reportUpdate = {
        status: 'closed',
        reasonKey: 'actioned-severe_tos_violation',
        otherMessage: `Content actioned with reporters reported reasonKeys: ${reasonKeys.join(', ')}`,

        enactor: {
          uuid: normalizeSnowflakeId(socket.locals?.authentication?.ajwtData?.ids?.uuid),
          suid: normalizeSnowflakeId(socket.locals?.authentication?.ajwtData?.ids?.suid)
        }
      }
    }

    // Generic report update funcs
    const handleReportDocumentUpdate = async () => {
      const MDBIN_REQ_BODY = {
        location: 'actions',
        filter: { _id: reportId },
        update: reportUpdate
      }
      const MDBIN_REQ_HDR = {
        headers: {
          context: 'report',
          'ms-secure-key': process.env.API_MS_SECURE_KEY
        }
      }
      const MDBIN_URI = `${process.env.API_PROTO}://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}/api/v1/mdbin/update`
      await axios.post(MDBIN_URI, MDBIN_REQ_BODY, MDBIN_REQ_HDR)
    }
    const handleLocalStorageUpdate = () => {
      const reportRef = this.appConfig.storage.Reports.find(report => normalizeSnowflakeId(report._id) === reportId)
      reportRef?.actions?.push(reportUpdate)
    }

    // 1.) Perform violation-level-specific actions
    switch(tosViolationLevel) {
    case 0: handleNonTOSViolation(); break
    case 1: handleTOSViolation(); break
    case 2: handleNCMECViolation(); break
    default: return callback && callback({ success: false, message: 'Unsupported violatin level provided.' })
    }

    // 2.) Perform Report Update within DB/local-storage
    await handleReportDocumentUpdate()
    handleLocalStorageUpdate()

    // 3.) Report back to client of status
    const actionName = (violationLevel) => {
      switch(violationLevel)
      {
      case 0: return 'non-tos violation'
      case 1: return 'tos violation'
      case 2: return 'tos + ncmec-policy violation'
      }
    }
    callback && callback({ success: true, message: `Report successfully actioned: ${actionName(tosViolationLevel)}` })
  }

  /**
   * Handles moderator panel actions on suggestions
   *
   * Processes moderator actions on user-generated suggestions. Supports closing suggestions
   * with optional status updates.
   *
   * Socket Event: `mod-panel-action#suggestion` (protected - requires moderator/admin)
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Mod panel action data
   * @param {string} data.suggestionId - Suggestion ID to action
   * @param {string} [data.status] - Optional status update
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Suggestions
   * - Makes HTTP requests to: MDBIN node (update endpoint)
   * - Writes to: MongoDB (Suggestion document actions), this.appConfig.storage.Suggestions
   *
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Only usable by moderators/admins (isUserModOrAdmin flag required)
   * - Updates suggestion actions array with closure status
   */
  async MOD_handle_ModPanelActionSuggestion(socket, data, callback)
  {
    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const {
      suggestionId=undefined,
      // action=undefined // TODO: in the future support more options
    } = data

    const suggestionUpdate = {
      status: 'closed',
      reasonKey: 'suggestion_observed',
      otherMessage: undefined,

      enactor: {
        uuid: socket.locals?.authentication?.ajwtData?.ids?.uuid,
        suid: socket.locals?.authentication?.ajwtData?.ids?.suid
      }
    }

    // 1.) Update report of acknowledgement/action (MDBIN)
    const MDBIN_REQ_BODY = {
      location: 'actions',
      filter: { _id: suggestionId },
      update: suggestionUpdate
    }
    const MDBIN_REQ_HDR = {
      headers: {
        context: 'suggestion',
        'ms-secure-key': API_MS_SECURE_KEY
      }
    }
    const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
    await axios.post(MDBIN_URI, MDBIN_REQ_BODY, MDBIN_REQ_HDR)

    // 2.) Update Session storage of suggestion
    const suggestionRef = this.appConfig.storage.Suggestions.find(suggestion => normalizeSnowflakeId(suggestion._id) === suggestionId)
    suggestionRef?.actions?.push(suggestionUpdate)

    // 3.) Report back to client
    callback && callback({ success: true, message: 'Suggestion marked as observed/acknowledged!' })
  }

  /**
   * Handles moderator panel actions on App Invite Code Sets (AICS)
   *
   * Processes moderator actions for App Invite Code management. Currently supports
   * generating new invite code sets with specified quantity.
   *
   * Socket Event: `mod-panel-action#aic` (protected - requires moderator/admin)
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Mod panel action data
   * @param {string} data.action - Action type: 'generate'
   * @param {number} [data.qty] - Quantity of invite codes to generate (default: 1)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication
   * - Makes HTTP requests to: Crypto node (access-keys generation, AES encryption, SHA-256 hashing), MDBIN node (create endpoint)
   * - Writes to: MongoDB (AppInviteCodeSet document)
   * - Emits socket events: 'create#aic' to Core node
   *
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Only usable by moderators/admins (isUserModOrAdmin flag required)
   * - Generates random access keys, encrypts them (AES), and hashes them (SHA-256)
   * - Creates AppInviteCodeSet document in MongoDB
   * - Notifies Core node of new AIC document creation
   * - Future: May support additional management actions (revoke, list, etc.)
   */
  async MOD_handle_ModPanelActionAIC(socket, data, callback)
  {
    const {
      // primary action
      action=undefined, // generate
    } = data

    const handleGenerateAIC = async () => {
      const {
        API_MS_SECURE_KEY,

        API_PROTO,

        API_CRYPTO_ADDR,
        API_CRYPTO_PORT,

        API_MDBIN_ADDR,
        API_MDBIN_PORT
      } = process.env

      let res

      // 1.) Communicate with Crypto to generate invite codes
      const CRYPTO_URI_1 = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
      const CRYPTO_REQ_BODY_1 = { amount: 3 }
      const CRYPTO_HDR_1 = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'access-keys' } }
      res = await axios.post(CRYPTO_URI_1, CRYPTO_REQ_BODY_1, CRYPTO_HDR_1)
      const codes = res.data['PubSub Response']?.payload
      res = undefined // clear

      // 1.1.) Encrypt invite codes (for decrypt by user cli)
      const CRYPTO_URI_2 = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
      const CRYPTO_REQ_BODY_2 = { array: codes }
      const CRYPTO_HDR_2 = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes' } }
      res = await axios.post(CRYPTO_URI_2, CRYPTO_REQ_BODY_2, CRYPTO_HDR_2)
      const codesEncrypted = res.data['PubSub Response']?.payload
      res = undefined // clear

      // 1.2.) Hash the invite codes (for db query)
      const CRYPTO_HDR_3 = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256' } }
      res = await axios.post(CRYPTO_URI_2, CRYPTO_REQ_BODY_2, CRYPTO_HDR_3)
      const codesHashed = res.data['PubSub Response']?.payload
      res = undefined  // clear

      // 2.) communicate to MdbIn of document update
      const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/create`
      const MDBIN_REQ_BODY = {
        aic: {
          createdBy: {
            uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
            suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
          },
          inviteCodesEncrypted: codesEncrypted,
          inviteCodesHashed:    codesHashed
        }
      }
      const MDBIN_REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'appinvitecodeset' } }
      res = await axios.post(MDBIN_URI, MDBIN_REQ_BODY, MDBIN_REQ_HDR)
      const docId = res.data['PubSub Response']?.payload?.snowflakeID
      res = undefined

      // 3.) update Core of new doc (push to array) (mirrors actual document)
      const aicDocToSendToCore = {
        _id: docId,
        createdBy: {
          uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
          suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
        },
        inviteCodes: codesEncrypted.map((code, i) => ({
          codeEncrypted: code,
          codeHashed: codesHashed.at(i),
          usedBy: null,
          dateUsedEpoch: null,
          dateCreatedEpoch: null // TODO: may not be needed from Core's perspective? invite codes not timed. (yet)
        }))
      }
      const coreNodeSocket = await this.appConfig.drivers.socket.in('pubsub:core').fetchSockets()
      coreNodeSocket.at(0).emit('create#aic', aicDocToSendToCore)

      // 4.) response back to user of status
      callback && callback({ success: true, message: 'Invite code(s) generated successfully!' })
    }

    // Determine action and run corresponding function
    switch (action) {
    case 'generate': return handleGenerateAIC()
    // TODO: consider additional management actions
    default: callback && callback({ success: false, message: 'Unsupported action provided' })
    }
  }

  /**
   * Pulls moderator panel data for a specific context
   *
   * Retrieves and formats data for the moderator panel UI. Supports Content, Users,
   * Reports, Suggestions, and App Invite Code Sets. Formats data for readability
   * (dates, usernames, report counts, etc.) and decrypts sensitive information.
   *
   * Socket Event: `mod-panel#content`, `mod-panel#users`, `mod-panel#reports`, `mod-panel#suggestions`, `mod-panel#aics` (protected - requires moderator/admin)
   *
   * @param {string} ctx - Content context (EI_t.SPEC_CNT, EI_t.SPEC_USR, EI_t.SPEC_REP, EI_t.SPEC_SUG, EI_t.SPEC_AIC)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage (Content, Users, Reports, Suggestions, AppInviteCodeSets)
   * - Makes HTTP requests to: Crypto node (AES decryption for invite codes)
   *
   * @throws {callback} { success: false, message: string } - Error occurred
   * @throws {callback} { success: true, message: string, data: Array } - Success
   *
   * @note
   * - Only usable by moderators/admins (isUserModOrAdmin flag required)
   * - Formats dates, calculates remaining time, aggregates report counts
   * - Decrypts App Invite Codes for display
   * - Returns human-readable data optimized for moderator panel UI
   */
  async MOD_handle_ModPanelDataPull(ctx, callback)
  {
    const contentDataReadabilityConvert = (data) => {
      return data?.map(contentDoc => {
        const apiMetaEpochAsNumber = normalizeSnowflakeId(process.env.API_META_EPOCH, 'number')
        const creationDateAsNumber = normalizeSnowflakeId(contentDoc?.meta?.dateEpoch, 'number') + apiMetaEpochAsNumber
        const expirationDateAsNumber = normalizeSnowflakeId(contentDoc?.meta?.expirationEpoch, 'number') + apiMetaEpochAsNumber
        const dateNow = Date.now()
        const calculatedRemainingTimeAsString = (() => {
          const expirationVsTimeNowDelta = expirationDateAsNumber - dateNow
          const sec = Math.floor(expirationVsTimeNowDelta / 1000) % 60
          const min = Math.floor(expirationVsTimeNowDelta / (1000 * 60)) % 60
          const hr = Math.floor(expirationVsTimeNowDelta / (1000 * 60 * 60)) % 24
          const days = Math.floor(expirationVsTimeNowDelta / (1000 * 60 * 60 * 24))
          return `${days}d ${hr}h ${min}m ${sec}s`
        })()
        const numberOfReports = this.appConfig.storage['Reports'].filter(report => normalizeSnowflakeId(report?.content?.id) === normalizeSnowflakeId(contentDoc?._id))?.length
        const opLatestUsername = this.appConfig.storage['Users'].find(userDoc => normalizeSnowflakeId(userDoc._id) === normalizeSnowflakeId(contentDoc?.meta?.poster?.uuid))?.identifier?.username?.at(-1)?.content
        const dateCreatedAsString = new Date(creationDateAsNumber).toLocaleString()

        return {
          cuid: normalizeSnowflakeId(contentDoc?._id),
          title: contentDoc?.content?.text?.title,
          description: contentDoc?.content?.text?.description,
          date_created: dateCreatedAsString,
          remaining_time: calculatedRemainingTimeAsString,
          num_of_reports: numberOfReports,

          is_suspended: contentDoc?.status?.permissions?.at(-1)?.level === -1,
          access_threshold: contentDoc?.preferences?.at(0)?.content?.accessLevel,

          is_nsfw: contentDoc?.preferences?.at(-1).content?.isNSFW,
          user_threshold: contentDoc?.preferences?.at(-1).content?.capacity?.max,
          op_uuid: normalizeSnowflakeId(contentDoc?.meta?.poster?.uuid),
          op_suid: normalizeSnowflakeId(contentDoc?.meta?.poster?.suid),
          op_username: opLatestUsername,
          colors: [Object.values(contentDoc?.content?.media?.colors)?.at(0)],
          images: Object.values(contentDoc?.content?.media?.icon),

          moderated_date: contentDoc?.status?.permissions?.at(-1)?.moderation?.dateEpoch && new Date(normalizeSnowflakeId(contentDoc?.status?.permissions?.at(-1)?.moderation?.dateEpoch, 'number') + apiMetaEpochAsNumber).toLocaleString(),
          moderated_moderator_uuid: normalizeSnowflakeId(contentDoc?.status?.permissions?.at(-1)?.moderation?.enactor?.uuid),
          moderated_moderator_suid: normalizeSnowflakeId(contentDoc?.status?.permissions?.at(-1)?.moderation?.enactor?.suid),
          moderated_reason_message: contentDoc?.status?.permissions?.at(-1)?.moderation?.otherMessage,
          moderated_reason_keys: contentDoc?.status?.permissions?.at(-1)?.moderation?.reasonKeys
        }
      })
    }

    const userDataReadabilityConvert = (data) => {
      return data?.map(userDoc => {
        const apiMetaEpochAsNumber = normalizeSnowflakeId(process.env.API_META_EPOCH, 'number')
        const usernameChangeDateAsNumber = normalizeSnowflakeId(userDoc?.identifier?.username?.at(-1)?.dateEpoch, 'number') + apiMetaEpochAsNumber // TODO: something is off about this...
        const usernameChangeDateAsString = new Date(usernameChangeDateAsNumber).toLocaleString()
        const userSentReports = this.appConfig.storage.Reports.filter(report => normalizeSnowflakeId(report?.meta?.enactor?.uuid) === normalizeSnowflakeId(userDoc._id))
        const userReceivedReports = this.appConfig.storage.Reports.filter(report => (normalizeSnowflakeId(report?.content?.id) === normalizeSnowflakeId(userDoc._id)) && report?.content?.context === 'user')
        const locatedUserSocket = this.appConfig.drivers.socket.sockets.sockets.values().find(socket => normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id) === normalizeSnowflakeId(userDoc?._id))
        const accountCreationDateAsString = new Date(normalizeSnowflakeId(userDoc?.status?.permissions?.at(0)?.moderation?.dateEpoch, 'number') + apiMetaEpochAsNumber).toLocaleString() // TODO: ditto - admin/mods are somehow same-day?

        return {
          uuid: normalizeSnowflakeId(userDoc?._id),
          suid: normalizeSnowflakeId(locatedUserSocket?.locals?.authentication?.ajwtData?.ids?.suid),

          username: userDoc?.identifier?.username?.at(-1)?.content,
          username_last_changed_date: usernameChangeDateAsString,

          number_of_avatar_changes: userDoc?.media?.avatar?.length,
          number_of_banner_changes: userDoc?.media?.banner?.length,
          number_of_color_changes: userDoc?.media?.colors?.length,

          number_of_sent_reports: userSentReports?.length,
          number_of_received_reports: userReceivedReports?.length,

          colors: Object.values(userDoc?.media?.colors?.at(-1)),
          account_created_date: accountCreationDateAsString,

          user_agent: locatedUserSocket?.handshake?.headers['user-agent'],
          ip_address: locatedUserSocket?.handshake?.headers['x-real-ip'] || locatedUserSocket?.handshake?.headers['x-forwarded-for'], // make sure proper nginx and express 'hops' are defined

          is_suspended: userDoc?.status?.permissions?.at(-1)?.level === -1,
          is_email_verified: userDoc?.status?.verifications?.email?.content,
          is_logged_in: locatedUserSocket?.connected
        }
      })
    }

    const reportDataReadabilityConvert = (data) => {
      return data?.map(report => {
        const apiMetaEpochAsNumber = normalizeSnowflakeId(process.env.API_META_EPOCH, 'number')
        const dateTimeReported = new Date(normalizeSnowflakeId(report?.meta?.dateEpoch, 'number') + apiMetaEpochAsNumber).toLocaleString()
        const reporterUserDoc = this.appConfig.storage.Users.find(userDoc => normalizeSnowflakeId(userDoc._id) === normalizeSnowflakeId(report?.meta?.enactor?.uuid))

        return {
          id: normalizeSnowflakeId(report?._id),

          date_time_reported: dateTimeReported,

          mod_action_status: report?.actions?.at(-1)?.status,
          mod_action_reason_key: report?.actions?.at(-1)?.reasonKey,
          mod_action_enactor_uuid: normalizeSnowflakeId(report?.actions?.at(-1)?.enactor?.uuid),
          mod_action_enactor_suid: normalizeSnowflakeId(report?.actions?.at(-1)?.enactor?.suid),

          reporter_uuid: normalizeSnowflakeId(report?.meta?.enactor?.uuid),
          reporter_suid: normalizeSnowflakeId(report?.meta?.enactor?.suid),
          reporter_username: reporterUserDoc?.identifier?.username?.at(-1)?.content,

          context: report?.content?.context,
          content_id: normalizeSnowflakeId(report?.content?.id),
          reason_keys: report?.content?.reasonKeys,
          other_message: report?.content?.otherMessage
        }
      })
    }

    const suggestionDataReadabilityConvert = (data) => {
      return data?.map(suggestion => {
        const apiMetaEpochAsNumber = normalizeSnowflakeId(process.env.API_META_EPOCH, 'number')
        const dateTimeSuggested = new Date(normalizeSnowflakeId(suggestion?.meta?.dateEpoch, 'number') + apiMetaEpochAsNumber).toLocaleString()
        const suggestorUserDoc = this.appConfig.storage.Users.find(userDoc => normalizeSnowflakeId(userDoc._id) === normalizeSnowflakeId(suggestion?.meta?.enactor?.uuid))

        return {
          id: normalizeSnowflakeId(suggestion?._id),

          date_time_reported: dateTimeSuggested,

          mod_action_status: suggestion?.actions?.at(-1)?.status,
          mod_action_reason_key: suggestion?.actions?.at(-1)?.reasonKey,
          mod_action_enactor_uuid: normalizeSnowflakeId(suggestion?.actions?.at(-1)?.enactor?.uuid),
          mod_action_enactor_suid: normalizeSnowflakeId(suggestion?.actions?.at(-1)?.enactor?.suid),

          /* Reporter Info */
          reporter_uuid: normalizeSnowflakeId(suggestion?.meta?.enactor?.uuid),
          reporter_suid: normalizeSnowflakeId(suggestion?.meta?.enactor?.suid),
          reporter_username: suggestorUserDoc?.identifier?.username?.at(-1)?.content,

          /* Content Info */
          suggestion: suggestion?.content?.suggestion
        }
      })
    }

    const appInviteCodesDataPull = async () => {
      // Helpful var
      const apiMetaEpochAsNumber = normalizeSnowflakeId(process.env.API_META_EPOCH, 'number')

      const fetchAllAICS = async () => {
        try {
          const MDBIN_URI = `${process.env.API_PROTO}://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}/api/v1/mdbin/query`
          const REQ_BODY = {
            findType: 'multi',
            queryDepth: 'unsecured',
            filterBy: {}
          }
          const REQ_HDR = {
            headers: {
              'ms-secure-key': process.env.API_MS_SECURE_KEY,
              context: 'appinvitecodeset'
            }
          }

          const res = await axios.post(MDBIN_URI, REQ_BODY, REQ_HDR)
          return res?.data['PubSub Response']?.payload
        } catch (err) {
          const message = err?.response?.data?.['PubSub Response']?.header?.message || err?.code
          LogErr('Session', 'Session_Socketware_t.js', 'Failed to fetch AICs for Admin Panel:', message)
          callback && callback({ success: false, message: 'Failed to fetch AICs for Admin Panel' })
          return []
        }
      }

      const decryptAESArray = async (arr) => {
        try {
          const CRYPTO_URI = `${process.env.API_PROTO}://${process.env.API_CRYPTO_ADDR}:${process.env.API_CRYPTO_PORT}/api/v1/crypto/decrypt`
          const REQ_BODY = { array: arr }
          const REQ_HDR = {
            headers: {
              'ms-secure-key': process.env.API_MS_SECURE_KEY,
              context: 'aes'
            }
          }

          const res = await axios.post(CRYPTO_URI, REQ_BODY, REQ_HDR)
          const { payload } = res?.data['PubSub Response']

          return payload
        } catch (err) {
          LogErr('Session', 'Session_Socketware_t.js', 'Failed to decrypt AICs for Admin Panel', err)
          callback && callback({ success: false, message: 'Failed to decrypt AICs for Admin Panel' })
          return
        }
      }

      // 1.) Fetch all application invite code documents
      const aicDocs = await fetchAllAICS()

      // Safety check - breakout if none avail.
      if (aicDocs?.length === 0) return []

      // Collect encrypteds + refs to original doc/code
      const encrypteds = []
      const refs = []

      // Iterate over docs/invite-codes and push encrypted contents + object refs
      for (const doc of aicDocs) {
        for (const code of doc.inviteCodes) {
          encrypteds.push(code.codeEncrypted)
          refs.push({ doc, code })
        }
      }

      // 2) bulk decrypt
      const decrypted = await decryptAESArray(encrypteds) // must keep order

      // 3) build UI array
      const uiCodes = refs.map((ref, i) => {
        const dateCreatedAsString = new Date(normalizeSnowflakeId(ref?.doc?.dateCreatedEpoch, 'number') + apiMetaEpochAsNumber).toLocaleString()
        const dateUsedAsString = ref.code?.dateUsedEpoch && new Date(normalizeSnowflakeId(ref.code?.dateUsedEpoch, 'number') + apiMetaEpochAsNumber).toLocaleString()
        return {
          id: normalizeSnowflakeId(ref.doc?._id),
          creator_uuid: normalizeSnowflakeId(ref.doc?.createdBy?.uuid),
          creator_suid: normalizeSnowflakeId(ref.doc?.createdBy?.suid),
          dateCreated: dateCreatedAsString,
          inviteCode: decrypted[i],
          inviteCodeUsedBy_uuid: (ref.code?.usedBy && normalizeSnowflakeId(ref.code?.usedBy)) || 'n/a',
          dateAICUsed: dateUsedAsString || 'n/a'
        }
      })

      // Giving the codes back
      return uiCodes
    }

    const dataStorageKey = ctx.charAt(0).toUpperCase() + ctx.slice(1) + 's'
    let dataToReturn = this.appConfig.storage[dataStorageKey]

    switch (ctx) {
    case EI_t.SPEC_CNT: dataToReturn = contentDataReadabilityConvert(dataToReturn); break
    case EI_t.SPEC_USR: dataToReturn = userDataReadabilityConvert(dataToReturn); break
    case EI_t.SPEC_REP: dataToReturn = reportDataReadabilityConvert(dataToReturn); break
    case EI_t.SPEC_SUG: dataToReturn = suggestionDataReadabilityConvert(dataToReturn); break
    case EI_t.SPEC_AIC: dataToReturn = await appInviteCodesDataPull(); break
    }

    callback && callback({ success: true, message: 'Successfully pulled data.', data: dataToReturn })
  }

  /**
   * Handles content sequestering for severe violations (NCMEC reporting)
   *
   * Performs comprehensive content sequestering for severe TOS violations, typically
   * involving child protection concerns. Suspends user and content, archives/encrypts
   * CDN files, fetches detailed session information, and submits NCMEC CyberTipline report.
   *
   * Socket Event: `sequester#user`, `sequester#content`, `sequester#message` (protected - requires moderator/admin)
   *
   * @param {string} ctx - Content context (EI_t.SPEC_USR, EI_t.SPEC_CNT, EI_t.SPEC_MSG)
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Sequester request data
   * @param {string} data._id - Content ID to sequester
   * @param {Array<string>} [data.cdnPaths] - Optional CDN paths to sequester
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage (Users, Content, Reports), socket.locals
   * - Makes HTTP requests to: CDNIN node (sequester endpoint), MDBIN node (query endpoint), NCMEC CyberTipline API
   * - Writes to: MongoDB (User/Content permissions), CDN archives (encrypted files)
   * - Suspends: User and all related content (content, messages)
   * - Archives: CDN files (encrypts and moves to archive)
   *
   * @throws {callback} { success: false, message: string } - Validation failed or sequester failed
   * @throws {callback} { success: true, message: string, data: Object } - Success (includes NCMEC report details)
   *
   * @note
   * - Only usable by moderators/admins (isUserModOrAdmin flag required)
   * - Validates content ID and context type
   * - Fetches all related documents (user, content, messages)
   * - Suspends user with level -1 (permanent) and all related content
   * - Archives CDN files with encryption
   * - Fetches detailed session information (network info, usernames, SUIDs)
   * - Submits NCMEC CyberTipline report with all relevant information
   * - Content-agnostic: suspends both user and content regardless of reported context
   */
  async MOD_handle_Sequester(ctx, socket, data, callback)
  {
    // Retrieve request
    let {
      _id=undefined,
      cdnPaths=[]
    } = data

    // Prevent invalid requests
    const isValidRequest = () => {
      const isValidID = () => {
        try {
          if (!/^\d+$/.test(_id)) return false // strictly digits
          const val = BigInt(_id)
          const max = (2n ** 64n) - 1n
          return val >= 0n && val <= max
        } catch {
          return false
        }
      }
      const isValidContext = () => ctx === 'user' || ctx === 'content' || ctx === 'message'
      const errs = []
      if (!isValidID())       errs.push('Invalid ID provided')
      if (!isValidContext())  errs.push('Invalid context provided')

      if (errs.length !== 0)
      {
        callback && callback({ success: false, message: `Request contains errors: ${errs.join(', ')}` })
        return false
      }

      return true
    }

    // Resolve the content-scoped CDN paths to sequester.
    const enforceCdnPathScoping = (cdnPaths, ctx, userDocRef, contentDocRefs, messageDocRef) => {
      // First, filter out default images
      let filteredPaths = cdnPaths.filter(path => !path?.includes('/profile_defaults'))

      // Then, ensure remaining paths belong to the sequestered content
      const allowedPaths = new Set()
      const contextMediaSources = {
        user: [userDocRef?.media?.avatar || [], userDocRef?.media?.banner || []].flat(),
        content: contentDocRefs?.flatMap(content => content?.content?.media?.icon || []).filter(Boolean),
        message: messageDocRef?.contents?.attachments || []
      }
      contextMediaSources[ctx]?.forEach(media =>
        media?.cdnPath && allowedPaths.add(media.cdnPath)
      )

      // Remove paths that don't belong to the context
      filteredPaths = filteredPaths.filter(path => allowedPaths.has(path))

      // Log warning if no valid paths remain (but don't fail the operation)
      if (filteredPaths.length === 0 && cdnPaths.length > 0) {
        LogWarn('Session', 'Session_Socketware_t.js', 'No valid cdnPaths remain after security filtering', {
          context: ctx,
          originalPathCount: cdnPaths.length
        })
      }

      return filteredPaths
    }

    // CORE PROCESSING FUNCTIONS

    // - Fetching the offenders related docs from local storage
    const SESSION_Fetch_Offenders_Related_Docs_From_Local_Storage = async () => {
      const isUserSequester = ctx === 'user'
      const isContentSequester = ctx === 'content'
      const isMessageSequester = ctx === 'message'
      const storageRef = isUserSequester ? this.appConfig.storage.Users : this.appConfig.storage.Content

      if (isUserSequester)
      {
        const userDocRef = storageRef?.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(_id))
        if (!userDocRef) {
          callback && callback({ success: false, message: 'Specified user was not found.' })
          return null
        }
        const contentDocRefs = this.appConfig.storage.Content.filter(content => normalizeSnowflakeId(content.meta.poster.uuid) === normalizeSnowflakeId(userDocRef._id))
        return { userDocRef, contentDocRefs, messageDocRef: null }
      } else if (isContentSequester)
      {
        const contentDocRef = storageRef?.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(_id))
        if (!contentDocRef) {
          callback && callback({ success: false, message: 'Specified content was not found.' })
          return null
        }
        const contentDocRefs = [contentDocRef]
        const userDocRef = this.appConfig.storage.Users.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(contentDocRefs.at(0)?.meta?.poster?.uuid))
        if (!userDocRef) {
          callback && callback({ success: false, message: 'Unable to resolve the owner for this content.' })
          return null
        }
        return { userDocRef, contentDocRefs, messageDocRef: null }
      } else if (isMessageSequester)
      {
        let messageDocRef
        try {
          // Fetch message from Chat node
          messageDocRef = await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Timeout fetching message from Chat node')), 10000)

            this.io
              .to('pubsub:chat')
              .emit('fetch#message', { _id }, (response) => {
                clearTimeout(timeout)
                if (response?.success && response?.data) {
                  resolve(response.data)
                } else {
                  reject(new Error('Failed to fetch message from Chat node'))
                }
              })
          })
        } catch (err) {
          LogErr('Session', 'Session_Socketware_t.js', 'Failed to fetch message for sequester action.', err)
          callback && callback({ success: false, message: 'Failed to fetch message for sequester action.' })
          return null
        }

        // Get user doc from message poster UUID
        const userDocRef = this.appConfig.storage.Users.find(doc =>
          normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(messageDocRef?.meta?.poster?.uuid)
        )
        if (!userDocRef) {
          callback && callback({ success: false, message: 'Unable to resolve the owner for this message.' })
          return null
        }

        return { userDocRef, contentDocRefs: [], messageDocRef }
      }

      return null
    }
    const SESSION_Suspend_Content_And_User = (userDocRef, contentDocRefs, messageDocRef) => {
      { // Suspend User Doc
        const SUS_REQ = {
          _id: normalizeSnowflakeId(userDocRef._id),
          permLevelToSet: -1,
          reasonKeys: ['child_protection', 'illegal_activities'],
          otherMessage: 'Automated suspension via User/Content Sequester API call.'
        }
        this.MOD_handle_UpdatePermissions(EI_t.SPEC_USR, socket, SUS_REQ)
      }
      { // Suspend all content
        contentDocRefs?.forEach(doc => {
          const SUS_REQ = {
            _id: normalizeSnowflakeId(doc._id),
            permLevelToSet: -1,
            reasonKeys: ['child_protection', 'illegal_activities'],
            otherMessage: 'Automated suspension via User/Content Sequester API call.'
          }
          this.MOD_handle_UpdatePermissions(EI_t.SPEC_CNT, socket, SUS_REQ)
        })
      }
      { // Delete message if present
        if (messageDocRef) {
          this.io
            .to('pubsub:chat')
            .emit('delete#message', { _id: normalizeSnowflakeId(messageDocRef._id) }, (response) => {
              if (!response?.success) {
                LogErr('Session', 'Session_Socketware_t.js', 'Failed to delete message via Chat node', response)
              }
            })
        }
      }
    }
    const CDNIN_Archive_Encrypt_Delete_Fetch = async (cdnPaths=[]) => {
      // No point in processing if no paths to archive
      if (cdnPaths.length === 0) {
        return []
      }

      // cdnPaths have already been validated earlier in MOD_handle_Sequester
      const { API_CDNIN_ADDR, API_CDNIN_PORT, API_MS_SECURE_KEY } = process.env

      const REQ_URI = `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/v1/cdnin/sequester`
      const REQ_BODY = { paths: cdnPaths }
      const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

      try {
        const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
        return res?.data['PubSub Response']?.body
      } catch (err) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to sequester content via CDNIN to CDN.', { err })
        return []
      }
    }
    const summarizeSequesterResults = (requestedPaths = [], results = []) => {
      const normalizedResults = Array.isArray(results) ? results : []
      const successfulResults = normalizedResults.filter(obj =>
        obj?.status?.isSuccess
        && obj?.encryptedArchiveData?.archive
        && obj?.encryptedArchiveData?.hashes
        && obj?.encryptedArchiveData?.crypto
      )

      const requestedPathCount = requestedPaths.length
      const returnedPathCount = normalizedResults.length
      const successCount = successfulResults.length
      const explicitFailureCount = normalizedResults.length - successCount
      const missingResultCount = Math.max(requestedPathCount - returnedPathCount, 0)
      const failureCount = explicitFailureCount + missingResultCount

      return {
        requestedPathCount,
        returnedPathCount,
        successfulResults,
        successfulPaths: successfulResults.map(obj => obj?.path).filter(Boolean),
        successCount,
        failureCount,
        hasFatalFailure: requestedPathCount > 0 && (returnedPathCount === 0 || successCount === 0),
        hasPartialFailure: successCount > 0 && failureCount > 0
      }
    }
    const MDBIN_Fetch_Detailed_Session_Info = async (context, contentDocRef, cdnPaths) => {
      // 1.) Fetch extended user document for additional session details
      const fetchedExtendedUserDoc = await (async () => {
        const { API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env
        try {
          const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
          const REQ_BODY = {
            findType: 'id',
            queryDepth: 'secured',
            filterBy: { _id: normalizeSnowflakeId(userDocRef._id) }
          }
          const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user' } }
          const res = await axios.post(MDBIN_URI, REQ_BODY, REQ_HDR)
          const { payload } = res?.data['PubSub Response']
          return payload.at(0)
        } catch (err) {
          LogErr('Session', 'Session_Socketware_t.js', 'Failed to fetch user docs for sequester action.', err)
          callback && callback({ success: false, message: 'Failed to fetch user docs for sequester action.' })
          return
        }
      })()
      if (!fetchedExtendedUserDoc) return null

      // Internal helper functions
      const fetchSessionInfoFromImages = async (cdnPaths) => {
        const userMediaSources = [
          ...(fetchedExtendedUserDoc?.media?.avatar || []),
          ...(fetchedExtendedUserDoc?.media?.banner || [])
        ]

        const sessionDocPerPath = cdnPaths?.map(path => {
          if (context === 'user') {
            const mediaObj = userMediaSources.find(doc => doc?.cdnPath === path)
            const mediaSuid = mediaObj?.suid
            if (!mediaSuid) return null
            return fetchedExtendedUserDoc?.secured?.sessions?.find(session => normalizeSnowflakeId(session?.suid) === normalizeSnowflakeId(mediaSuid)) || null
          }

          if (context === 'content') {
            const contentSuid = contentDocRef?.meta?.poster?.suid
            if (!contentSuid) return null
            return fetchedExtendedUserDoc?.secured?.sessions?.find(session => normalizeSnowflakeId(session?.suid) === normalizeSnowflakeId(contentSuid)) || null
          }

          return null
        }) || []

        const suidPerCdnPath = sessionDocPerPath.map(sessionDoc => sessionDoc?.suid || null)

        const networkInfoPerImageSessionUsed = await decryptNetworkInfo(sessionDocPerPath.map(sessionDoc => sessionDoc?.networkInfo || null))

        const usernamesAtTimesOfSessionsUsed = sessionDocPerPath?.map(session => {
          if (session) {
            const foundUsernameObject = (userDocRef?.identifier?.username || [])
              .filter(usernameDoc => {
                const usernameDateEpoch = normalizeSnowflakeId(usernameDoc.dateEpoch, 'number')
                const sessionDateEpoch  = normalizeSnowflakeId(session.dateEpoch, 'number')
                return usernameDateEpoch <= sessionDateEpoch
              })
              .sort((a, b) => b.dateEpoch - a.dateEpoch)[0]
            return foundUsernameObject?.content
          }
          return null
        })

        return { suidPerCdnPath, networkInfoPerImageSessionUsed, usernamesAtTimesOfSessionsUsed }
      }

      const fetchSessionInfoFromContent = async (contentSuid) => {
        // For content/messages: single session tied to content creation
        const suidPerCdnPath = [contentSuid]

        // Fetch network info for this session
        const sessionDoc = fetchedExtendedUserDoc?.secured?.sessions?.find(session => normalizeSnowflakeId(session?.suid) === normalizeSnowflakeId(contentSuid))
        const networkInfoPerImageSessionUsed = await decryptNetworkInfo([sessionDoc?.networkInfo || null])

        // Get username at time of content creation
        const usernamesAtTimesOfSessionsUsed = [(() => {
          if (sessionDoc) {
            const foundUsernameObject = (userDocRef?.identifier?.username || [])
              .filter(usernameDoc => {
                const usernameDateEpoch = normalizeSnowflakeId(usernameDoc.dateEpoch, 'number')
                const sessionDateEpoch  = normalizeSnowflakeId(sessionDoc.dateEpoch, 'number')
                return usernameDateEpoch <= sessionDateEpoch
              })
              .sort((a, b) => b.dateEpoch - a.dateEpoch)[0]
            return foundUsernameObject?.content
          }
          return null
        })()]

        return { suidPerCdnPath, networkInfoPerImageSessionUsed, usernamesAtTimesOfSessionsUsed }
      }

      const decryptAESArray = async (arr) => {
        const { API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MS_SECURE_KEY } = process.env
        try {
          const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
          const REQ_BODY = { array: arr }
          const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes' } }
          const res = await axios.post(CRYPTO_URI, REQ_BODY, REQ_HDR)
          const { payload } = res?.data['PubSub Response']
          return payload
        } catch (err) {
          LogErr('Session', 'Session_Socketware_t.js', 'Something went wrong', err)
          callback && callback({ success: false, message: 'Something went wrong' })
          return
        }
      }

      async function decryptNetworkInfo(objs) {
        const normalizedObjs = Array.isArray(objs) ? objs : []
        const decryptableObjs = normalizedObjs.filter(o => o?.ip?.encrypted && o?.userAgent?.encrypted)
        if (decryptableObjs.length === 0) return normalizedObjs.map(() => null)

        // flatten out all enc fields
        const encs = decryptableObjs.flatMap(o => [o.ip.encrypted, o.userAgent.encrypted])

        // batch decrypt
        const decs = await decryptAESArray(encs)
        if (!Array.isArray(decs)) return normalizedObjs.map(() => null)

        // stitch them back
        let i = 0
        return normalizedObjs.map(o => {
          if (!o?.ip?.encrypted || !o?.userAgent?.encrypted) return null
          return {
            ip: { enc: o.ip.encrypted, dec: decs[i++] },
            userAgent: { enc: o.userAgent.encrypted, dec: decs[i++] }
          }
        })
      }

      // 2.) Fetch session info for both content and any CDN paths
      const contentSuid = contentDocRef?.meta?.poster?.suid
      const contentSessionInfo = await fetchSessionInfoFromContent(contentSuid)

      let cdnPathsSessionInfo = null
      if (cdnPaths?.length > 0) {
        cdnPathsSessionInfo = await fetchSessionInfoFromImages(cdnPaths)
      }

      return { contentSessionInfo, cdnPathsSessionInfo }
    }
    /**
     * thin wrapper for socketware → ncmec-client
     * returns a normalized status your sequester flow can act on
     */
    async function NCMEC_CyberTipline_Report (reportDetails, opts = {}) {
      const client = opts.client || NcmecClient.fromEnv()

      const isPreflightToggled = !opts.skipPreflight

      try {
        if (isPreflightToggled)
        {
          const pf = await client.preflight()
          if (!pf.ok) {
            return {
              success: false,
              stage: 'preflight',
              reportId: null,
              files: [],
              finishedFileIds: [],
              detail: { status: pf.status, xsd: pf.xsd }
            }
          }
        }

        // full flow (submit → upload(s) → fileinfo(s) → finish)
        const res = await client.submitReportFlow(reportDetails)

        // normalize for sequester
        if (!res?.success)
        {
          return {
            success: false,
            stage: res?.payload?.stage || 'submit',
            reportId: null,
            files: [],
            finishedFileIds: [],
            detail: res?.payload || { error: 'unknown ncmec error' }
          }
        }

        const { reportId, results, finishedFileIds } = res.payload
        return {
          success: true,
          stage: 'done',
          reportId,
          files: results,           // [{ fileId, hash, name }]
          finishedFileIds,          // ids acknowledged by ncmec
          detail: { message: 'ncmec report submitted and finished' }
        }
      } catch (err) {
        LogErr('Session', 'Session_Socketware_t.js', 'NCMEC report submission threw an unexpected error.', err)
        return {
          success: false,
          stage: 'exception',
          reportId: null,
          files: [],
          finishedFileIds: [],
          detail: { error: err?.message || 'unknown ncmec error' }
        }
      }
    }

    // -- Invalid Request Prevention --
    if (!isValidRequest()) return

    // -- Perform Sequester --
    // 1.) Fetch relevant docs corresponding to request
    const fetchedDocs = await SESSION_Fetch_Offenders_Related_Docs_From_Local_Storage()
    if (!fetchedDocs) return
    const { userDocRef, contentDocRefs, messageDocRef } = fetchedDocs

    // 2.) Validate and filter selected CDN paths against the fetched content context
    cdnPaths = enforceCdnPathScoping(cdnPaths, ctx, userDocRef, contentDocRefs, messageDocRef)

    // 3.) Suspend the user and the content
    SESSION_Suspend_Content_And_User(userDocRef, contentDocRefs, messageDocRef)

    // 4.) CDN content reflect the sequester
    const sequesterSummary = summarizeSequesterResults(
      cdnPaths,
      await CDNIN_Archive_Encrypt_Delete_Fetch(cdnPaths)
    )

    if (sequesterSummary.hasFatalFailure) {
      callback && callback({ success: false, message: 'Sequester action on CDN failed.' })
      return
    }

    if (sequesterSummary.hasPartialFailure) {
      LogWarn('Session', 'Session_Socketware_t.js', 'Sequester action completed with partial CDN failures.', {
        context: ctx,
        requestedPathCount: sequesterSummary.requestedPathCount,
        returnedPathCount: sequesterSummary.returnedPathCount,
        successCount: sequesterSummary.successCount,
        failureCount: sequesterSummary.failureCount
      })
    }
    const sequesteredImageResults = sequesterSummary.successfulResults
    const successfulCdnPaths = sequesterSummary.successfulPaths

    // 5.) Fetch the offenders session that uploaded the bad content
    const sessionInfo = await MDBIN_Fetch_Detailed_Session_Info(
      ctx,
      ctx === 'message' ? messageDocRef : ctx === 'content' ? contentDocRefs[0] : userDocRef,
      successfulCdnPaths
    )
    if (!sessionInfo) return
    const { contentSessionInfo, cdnPathsSessionInfo } = sessionInfo

    // Session data for NCMEC reporting
    // cdnPaths session-info for reportDetails.additionalInfo.files
    const suidPerCdnPath = cdnPathsSessionInfo?.suidPerCdnPath || []
    const networkInfoPerImageSessionUsed = cdnPathsSessionInfo?.networkInfoPerImageSessionUsed || []
    const usernamesAtTimesOfSessionsUsed = cdnPathsSessionInfo?.usernamesAtTimesOfSessionsUsed || []

    // Content session info for reportDetails.additionalInfo.contentSession
    const contentSessionData = contentSessionInfo

    // 6.) Report to NCMEC
    // Note: Attempting to 1:1 match the XML tree for required fields
    const reportDetails = {
      incidentSummary: {
        incidentType: 'Child Pornography (possession, manufacture, and distribution)',
        incidentDateTime: new Date().toISOString()
      },

      reporter: {
        reportingPerson: {
          firstName: 'Application Reporting System',
          email: process.env.NCMEC_COMPANY_CONTACT_EMAIL
        }
      },

      personOrUserReported: {
        userId: normalizeSnowflakeId(userDocRef?._id),    // uuid normalized
        username: userDocRef?.identifier?.username?.at(-1)?.content, // latest username

        // IP capture events from content session and file uploads
        ipCaptureEvents: [
          // Content session IP (when content was created/posted)
          ...(contentSessionData.networkInfoPerImageSessionUsed?.[0]?.ip?.dec ? [{
            ipAddress: contentSessionData.networkInfoPerImageSessionUsed[0].ip.dec,
            userAgent: contentSessionData.networkInfoPerImageSessionUsed[0].userAgent?.dec,
            eventName: 'Upload',
            dateTime: sequesteredImageResults[0]?.encryptedArchiveData?.archive?.uploadedAt || new Date().toISOString()
          }] : []),

          // File upload IPs (from each file upload session)
          ...networkInfoPerImageSessionUsed
            .filter(netInfo => netInfo?.ip?.dec)
            .map((netInfo, i) => ({
              ipAddress: netInfo.ip.dec,
              userAgent: netInfo.userAgent?.dec,
              eventName: 'Upload',
              dateTime: sequesteredImageResults[i]?.encryptedArchiveData?.archive?.uploadedAt || new Date().toISOString()
            }))
        ]
      },

      additionalInfo: {
        // Content session info (session when the content was created/posted)
        contentSession: {
          suid: normalizeSnowflakeId(contentSessionData.suidPerCdnPath?.[0]),
          username: contentSessionData.usernamesAtTimesOfSessionsUsed?.[0]
        },

        files: sequesteredImageResults.map((x, i) => ({
          timeOfUploadMetaInfo: {
            username: usernamesAtTimesOfSessionsUsed[i],
            suid: normalizeSnowflakeId(suidPerCdnPath[i])
          },

          archive: x.encryptedArchiveData.archive,   // { path, fileName, sizes, uploadedAt }
          hashes:  x.encryptedArchiveData.hashes,    // { original, sealed }
          crypto:  x.encryptedArchiveData.crypto,    // { algorithm, mode, keyB64, ivB64 }
          buffer:  x.encryptedArchiveData.archive.encBytesBase64,

          original: { path: x.path },

          uploader: {
            ip: networkInfoPerImageSessionUsed[i]?.ip?.dec,
            ua: networkInfoPerImageSessionUsed[i]?.userAgent?.dec,
            tsIso: x.encryptedArchiveData.archive.uploadedAt
          }
        })),

        text: ctx === 'content' ? {
          type: 'content',
          _id: normalizeSnowflakeId(contentDocRefs[0]?._id),
          postedDateEpoch: contentDocRefs[0]?.meta?.dateEpoch,
          title: contentDocRefs[0]?.content?.text?.title,
          description: contentDocRefs[0]?.content?.text?.description
        } : ctx === 'message' ? {
          type: 'message',
          _id: normalizeSnowflakeId(messageDocRef?._id),
          postedDateEpoch: messageDocRef?.meta?.postedEpoch,
          text: messageDocRef?.contents?.text
        } : ctx === 'user' ? {
          type: 'user',
          _id: normalizeSnowflakeId(userDocRef?._id),
          updatedDateEpoch: Math.max(
            userDocRef?.identifier?.username?.[0]?.dateEpoch || 0,
            userDocRef?.media?.colors?.[0]?.dateEpoch || 0
          ),
          username: userDocRef?.identifier?.username?.find(u => u.active)?.content,
          bio: null, // No bio field in user model
          colors: userDocRef?.media?.colors?.find(c => c.active) ? {
            primaryColorHex: userDocRef.media.colors.find(c => c.active).primaryColorHex,
            secondaryColorHex: userDocRef.media.colors.find(c => c.active).secondaryColorHex,
            nameColorHex: userDocRef.media.colors.find(c => c.active).nameColorHex
          } : null
        } : null
      }
    }

    const { success } = await NCMEC_CyberTipline_Report(reportDetails)

    if (!success) {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'NCMEC report failed.',
        { reporter: reportDetails.reporter, personOrUserReported: reportDetails.personOrUserReported }
      )
      callback && callback({ success: false, message: 'NCMEC report failed.' })
      return
    }

    callback && callback({ success: true, message: 'NCMEC report submitted successfully.' })
  }

  /**
   * Handles permission updates for users or content
   *
   * Updates permission levels for users or content. Supports setting permission levels
   * (including suspensions with level -1) with dynamic expiration calculation based
   * on violation reason keys and prior infractions.
   *
   * Socket Event: `set-perms#user`, `set-perms#content` (protected - requires moderator/admin)
   *
   * @param {string} ctx - Content context (EI_t.SPEC_USR, EI_t.SPEC_CNT)
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Permission update data
   * @param {string} data._id - User or Content ID to update
   * @param {number} data.permLevelToSet - Permission level to set (-1 for suspension, 0+ for normal)
   * @param {Array<string>} [data.reasonKeys] - Array of reason keys for the action
   * @param {string} [data.otherMessage] - Optional additional message
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Users
   * - Makes HTTP requests to: MDBIN node (update endpoint)
   * - Writes to: MongoDB (User/Content document permissions)
   * - Triggers: handle_Sync() to update local storage and notify child nodes
   * - Emits socket events: 'set-perms#user-ack' or 'set-perms#content-ack' to all clients
   *
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Only usable by moderators/admins (isUserModOrAdmin flag required)
   * - User suspensions: Calculates expiration based on reason keys and prior infractions
   * - Content suspensions: Default to infinite (-1) expiration
   * - Suspension duration increases with repeated violations of same reason
   * - Some reason keys result in infinite suspension regardless of prior infractions
   * - Updates local storage and notifies all child nodes (Chat, Stream, Core)
   */
  MOD_handle_UpdatePermissions(ctx, socket, data, callback)
  {
    let {
      _id = undefined, // expecting string
      permLevelToSet = undefined, // expecting number
      reasonKeys = [], // expecting array of strings
      otherMessage = 'no_message'
    } = data

    // Global doc reference
    let docRef

    // Helper functions
    const determineSuspensionDuration = () => {
      const psClock = new PubSubClock_t()
      const EPOCHS = {
        HOUR_EPOCH:       3_600_000,
        DAY_EPOCH:        86_400_000,
        WEEK_EPOCH:       604_800_000,
        MONTH_EPOCH_AVG:  2_629_746_667, // Approximate average month (30.44 days)
        SIX_MONTHS_EPOCH: 15_778_480_000, // Approximate 6-month period (30.44 days * 6)
        YEAR_EPOCH:       31_556_952_000, // Approximate average year (365.2425 days)
        INFINITE: -1
      }

      const reportReasonToDurationMap = {
        hateful_content: [
          EPOCHS.DAY_EPOCH,
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ],
        harassment_abuse: [
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ],
        threatening_language: [
          EPOCHS.DAY_EPOCH,
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ],
        child_protection: [EPOCHS.INFINITE],
        privacy_violations: [
          EPOCHS.WEEK_EPOCH,
          EPOCHS.SIX_MONTHS_EPOCH,
          EPOCHS.INFINITE
        ],
        illegal_activities: [
          EPOCHS.WEEK_EPOCH,
          EPOCHS.SIX_MONTHS_EPOCH,
          EPOCHS.INFINITE
        ],
        spam_fraud: [
          EPOCHS.HOUR_EPOCH,
          EPOCHS.DAY_EPOCH,
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ],
        self_harm_suicide: [
          EPOCHS.HOUR_EPOCH,
          EPOCHS.DAY_EPOCH,
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ],
        disturbing_media: [
          EPOCHS.DAY_EPOCH,
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ],
        impersonation: [EPOCHS.INFINITE],
        extremist_hate_groups: [
          EPOCHS.DAY_EPOCH,
          EPOCHS.WEEK_EPOCH,
          EPOCHS.MONTH_EPOCH_AVG,
          EPOCHS.YEAR_EPOCH,
          EPOCHS.INFINITE
        ]
      }

      // Is user-specific suspension which requires dynamic calculations
      if (ctx === EI_t.SPEC_USR && permLevelToSet === -1) {
        if (reasonKeys.length === 0) {
          return -1 // Default to infinite if no reasons provided
        }

        const userRef = this.appConfig.storage.Users.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(_id))
        const userPermsSet = userRef.status.permissions

        let totalDuration = 0
        let hasInfinite = false

        reasonKeys.forEach(reasonKey => {
          let reasonPreviousInfractionCount = 0
          userPermsSet?.forEach(perm => {
            if (perm?.moderation?.reasonKeys?.includes(reasonKey)) {
              reasonPreviousInfractionCount += 1
            }
          })

          const determinedDurationsArray = reportReasonToDurationMap[reasonKey] || [EPOCHS.INFINITE]

          // Figure the duration given prior offenses
          const isBeyondMaxIndex = reasonPreviousInfractionCount > determinedDurationsArray.length - 1
          let determinedDuration
          if (isBeyondMaxIndex) {
            determinedDuration = determinedDurationsArray.at(-1)
          } else {
            determinedDuration = determinedDurationsArray.at(reasonPreviousInfractionCount)
          }

          if (determinedDuration === EPOCHS.INFINITE) {
            hasInfinite = true
          } else {
            totalDuration += determinedDuration
          }
        })

        if (hasInfinite) {
          return EPOCHS.INFINITE
        } else {
          return totalDuration + psClock?.getDateTimeAsEpoch()
        }
      }

      // default to infinite time
      return -1
    }

    // Action functions
    const sendUpdateToMDBIN = async () => {
      const { API_MDBIN_ADDR, API_MDBIN_PORT } = process.env

      // Parse the config for proper request body construction
      const REQ_URI  = `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const REQ_BODY = {
        location: 'status.permissions',
        filter: { _id },
        update: {
          level: permLevelToSet,
          expirationEpoch: determineSuspensionDuration(),
          moderation: {
            reasonKeys,
            otherMessage,
            enactor: {
              uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
              suid: socket?.locals?.authentication?.ajwtData?.ids?.suid,
            }
          }
        }
      }
      const REQ_HDRS = {
        headers: {
          context: ctx,
          'ms-secure-key': process.env.API_MS_SECURE_KEY
        }
      }

      try {
        await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
        LogInfo(
          this?.appConfig?.meta?.name,
          __filename,
          'Document update was a success.')
      } catch (err) {
        LogErr(
          this?.appConfig?.meta?.name,
          __filename,
          'Document update failed when communicating with MDBIN.',
          err)
      }
    }
    const sendUpdateToStorageAndListeningComponents = () => {
      // This will have Session pull from MDB then relay to child nodes
      this.handle_Sync(ctx, { _id })
    }
    const sendUpdateToClients = () => {
      // Make life a little easier with fun variables
      const io = this?.appConfig?.drivers?.socket

      // Emit to everyone of suspended user or content
      io.emit(`set-perms#${ctx}-ack`, { _id, permissionsLevel: permLevelToSet })
    }

    {// Input Validation
      // Preventing bad/missing ID
      if (typeof _id !== 'string') {
        callback && callback({ success: false, message: 'Invalid ID provided.' })
        return
      }
      // Preventing bad permission level
      const ENUM_BANNED_PERM_LVL = -1, ENUM_ROOT_PERM_LVL = 2
      const isValidPermissionLevel = permLevelToSet >= ENUM_BANNED_PERM_LVL && permLevelToSet < ENUM_ROOT_PERM_LVL
      if (!isValidPermissionLevel) {
        callback && callback({ success: false, message: 'Invalid permission level provided.' })
        return
      }
    }

    {// Fetching user doc and preventing handling fetch
      // Looking for user within storage
      const determinedKey = ctx === EI_t.SPEC_CNT ? 'Content' : 'Users'
      docRef = this?.appConfig?.storage?.[determinedKey]?.find(doc => {
        const normalizedTarget = normalizeSnowflakeId(_id)
        const normalizedUuid   = normalizeSnowflakeId(doc?._id)
        return normalizedTarget === normalizedUuid
      })
      // Prevent no doc found
      if (!docRef) {
        callback && callback({ success: false, message: 'Specified doc was not found.' })
        return
      }
    }

    {// Determine legal permission transition given requesting user
      const isTrustedInternal = socket?.locals?.flags?.isTrustedSource === true
      if (!isTrustedInternal) {
        const selfPermissionLevel = socket.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.level

        // Ensuring valid permissions set (cannot set higher-than or equal-to self)
        const isValidSet = selfPermissionLevel > permLevelToSet
        if (!isValidSet) {
          callback && callback({ success: false, message: 'Cannot set user permission greater-than or equal-to self.' })
          return
        }
      }
    }

    {// All checks pass - perform specified user document update via MDBIN and update state locally.
      // Update the database
      sendUpdateToMDBIN()

      // Update internal storage between session, chat, voice
      sendUpdateToStorageAndListeningComponents()

      // Update the clients of update
      sendUpdateToClients()

      // Send acknowledgement back to moderator
      callback && callback({ success: true, message: `Permissions level update for ${ctx} complete.` })
    }
  }

  /**
   * Admin (sudo): assign user access level and optional tier-aligned watch-second balances.
   * Socket: `mod-panel-action#assign-access-level` (VPN + mod; handler requires permission level 2).
   * Payload `watchSecondsMode`: `omit` | `append` ($inc tier seconds per quality) | `hard_set` ($set).
   * Legacy `syncWatchSecondsToTier` boolean maps to `hard_set` / `omit`. If both absent, defaults to
   * `append` for accessLevel >= 0 and `omit` for guest (-1).
   */
  async MOD_handle_assignAccessLevel(socket, data, callback)
  {
    const respond = (success, message) => { callback && callback({ success, message }) }

    const sudo = socket?.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.level
    if (sudo !== 2) {
      return respond(false, 'Admin privileges required.')
    }

    const {
      _id: rawId,
      accessLevel: rawLevel,
      accessDuration
    } = data || {}

    if (typeof rawId !== 'string' || !rawId.trim()) {
      return respond(false, 'Invalid user id.')
    }
    const _id = normalizeSnowflakeId(rawId)
    const accessLevel = Number(rawLevel)
    if (!Number.isInteger(accessLevel) || accessLevel < -1 || accessLevel > 5) {
      return respond(false, 'Invalid access level.')
    }

    const watchSecondsMode = resolveAssignAccessWatchSecondsMode(data, accessLevel)

    const target = this.appConfig.storage.Users.find(
      doc => normalizeSnowflakeId(doc?._id) === _id
    )
    if (!target) {
      return respond(false, 'User not found.')
    }

    const { exp, err: expErr } = computeAccessExpirationEpochFromDuration(accessDuration)
    if (expErr) {
      return respond(false, expErr)
    }

    const adminUuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const adminUuidStr = adminUuid ? String(adminUuid) : 'unknown'

    const setDoc = {
      'status.access.level': accessLevel,
      'status.access.expirationEpoch': exp,
      'status.access.orderNumber': 'admin-grant',
      'status.access.source': 'admin',
      'status.access.reason': 'set',
      'status.access.ref.checkout_session_id': null,
      'status.access.ref.payment_intent_id': null,
      'status.access.changed_at': new Date(),
      'status.access.changed_by': adminUuidStr
    }

    const byQ = getWatchSecondsIncrementByQuality(accessLevel)
    const incDoc = {}
    if (watchSecondsMode === 'hard_set') {
      for (const [qualityKey, secs] of Object.entries(byQ)) {
        setDoc[`status.balances.watchSeconds.${qualityKey}`] = secs
      }
    } else if (watchSecondsMode === 'append') {
      for (const [qualityKey, secs] of Object.entries(byQ)) {
        incDoc[`status.balances.watchSeconds.${qualityKey}`] = secs
      }
    }

    const update = { $set: setDoc }
    if (Object.keys(incDoc).length) {
      update.$inc = incDoc
    }

    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
    const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

    try {
      const ures = await axios.post(REQ_URI, {
        ops: [{
          model: 'User',
          op: 'updateOne',
          filter: { _id },
          update,
          options: { upsert: false }
        }]
      }, REQ_HDRS)
      const ok = ures?.data?.['PubSub Response']?.header?.code === 200
      if (!ok) {
        LogErr('Session', __filename, 'assign-access-level MDBIN rejected', { code: ures?.data?.['PubSub Response']?.header?.code })
        return respond(false, 'Failed to update user.')
      }
      const bulkUser = ures?.data?.['PubSub Response']?.data?.User
      if (bulkUser && typeof bulkUser.matched === 'number' && bulkUser.matched < 1) {
        LogErr('Session', __filename, 'assign-access-level matched no documents', { _id })
        return respond(false, 'No user document matched this id.')
      }
    } catch (err) {
      LogErr('Session', __filename, 'assign-access-level MDBIN failed', { err: err?.message || String(err) })
      return respond(false, 'Failed to update user.')
    }

    try {
      await this.handle_Sync('user', {
        _id,
        sessionContentId: socket?.locals?.references?.session?.contentId
      })
    } catch (err) {
      LogErr('Session', __filename, 'assign-access-level sync failed', { err: err?.message || String(err) })
      return respond(false, 'Updated but failed to refresh session cache.')
    }

    return respond(true, 'Access level updated.')
  }

  /**
   * Admin (sudo): set or increment one watch-seconds quality bucket for a user.
   * Socket: `mod-panel-action#assign-watch-seconds` (VPN + mod; handler requires permission level 2).
   */
  async MOD_handle_assignWatchSeconds(socket, data, callback)
  {
    const respond = (success, message) => { callback && callback({ success, message }) }

    const sudo = socket?.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.level
    if (sudo !== 2) {
      return respond(false, 'Admin privileges required.')
    }

    const {
      _id: rawId,
      qualityKey,
      amount,
      unit,
      balanceMode
    } = data || {}

    if (typeof rawId !== 'string' || !rawId.trim()) {
      return respond(false, 'Invalid user id.')
    }
    const _id = normalizeSnowflakeId(rawId)

    if (typeof qualityKey !== 'string' || !USER_WATCH_SECONDS_QUALITY_KEYS.has(qualityKey)) {
      return respond(false, 'Invalid quality key.')
    }

    const { sec, err: secErr } = convertWatchAmountUnitToSeconds(amount, unit)
    if (secErr) {
      return respond(false, secErr)
    }

    if (balanceMode !== 'set' && balanceMode !== 'accumulate') {
      return respond(false, 'Invalid balance mode.')
    }

    const target = this.appConfig.storage.Users.find(
      doc => normalizeSnowflakeId(doc?._id) === _id
    )
    if (!target) {
      return respond(false, 'User not found.')
    }

    const fieldPath = `status.balances.watchSeconds.${qualityKey}`
    const update = balanceMode === 'set'
      ? { $set: { [fieldPath]: sec } }
      : { $inc: { [fieldPath]: sec } }

    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
    const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

    try {
      const ures = await axios.post(REQ_URI, {
        ops: [{
          model: 'User',
          op: 'updateOne',
          filter: { _id },
          update,
          options: { upsert: false }
        }]
      }, REQ_HDRS)
      const ok = ures?.data?.['PubSub Response']?.header?.code === 200
      if (!ok) {
        LogErr('Session', __filename, 'assign-watch-seconds MDBIN rejected', { code: ures?.data?.['PubSub Response']?.header?.code })
        return respond(false, 'Failed to update user.')
      }
      const bulkUser = ures?.data?.['PubSub Response']?.data?.User
      if (bulkUser && typeof bulkUser.matched === 'number' && bulkUser.matched < 1) {
        LogErr('Session', __filename, 'assign-watch-seconds matched no documents', { _id })
        return respond(false, 'No user document matched this id.')
      }
    } catch (err) {
      LogErr('Session', __filename, 'assign-watch-seconds MDBIN failed', { err: err?.message || String(err) })
      return respond(false, 'Failed to update user.')
    }

    try {
      await this.handle_Sync('user', {
        _id,
        sessionContentId: socket?.locals?.references?.session?.contentId
      })
    } catch (err) {
      LogErr('Session', __filename, 'assign-watch-seconds sync failed', { err: err?.message || String(err) })
      return respond(false, 'Updated but failed to refresh session cache.')
    }

    return respond(true, 'Watch seconds updated.')
  }

  /**
   * Admin (sudo): set or increment user bits balance.
   * Socket: `mod-panel-action#assign-bits` (VPN + mod; handler requires permission level 2).
   */
  async MOD_handle_assignBits(socket, data, callback)
  {
    const respond = (success, message) => { callback && callback({ success, message }) }

    const sudo = socket?.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.level
    if (sudo !== 2) {
      return respond(false, 'Admin privileges required.')
    }

    const {
      _id: rawId,
      amount: rawAmount,
      balanceMode
    } = data || {}

    if (typeof rawId !== 'string' || !rawId.trim()) {
      return respond(false, 'Invalid user id.')
    }
    const _id = normalizeSnowflakeId(rawId)

    const amount = Number(rawAmount)
    if (!Number.isInteger(amount) || amount < 0) {
      return respond(false, 'Amount must be a non-negative whole number.')
    }

    if (balanceMode !== 'set' && balanceMode !== 'accumulate') {
      return respond(false, 'Invalid balance mode.')
    }

    const target = this.appConfig.storage.Users.find(
      doc => normalizeSnowflakeId(doc?._id) === _id
    )
    if (!target) {
      return respond(false, 'User not found.')
    }

    const update = balanceMode === 'set'
      ? { $set: { 'status.balances.bits': amount } }
      : { $inc: { 'status.balances.bits': amount } }

    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
    const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

    try {
      const ures = await axios.post(REQ_URI, {
        ops: [{
          model: 'User',
          op: 'updateOne',
          filter: { _id },
          update,
          options: { upsert: false }
        }]
      }, REQ_HDRS)
      const ok = ures?.data?.['PubSub Response']?.header?.code === 200
      if (!ok) {
        LogErr('Session', __filename, 'assign-bits MDBIN rejected', { code: ures?.data?.['PubSub Response']?.header?.code })
        return respond(false, 'Failed to update user.')
      }
      const bulkUser = ures?.data?.['PubSub Response']?.data?.User
      if (bulkUser && typeof bulkUser.matched === 'number' && bulkUser.matched < 1) {
        LogErr('Session', __filename, 'assign-bits matched no documents', { _id })
        return respond(false, 'No user document matched this id.')
      }
    } catch (err) {
      LogErr('Session', __filename, 'assign-bits MDBIN failed', { err: err?.message || String(err) })
      return respond(false, 'Failed to update user.')
    }

    try {
      await this.handle_Sync('user', {
        _id,
        sessionContentId: socket?.locals?.references?.session?.contentId
      })
    } catch (err) {
      LogErr('Session', __filename, 'assign-bits sync failed', { err: err?.message || String(err) })
      return respond(false, 'Updated but failed to refresh session cache.')
    }

    return respond(true, 'Bits balance updated.')
  }

  handle_ContentEngagement(socket, data, callback)
  {
    const getRelationshipDocId = () => ((BigInt(Date.now()) * 100000n) + BigInt(Math.floor(Math.random() * 100000))).toString()
    const sendRelationshipBulkOps = async (ops) => {
      const {
        API_MS_SECURE_KEY,
        API_PROTO,
        API_MDBIN_ADDR,
        API_MDBIN_PORT
      } = process.env

      const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
      const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      return axios.post(REQ_URI, { ops }, REQ_HDRS)
    }

    const viewerUuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const viewerSuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
    const cuid = normalizeSnowflakeId(data?.cuid)
    const action = data?.action

    if (!viewerUuid || !viewerSuid) return callback && callback({ success: false, message: 'User authentication required.' })
    if (!cuid) return callback && callback({ success: false, message: 'Content ID is required.' })
    if (!['like', 'dislike', 'clear'].includes(action)) return callback && callback({ success: false, message: 'Invalid content engagement action.' })

    const contentExists = this.appConfig.storage.Content.some(content => normalizeSnowflakeId(content?._id) === cuid)
    if (!contentExists) return callback && callback({ success: false, message: 'Content not found.' })

    const engagementStorage = this.appConfig.storage.Engagements ??= []
    const existingEngagement = engagementStorage.find(engagement =>
      normalizeSnowflakeId(engagement?.cuid) === cuid &&
      normalizeSnowflakeId(engagement?.uuid) === viewerUuid
    )
    const nextType = action === 'clear' || existingEngagement?.type === action ? null : action
    const dateEpoch = new PubSubClock_t().getDateTimeAsEpoch()
    const engagementId = existingEngagement?._id ?? getRelationshipDocId()

    const ops = nextType
      ? [{
        model: 'Engagement',
        op: 'updateOne',
        filter: { cuid, uuid: viewerUuid },
        update: {
          $set: { cuid, uuid: viewerUuid, suid: viewerSuid, type: nextType, dateEpoch },
          $setOnInsert: { _id: engagementId }
        },
        options: { upsert: true }
      }]
      : [{
        model: 'Engagement',
        op: 'deleteOne',
        filter: { cuid, uuid: viewerUuid }
      }]

    sendRelationshipBulkOps(ops)
      .then(() => {
        this.appConfig.storage.Engagements = engagementStorage.filter(engagement =>
          !(normalizeSnowflakeId(engagement?.cuid) === cuid && normalizeSnowflakeId(engagement?.uuid) === viewerUuid)
        )

        if (nextType) {
          this.appConfig.storage.Engagements.push({
            _id: engagementId,
            cuid,
            uuid: viewerUuid,
            suid: viewerSuid,
            type: nextType,
            dateEpoch
          })
        }

        callback && callback({
          success: true,
          data: {
            cuid,
            type: nextType,
            liked: nextType === 'like',
            disliked: nextType === 'dislike'
          }
        })
      })
      .catch(err => {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to update content engagement relationship.', { err })
        callback && callback({ success: false, message: 'Failed to update content engagement.' })
      })
  }

  handle_UserFollowing(socket, data, callback)
  {
    const getRelationshipDocId = () => ((BigInt(Date.now()) * 100000n) + BigInt(Math.floor(Math.random() * 100000))).toString()
    const sendRelationshipBulkOps = async (ops) => {
      const {
        API_MS_SECURE_KEY,
        API_PROTO,
        API_MDBIN_ADDR,
        API_MDBIN_PORT
      } = process.env

      const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
      const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
      return axios.post(REQ_URI, { ops }, REQ_HDRS)
    }

    const followerUuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const followerSuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
    const followedUuid = normalizeSnowflakeId(data?.followedUuid)
    const action = data?.action

    if (!followerUuid || !followerSuid) return callback && callback({ success: false, message: 'User authentication required.' })
    if (!followedUuid) return callback && callback({ success: false, message: 'Follow target is required.' })
    if (followerUuid === followedUuid) return callback && callback({ success: false, message: 'You cannot follow yourself.' })
    if (!['follow', 'unfollow', 'toggle'].includes(action)) return callback && callback({ success: false, message: 'Invalid follow action.' })

    const targetExists = this.appConfig.storage.Users.some(user => normalizeSnowflakeId(user?._id) === followedUuid)
    if (!targetExists) return callback && callback({ success: false, message: 'User not found.' })

    const followingStorage = this.appConfig.storage.Followings ??= []
    const existingFollowing = followingStorage.find(following =>
      normalizeSnowflakeId(following?.followerUuid) === followerUuid &&
      normalizeSnowflakeId(following?.followedUuid) === followedUuid
    )
    const shouldFollow = action === 'toggle' ? !existingFollowing : action === 'follow'
    const dateEpoch = new PubSubClock_t().getDateTimeAsEpoch()
    const followingId = existingFollowing?._id ?? getRelationshipDocId()

    const ops = shouldFollow
      ? [{
        model: 'Following',
        op: 'updateOne',
        filter: { followerUuid, followedUuid },
        update: {
          $set: { followerUuid, followerSuid, followedUuid, dateEpoch },
          $setOnInsert: { _id: followingId }
        },
        options: { upsert: true }
      }]
      : [{
        model: 'Following',
        op: 'deleteOne',
        filter: { followerUuid, followedUuid }
      }]

    sendRelationshipBulkOps(ops)
      .then(() => {
        this.appConfig.storage.Followings = followingStorage.filter(following =>
          !(normalizeSnowflakeId(following?.followerUuid) === followerUuid && normalizeSnowflakeId(following?.followedUuid) === followedUuid)
        )

        if (shouldFollow) {
          this.appConfig.storage.Followings.push({
            _id: followingId,
            followerUuid,
            followerSuid,
            followedUuid,
            dateEpoch
          })
        }

        callback && callback({
          success: true,
          data: {
            followedUuid,
            following: shouldFollow
          }
        })
      })
      .catch(err => {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to update user following relationship.', { err })
        callback && callback({ success: false, message: 'Failed to update following status.' })
      })
  }

  /**
   * Fetches filtered Content data using search engine
   *
   * Retrieves Content matching search criteria using the SearchEngine. Supports pagination
   * via cursor-based pagination, filtering by various attributes (NSFW, visibility, etc.),
   * and sorting by relevance or date.
   *
   * Socket Event: `fetch#content`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Search query data
   * @param {string} [data.inquiry] - Search query string
   * @param {string} [data.cursor] - Pagination cursor (base64url encoded)
   * @param {number} [data.limit] - Maximum number of results (default: 20)
   * @param {Object} [data.filters] - Filter options (nsfw, visibility, etc.)
   * @param {string} [data.bias] - Sort bias: 'relevance' or 'date'
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Content, this.searchEngine
   *
   * @throws {callback} { success: false, message: string } - Error occurred
   * @throws {callback} { success: true, data: Array, cursor: string } - Success
   *
   * @note
   * - Uses SearchEngine for relevance-based search
  * - Uses opaque continuation cursors for live pagination across changing results
   * - Filters out suspended content automatically
   * - Returns normalized Content documents with flattened arrays
  * - Cursor does not encode rank position, so newly indexed content can still surface
   */
  async handle_FilteredContentDataFetch(socket, data, callback) {
    const {
      inquiry,
      cursor,
      preferences: {
        bias,
        language,
        type,
        nsfw,
        access,
        ppv
      } = {}
    } = data ?? {}

    const PAGE_LIMIT = 6
    const CURSOR_TTL_MS = 10 * 60 * 1000

    const b64u = s => Buffer.from(s, 'utf8').toString('base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const unb64u = s => Buffer.from(String(s || '')
      .replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')

    const encodeCursor = (sessionId, qkey) =>
      b64u(JSON.stringify({ v: 2, sid: sessionId, q: qkey, ts: Date.now() }))
    const decodeCursor = s => { try { return JSON.parse(unb64u(s)) } catch { return null } }
    const sanitize = (val, opts, dflt) => opts.includes(val) ? val : dflt
    const makeQKey = (q, filters, bias) => `${q}::${JSON.stringify(filters || {})}::${bias}`

    this._contentFeedContinuations ??= new Map()
    const continuationStore = this._contentFeedContinuations
    const pruneContinuations = () => {
      const now = Date.now()
      for (const [id, continuation] of continuationStore) {
        if ((now - continuation.ts) >= CURSOR_TTL_MS) continuationStore.delete(id)
      }
    }
    const createContinuation = (qkey) => {
      const now = Date.now()
      const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const continuation = { qkey, seen: new Set(), ts: now }
      continuationStore.set(id, continuation)
      return { id, continuation }
    }
    const resolveContinuation = (cursorValue, qkey) => {
      pruneContinuations()

      const decoded = decodeCursor(cursorValue)
      if (!decoded || decoded.v !== 2 || decoded.q !== qkey || !decoded.sid) return createContinuation(qkey)

      const continuation = continuationStore.get(decoded.sid)
      if (!continuation || continuation.qkey !== qkey) return createContinuation(qkey)

      continuation.ts = Date.now()
      return { id: decoded.sid, continuation }
    }

    try {
      const q = String(inquiry ?? '').trim()
      const usersReady = Array.isArray(this?.appConfig?.storage?.Users) && this.appConfig.storage.Users.length > 0

      if (!this.searchEngine || !usersReady) {
        callback?.({
          success: false,
          message: 'Search is still warming up. Please try again in a moment.'
        })
        return
      }

      // bias preset
      const biasPreset = sanitize(bias, ['balanced', 'fresh', 'exploratory'], 'balanced')

      // user access level (-1 = no restriction)
      const userAccessLevel = socket?.locals?.references?.db?.userDocRef?.status?.access?.level ?? -1

      // unified filters for the SearchEngine
      const filters = {
        language: language ?? 'en',
        nsfwMode: nsfw ?? 'none',
        typeMode: type ?? 'all',
        ppvMode: ppv ?? 'mixed',
        access: (access === 'available')
          ? { mode: 'available', level: Number(userAccessLevel) }
          : { mode: 'all' },
        allowInvite: false
      }

      const searchNow = new PubSubClock_t().getDateTimeAsEpoch()
      const qkey = makeQKey(q, filters, biasPreset)
      const { id: continuationId, continuation } = resolveContinuation(cursor, qkey)
      const ranked = q === ''
        ? this.searchEngine.feedAll({ filters, biasPreset, now: searchNow })
        : this.searchEngine.searchAll(q, { filters, biasPreset, now: searchNow })

      const unseenRanked = ranked.filter(result => !continuation.seen.has(String(result.id)))
      const page = unseenRanked.slice(0, PAGE_LIMIT)

      const viewerUuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      const viewerFollowings = (this.appConfig.storage.Followings || [])
        .filter(following => normalizeSnowflakeId(following?.followerUuid) === viewerUuid)
      const followedUuidSet = new Set(viewerFollowings.map(following => normalizeSnowflakeId(following?.followedUuid)))
      const followingsStorage = this.appConfig.storage.Followings || []

      const enrichUserForFeed = (rawUser) => {
        const collapsed = collapseTrailingArrays(rawUser)
        const uid = normalizeSnowflakeId(collapsed?._id)
        const followers = followingsStorage.filter(f => normalizeSnowflakeId(f?.followedUuid) === uid).length
        const following = followingsStorage.filter(f => normalizeSnowflakeId(f?.followerUuid) === uid).length
        const feedViewerFollowing = Boolean(viewerUuid && uid && viewerUuid !== uid && followedUuidSet.has(uid))
        return {
          ...collapsed,
          feedSocialCounts: { followers, following },
          feedViewerFollowing
        }
      }

      // optional user profiles for @handle queries (all distinct handles in the query string)
      const parsed = this.searchEngine._parseQuery(q)
      const retUsers = parsed.scopes
        .map(h => this.searchEngine.getUserProfile('@' + h))
        .filter(Boolean)
        .map(enrichUserForFeed)

      if (page.length === 0) {
        callback?.({ success: true, results: { users: retUsers, content: [] }, cursor: null, hasMore: false })
        return
      }

      for (const entry of page) continuation.seen.add(String(entry.id))
      continuation.ts = Date.now()

      const hasMore = unseenRanked.length > PAGE_LIMIT
      if (!hasMore) continuationStore.delete(continuationId)
      const nextCursor = hasMore ? encodeCursor(continuationId, qkey) : null
      const viewerEngagements = (this.appConfig.storage.Engagements || [])
        .filter(engagement => normalizeSnowflakeId(engagement?.uuid) === viewerUuid)
      const likedCuidSet = new Set(
        viewerEngagements
          .filter(engagement => engagement?.type === 'like')
          .map(engagement => normalizeSnowflakeId(engagement?.cuid))
      )
      const dislikedCuidSet = new Set(
        viewerEngagements
          .filter(engagement => engagement?.type === 'dislike')
          .map(engagement => normalizeSnowflakeId(engagement?.cuid))
      )

      const storageUsers = this.appConfig.storage.Users || []
      // Same “last element wins” collapse as elsewhere (versioned username / avatar / colors arrays).
      const latestLeaf = collapseTrailingArrays
      const usersById = new Map(
        storageUsers
          .map(u => {
            const id = normalizeSnowflakeId(u?._id)
            return id ? [id, latestLeaf(u)] : null
          })
          .filter(Boolean)
      )

      const enrichFeedPosterFromUserDoc = (content) => {
        const basePoster = content.meta?.poster
        const posterUuid = normalizeSnowflakeId(basePoster?.uuid)
        if (!posterUuid) return basePoster
        const userDoc = usersById.get(posterUuid)
        if (!userDoc) return basePoster
        const avatarLeaf = latestLeaf(userDoc.media?.avatar)
        const colorsLeaf = latestLeaf(userDoc.media?.colors)
        const usernameLeaf = latestLeaf(userDoc.identifier?.username)
        const usernameStr = typeof usernameLeaf === 'string'
          ? usernameLeaf
          : (usernameLeaf?.content ?? '')
        const avatarCdnPath = typeof avatarLeaf?.cdnPath === 'string' ? avatarLeaf.cdnPath : ''

        // Public poster surface only (avoid full User.identifier / User.media: history arrays,
        // banner, internal suid/dateEpoch leaves, etc.)
        return {
          ...basePoster,
          uuid: basePoster.uuid,
          suid: basePoster.suid,
          identifier: {
            username: { content: usernameStr }
          },
          media: {
            ...(avatarCdnPath ? { avatar: { cdnPath: avatarCdnPath } } : {}),
            ...(colorsLeaf ? {
              colors: {
                primaryColorHex: colorsLeaf.primaryColorHex,
                secondaryColorHex: colorsLeaf.secondaryColorHex,
                nameColorHex: colorsLeaf.nameColorHex
              }
            } : {})
          },
          ...(avatarCdnPath ? { avatar: { cdnPath: avatarCdnPath } } : {}),
          username: usernameStr,
          ...(avatarCdnPath ? { primaryImagePath: avatarCdnPath } : {})
        }
      }

      const retContent = page.map(({ doc }) => {
        const content = collapseTrailingArrays(doc)
        const cuid = normalizeSnowflakeId(content?._id)
        const posterUuid = normalizeSnowflakeId(content?.meta?.poster?.uuid)
        const poster = enrichFeedPosterFromUserDoc(content)
        return {
          ...content,
          meta: {
            ...content.meta,
            poster
          },
          viewerEngagement: {
            liked: likedCuidSet.has(cuid),
            disliked: dislikedCuidSet.has(cuid),
            followingPoster: posterUuid === viewerUuid || followedUuidSet.has(posterUuid)
          }
        }
      })

      callback?.({
        success: true,
        results: { users: retUsers, content: retContent },
        cursor: nextCursor,
        hasMore
      })
    } catch (_err) {
      callback?.({
        success: false,
        message: 'Search failed. Please try again later.'
      })
    }
  }

  // handle_FetchSuggestions
  /**
   * Fetches user suggestions with prefix filtering
   *
   * Retrieves suggestions from local storage filtered by prefix match on suggestion content.
   * Used for autocomplete or suggestion search functionality.
   *
   * Socket Event: `fetch#suggestions`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Fetch request data
   * @param {string} [data.prefix] - Prefix to filter suggestions by (default: '')
   * @param {number} [data.limit] - Maximum number of results (default: 6)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Suggestions
   *
   * @throws {callback} { success: false, message: string } - Error occurred
   * @throws {callback} { success: true, data: Array } - Success
   *
   * @note
   * - Filters suggestions by content prefix match (case-insensitive)
   * - Returns up to limit suggestions
   * - Returns empty array if no matches found
   */
  async handle_FetchSuggestions(socket, data, callback) {
    const { prefix = '', limit = 6 } = data ?? {}
    try {
      if (!this.searchEngine || !Array.isArray(this?.appConfig?.storage?.Users) || this.appConfig.storage.Users.length === 0) {
        callback?.({ success: false, message: 'Suggestions are temporarily unavailable.' })
        return
      }
      const suggestions = this.searchEngine.suggest(prefix, {
        limit,
        now: new PubSubClock_t().getDateTimeAsEpoch()
      })
      callback?.({ success: true, suggestions })
    } catch (_err) {
      callback?.({ success: false, message: 'Suggestions are temporarily unavailable.' })
    }
  }

  /**
   * Fetches filtered transaction data for the authenticated user
   *
   * Retrieves transaction documents for the authenticated user from local storage.
   * Decrypts gift codes and formats transaction data for client display.
   *
   * Socket Event: `fetch#transactions`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Users
   * - Makes HTTP requests to: Crypto node (AES decryption for gift codes)
   *
   * @throws {callback} { success: false, message: string } - Error occurred or user not found
   * @throws {callback} { success: true, data: Array } - Success
   *
   * @note
   * - Only returns transactions for the authenticated user
   * - Decrypts gift codes from secured.transactions.access.gifts
   * - Formats transaction data for client consumption
   * - Returns empty array if user has no transactions
   */
  async handle_FilteredTransactionDataFetch(socket, callback)
  {
    const _id = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    // Helpers
    const fetchTransactionsDoc = async () => {
      const {
        API_MS_SECURE_KEY,
        API_PROTO,
        API_MDBIN_ADDR,
        API_MDBIN_PORT
      } = process.env

      const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const REQ_BODY = {
        findType: 'id',
        queryDepth: 'secured-transactions_only',
        filterBy: { _id }
      }
      const REQ_HDRS = {
        headers: {
          'ms-secure-key': API_MS_SECURE_KEY,
          context: 'user'
        }
      }

      try {
        // fetch transactions
        const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
        const { transactions } = res?.data?.['PubSub Response']?.payload?.at(0)?.secured
        // log
        LogInfo('Session', 'Session_Socketware_t.js', `Successfully fetched transactions for _id: ${_id}`)
        // return it
        return transactions
      } catch (_err) {
        LogErr('Session', 'Session_Socketware_t.js', `Failed to fetch transactions for user _id: ${_id}`)
        return undefined
      }
    }
    const decryptViaCrypto = async (codes) => {
      const {
        API_MS_SECURE_KEY,
        API_PROTO,
        API_CRYPTO_ADDR,
        API_CRYPTO_PORT
      } = process.env

      const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
      const REQ_BODY = { array: codes }
      const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes' } }

      try {
        // fetch transactions
        const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
        const { payload } = res?.data?.['PubSub Response']
        // log
        LogInfo('Session', 'Session_Socketware_t.js', `Successfully decrypted gift-codes for _id: ${_id}`)
        // return it
        return payload
      } catch (_err) {
        LogErr('Session', 'Session_Socketware_t.js', `Failed to decrypt gift-codes for user _id: ${_id}`)
        return undefined
      }
    }

    // Updating the transactions doc
    const decryptGiftCodes = async (transactions) => {
      if (!transactions?.access?.gifts?.length) return transactions

      const targets = []
      for (const g of transactions.access.gifts) {
        for (const c of g.content.generated_access_codes || []) {
          if (c?.encrypted) targets.push(c)
        }
      }
      if (!targets.length) return transactions

      const ciphertexts = targets.map(t => t.encrypted)
      const plaintexts = await decryptViaCrypto(ciphertexts)

      for (let i = 0; i < targets.length; i++) {
        const obj = targets[i]
        delete obj.encrypted
        delete obj.hashed
        obj.code = plaintexts[i]
      }

      return transactions
    }

    // Fetch transactions - parse and process
    let transactions = await fetchTransactionsDoc()         // raw data fetch
    transactions     = await decryptGiftCodes(transactions) // overwrite - removes purged, adds decrypted

    // Provide the information back to the user
    callback && callback({ success: true, message: 'Successfully fetched transactions.', data: transactions})
  }

  /**
   * Fetches filtered MFA (Multi-Factor Authentication) data for the authenticated user
   *
   * Retrieves MFA configuration and status for the authenticated user from local storage.
   * Returns MFA method, enrollment status, and related metadata.
   *
   * Socket Event: `fetch#mfa`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Users
   *
   * @throws {callback} { success: false, message: string } - Error occurred or user not found
   * @throws {callback} { success: true, data: Object } - Success
   *
   * @note
   * - Only returns MFA data for the authenticated user
   * - Returns MFA method (TOTP, email, etc.), enrollment status, and metadata
   * - Returns null/empty if user has no MFA configured
   */
  async handle_FilteredMFADataFetch(socket, callback)
  {
    const _id = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    if (!_id) {
      callback && callback({ success: false, message: 'User authentication required.' })
      return
    }

    // Fetch MFA data from MDBIN
    const fetchMFADoc = async () => {
      const {
        API_MS_SECURE_KEY,
        API_PROTO,
        API_MDBIN_ADDR,
        API_MDBIN_PORT
      } = process.env

      const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const REQ_BODY = {
        findType: 'id',
        queryDepth: 'secured',
        filterBy: { _id }
      }
      const REQ_HDRS = {
        headers: {
          'ms-secure-key': API_MS_SECURE_KEY,
          context: 'user'
        }
      }

      try {
        const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
        const securedDoc = res?.data?.['PubSub Response']?.payload?.at(0)
        const mfaData = securedDoc?.secured?.multiFactorAuthentication

        // Extract MFA status
        const mfaStatus = {
          is2faTotpEnabled: !!mfaData?.timeBasedOneTimePassword?.enabled,
          is2faEmailEnabled: !!mfaData?.email?.enabled
        }

        LogInfo('Session', 'Session_Socketware_t.js', `Successfully fetched MFA status for _id: ${_id}`)
        return mfaStatus
      } catch (_err) {
        LogErr('Session', 'Session_Socketware_t.js', `Failed to fetch MFA status for user _id: ${_id}`, err)
        return undefined
      }
    }

    // Fetch MFA status
    const mfaStatus = await fetchMFADoc()

    if (!mfaStatus) {
      callback && callback({ success: false, message: 'Failed to fetch MFA status.' })
      return
    }

    // Provide the information back to the user
    callback && callback({ success: true, message: 'Successfully fetched MFA status.', data: mfaStatus })
  }

  // Helper: enforce verified email and 2FA for sensitive flows
  async #preventInvalidEmailAnd2FAStatus (socket, callback) {
    const _id = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    if (!_id) {
      callback && callback({ success: false, message: 'User authentication required.' })
      return false
    }

    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
    const REQ_BODY = {
      findType: 'id',
      queryDepth: 'secured',
      filterBy: { _id }
    }
    const REQ_HDRS = {
      headers: {
        'ms-secure-key': API_MS_SECURE_KEY,
        context: 'user'
      }
    }

    try {
      const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
      const securedDoc = res?.data?.['PubSub Response']?.payload?.at(0)
      const isEmailVerified = !!securedDoc?.secured?.credentials?.email?.verified
      const isTwoFAEnabled = !!(
        securedDoc?.secured?.multiFactorAuthentication?.timeBasedOneTimePassword?.enabled
        || securedDoc?.secured?.multiFactorAuthentication?.email?.enabled
      )

      if (!isEmailVerified || !isTwoFAEnabled) {
        callback && callback({ success: false, message: 'Email verification and 2FA must be enabled before proceeding.' })
        return false
      }

      return true
    } catch (err) {
      LogErr('Session', 'Session_Socketware_t.js', `Failed to fetch secured auth status for user _id: ${_id}`, err)
      callback && callback({ success: false, message: 'Failed to confirm account security status.' })
      return false
    }
  }

  /**
   * Handles gift code redemption
   *
   * Validates and redeems access gift codes. Requires verified email and 2FA enrollment.
   * Validates code format, checks code existence and usage status, updates user access,
   * and marks code as consumed.
   *
   * Socket Event: `redeem#gift-code`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Gift code redemption data
   * @param {string} data.code - Gift code to redeem
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Users
   * - Makes HTTP requests to: Crypto node (SHA-256 hashing, AES decryption), MDBIN node (update endpoint)
   * - Writes to: MongoDB (User document access level, gift code consumed status)
   * - Triggers: handle_Sync() to update local storage
   *
   * @throws {callback} { success: false, message: string } - Validation failed or code invalid/used
   * @throws {callback} { success: true, message: string, data: Object } - Success
   *
   * @note
   * - Requires verified email and 2FA enrollment
   * - Validates code format: `<buyerIdB36>-<ouidB36>-<rand>`
   * - Hashes code with SHA-256 to find matching code in user's gift codes
   * - Decrypts code to verify format and extract order ID
   * - Updates user access level and expiration based on gift code tier
   * - Marks code as consumed with current timestamp and user UUID
   * - Prevents double redemption
   */
  async handle_GiftCodeRedemption(socket, data, callback)
  {
    // Require verified email and 2FA before any redemption action
    if (!await this.#preventInvalidEmailAnd2FAStatus(socket, callback)) return

    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_CRYPTO_ADDR,
      API_CRYPTO_PORT
    } = process.env

    // validate input
    const code = String(data?.code || '').trim()
    if (!code) { return callback && callback({ success: false, message: 'No code provided.' }) }

    // resolve redeemer
    const redeemerUuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    if (!redeemerUuid) { return callback && callback({ success: false, message: 'User not authenticated.' }) }

    // base URIs
    const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
    const MDBIN_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin`

    // parse prefix: buyerIdB36-ouidB36-rand (rand has no '-')
    const parts = code.split('-')
    const buyerIdB36 = parts[0] || ''
    const ouidB36    = parts[1] || ''

    // 1) hash via crypto (sha256) of full code (consistent with storage)
    let hashed
    try {
      const CRYPTO_REQ_BODY = { array: [code] }
      const CRYPTO_REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256' } }
      const cryptoRes = await axios.post(CRYPTO_URI, CRYPTO_REQ_BODY, CRYPTO_REQ_HDRS)
      ;[hashed] = cryptoRes?.data?.['PubSub Response']?.payload || []
    } catch (err) {
      LogErr('Session', 'Session_Socketware_t.js', 'Crypto hashing failed', err?.response?.data || err)
      return callback && callback({ success: false, message: 'Hashing service unavailable.' })
    }
    if (!hashed) { return callback && callback({ success: false, message: 'Hashing service unavailable.' }) }

    // 2) query MDBIN for the specific buyer (from prefix). fallback to hashed scan if prefix missing
    // helper: base36 → decimal string (BigInt-safe)
    const b36ToDecString = (s='') => {
      try {
        let acc = 0n
        const chars = String(s).toLowerCase()
        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i]
          const d = parseInt(ch, 36)
          if (Number.isNaN(d) || d < 0 || d >= 36) return null
          acc = acc * 36n + BigInt(d)
        }
        return acc.toString(10)
      } catch { return null }
    }

    let userDoc
    try {
      // Prefer targeted user fetch via buyerId (prefix) → single-id query; otherwise fallback to legacy hashed-code scan
      const MDBIN_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user' } }
      let MDBIN_RES

      // Optimized fetch via buyerId (prefix)
      if (buyerIdB36) {
        const buyerUuidDecimal = b36ToDecString(buyerIdB36)
        if (buyerUuidDecimal) {
          const MDBIN_Q_BDY_ID = {
            findType: 'id',
            queryDepth: 'secured-transactions_only',
            filterBy: { _id: buyerUuidDecimal }
          }
          MDBIN_RES = await axios.post(`${MDBIN_URI}/query`, MDBIN_Q_BDY_ID, MDBIN_HDRS)
        }
      }

      // Fallback to legacy hashed-code scan
      if (!MDBIN_RES) {
        const MDBIN_Q_BDY_SCAN = {
          findType: 'one',
          queryDepth: 'secured-transactions_only',
          filterBy: { 'secured.transactions.access.gifts.content.generated_access_codes.hashed': hashed }
        }
        MDBIN_RES = await axios.post(`${MDBIN_URI}/query`, MDBIN_Q_BDY_SCAN, MDBIN_HDRS)
      }

      userDoc = MDBIN_RES?.data?.['PubSub Response']?.payload?.[0]
    } catch (err) {
      LogErr('Session', 'Session_Socketware_t.js', 'MDBIN query failed', err?.response?.data || err)
      return callback && callback({ success: false, message: 'Lookup failed. Try again later.' })
    }
    if (!userDoc) { return callback && callback({ success: false, message: 'Code not found.' }) }

    // find the specific gift entry + code row
    const gifts = userDoc?.secured?.transactions?.access?.gifts || []
    let giftRow = null
    let codeRow = null
    for (const g of gifts) {
      if (ouidB36) {
        const ouidDec = b36ToDecString(ouidB36)
        if (ouidDec && String(g?.ouid) !== String(ouidDec)) { continue }
      }
      for (const c of (g?.content?.generated_access_codes || [])) {
        if (c?.hashed === hashed) { giftRow = g; codeRow = c; break }
      }
      if (giftRow) break
    }
    if (!giftRow || !codeRow) { return callback && callback({ success: false, message: 'Invalid code.' }) }
    if (giftRow?.pubsub?.status && giftRow.pubsub.status !== 'paid') {
      return callback && callback({ success: false, message: 'Gift is not available for redemption yet.' })
    }
    if (codeRow?.consumed_by) { return callback && callback({ success: false, message: 'Code already redeemed.' }) }

    const buyerUuid = normalizeSnowflakeId(userDoc?._id)
    const targetLevel = Number(codeRow?.level ?? -1)
    if (!Number.isFinite(targetLevel) || targetLevel < 0) { return callback && callback({ success: false, message: 'Malformed code.' }) }

    // compute destination level (non-decreasing)
    const currentLevel = Number(socket?.locals?.references?.db?.userDocRef?.status?.access?.level ?? -1)
    if (Number.isFinite(currentLevel) && currentLevel >= targetLevel) {
      return callback && callback({ success: false, message: 'User has, or is higher than, redeemed tier. Cannot redeem.' })
    }
    const newLevel = Math.max(currentLevel, targetLevel)

    // compute expiration epoch (true calendar month) in custom epoch units (mirror PayIn approach)
    const oneMonthFromNowEpoch = (() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.getTime() })()
    const API_META_EPOCH_NUM = Number(process.env.API_META_EPOCH || 0)
    const exp = oneMonthFromNowEpoch - API_META_EPOCH_NUM

    // determine watchSeconds increments based on the pass quality allocation
    const watchSecondsIncrementByQuality = getWatchSecondsIncrementByQuality(newLevel)
    const watchSecondsInc = Object.fromEntries(
      Object.entries(watchSecondsIncrementByQuality)
        .map(([qualityKey, secsToAdd]) => [`status.balances.watchSeconds.${qualityKey}`, secsToAdd])
    )

    // 3) perform MDBIN update(s) in bulk (transaction)
    try {
      const ops = [
        {
          model: 'User',
          op: 'updateOne',
          filter: { _id: buyerUuid },
          update: {
            $set: {
              'secured.transactions.access.gifts.$[g].content.generated_access_codes.$[c].consumed_by': redeemerUuid
            }
          },
          options: {
            arrayFilters: [
              { 'g.ouid': String(giftRow?.ouid || '') },
              { 'c.hashed': hashed, 'c.consumed_by': null }
            ]
          }
        },
        {
          model: 'User',
          op: 'updateOne',
          filter: { _id: redeemerUuid },
          update: { $set: {
            'status.access.level': newLevel,
            'status.access.expirationEpoch': exp,
            'status.access.orderNumber': 'n/a',
            'status.access.source': 'gift',
            'status.access.reason': 'set',
            'status.access.ref.checkout_session_id': null,
            'status.access.ref.payment_intent_id': null,
            'status.access.changed_at': new Date(),
            'status.access.changed_by': redeemerUuid
          }, ...(Object.keys(watchSecondsInc).length ? { $inc: watchSecondsInc } : {}) }
        }
      ]
      const ures = await axios.post(`${MDBIN_URI}/update-bulk`, { ops }, { headers: { 'ms-secure-key': API_MS_SECURE_KEY } })
      const ok = ures?.data?.['PubSub Response']?.header?.code === 200
      if (!ok) { return callback && callback({ success: false, message: 'Failed to apply code.' }) }
    } catch (err) {
      LogErr('Session', 'Session_Socketware_t.js', 'MDBIN update failed', err?.response?.data || err)
      return callback && callback({ success: false, message: 'Failed to apply code.' })
    }

    // sync redeemer doc in session storage and notify
    await this.handle_Sync('user', { _id: redeemerUuid })
    callback && callback({ success: true, message: 'Gift redeemed! Access updated.' })
  }

  /**
   * Handles Stripe-based content purchases
   *
   * Initiates Stripe checkout session for content purchases (bit bundles, access gifts).
   * Requires verified email and 2FA enrollment. Forwards purchase request to PayIn node.
   *
   * Socket Event: `purchase#content:stripe`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Purchase request data
   * @param {string} data.action - Purchase action (bit_bundle_*, *_gift, etc.)
   * @param {number} [data.qty] - Quantity for purchase (default: 1)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Users
   * - Makes HTTP requests to: PayIn node (stripe/purchase endpoint)
   *
   * @throws {callback} { success: false, message: string } - Validation failed or purchase failed
   * @throws {callback} { success: true, url: string } - Success (returns Stripe checkout URL)
   *
   * @note
   * - Requires verified email and 2FA enrollment
   * - Validates action against supported Stripe price IDs
   * - Forwards request to PayIn node which creates Stripe checkout session
   * - Returns Stripe checkout URL for client redirect
   * - Purchase completion handled via webhook (PayIn node)
   */
  async handle_StripePurchaseContent(socket, data, callback)
  {
    // Require verified email and 2FA before initiating Stripe purchases
    if (!await this.#preventInvalidEmailAnd2FAStatus(socket, callback)) return

    const { action } = data

    // Used to confirm access-level has not expired
    const isAccessExpiredCheck = (doc) => {
      // Retrieve PubSub time structure
      const pubsubClock = new PubSubClock_t(this.appConfig)

      // Retrieve necessary vars
      const accessEpoch = doc?.status?.access?.expirationEpoch
      const accessExp   = normalizeSnowflakeId(accessEpoch, 'number')
      const currentTime = pubsubClock.getDateTimeAsEpoch()

      // -1 expiration means indefinite
      if (accessExp === -1)
      { return false }

      // Calculate the expiration against current time.
      // If accessExp is behind current time - it is expired. (represented as <= 0)
      const epochTimeRemaining = accessExp - currentTime
      const isExpired = epochTimeRemaining <= 0

      // Return result
      return isExpired
    }

    // NOTE: only used for self-subscription
    const isValidTransition = (action, currentAccess) => {
      const actionToAnticipatedTier = () => {
        switch (action) {
        case 'tier-1_subs': return 0; case 'tier-2_subs': return 1
        case 'tier-3_subs': return 2; case 'tier-4_subs': return 3
        case 'tier-5_subs': return 4; case 'tier-6_subs': return 5
        case 'tier-2_ads_subs': return 1; case 'tier-3_ads_subs': return 2
        case 'tier-4_ads_subs': return 3; case 'tier-5_ads_subs': return 4
        case 'tier-6_ads_subs': return 5
        }
      }
      const detereminedDestination = actionToAnticipatedTier(action)
      const isValid = currentAccess < detereminedDestination
      return isValid
    }

    // Fetch necessary information for Pay communication
    const { uuid, suid } = socket?.locals?.authentication?.ajwtData?.ids
    let current_access = socket?.locals?.references?.db?.userDocRef?.status?.access?.level
    const isAccessExpired = isAccessExpiredCheck(socket?.locals?.references?.db?.userDocRef)

    // If previous expiration expired - just default the current_access to -1 (guest to the app)
    if (isAccessExpired) {current_access = -1}

    // Preventing invalid transition given users current subscription if subscription action
    const isSubscriptionAction = action.endsWith('_subs')
    const isNotValidTransition = !isValidTransition(action, current_access)
    if (isSubscriptionAction && isNotValidTransition) {
      LogErr('Session', 'Session_Socketware_t.js', 'Invalid action/transition provided.', { isSubscriptionAction, isNotValidTransition })
      callback && callback({ success: false, message: 'Invalid action/transition provided.' })
      return
    }

    // Get ENVs
    const { API_MS_SECURE_KEY, API_PAYIN_ADDR, API_PAYIN_PORT, API_PROTO } = process.env
    // Prepping request
    const REQ_URI  = `${API_PROTO}://${API_PAYIN_ADDR}:${API_PAYIN_PORT}/api/v1/payin/stripe/purchase`
    const REQ_BODY = { ids: { uuid, suid }, action }
    const REQ_HDR  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

    // Communicating out the requst
    try {
      // Perform request to PAY node
      const res            = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
      const res_stripe_url = res?.data['PubSub Response']?.body?.url

      // Making sure url returned is valid to complete the transaction
      if (!res_stripe_url)
      {
        LogErr(this.appConfig.meta.name, __filename, 'Something went wrong with Stripe communication.', res)
        throw 'Something went wrong with Stripe communication.'
      }

      // Log status
      LogInfo(this.appConfig.meta.name, __filename, 'Successfully communicated with Stripe for access upgrade. Transaction URL generated:', res_stripe_url)

      // Communicate back the stripe url
      callback && callback({ success: true, message: 'Stripe transaction initiated!', data: res_stripe_url })
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'Error:', err)
      const message = err?.response?.data?.['PubSub Response']?.header?.message || err?.message || String(err)
      callback && callback({ success: false, message })
    }
  }

  /**
   * Socket Event: `cancel#purchase:stripe`
   *
   * Releases the caller's currently pending Stripe checkout after a cancel/back navigation
   * from Stripe so a new checkout can start immediately.
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} _data - Unused payload
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   */
  async handle_StripeCancelPendingPurchase (socket, _data, callback)
  {
    const { uuid, suid } = socket?.locals?.authentication?.ajwtData?.ids || {}
    if (!uuid || !suid) {
      callback && callback({ success: false, message: 'Unable to identify the active user.' })
      return
    }

    const { API_MS_SECURE_KEY, API_PAYIN_ADDR, API_PAYIN_PORT, API_PROTO } = process.env
    const REQ_URI  = `${API_PROTO}://${API_PAYIN_ADDR}:${API_PAYIN_PORT}/api/v1/payin/stripe/cancel-pending`
    const REQ_BODY = { ids: { uuid, suid } }
    const REQ_HDR  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

    try {
      const res = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
      const body = res?.data?.['PubSub Response']?.body || {}
      callback && callback({ success: true, ...body })
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'handle_StripeCancelPendingPurchase error:', err)
      const message = err?.response?.data?.['PubSub Response']?.header?.message
        || err?.response?.data?.['PubSub Response']?.err
        || err?.message
        || 'Failed to cancel the pending Stripe checkout.'
      callback && callback({ success: false, message })
    }
  }

  /**
   * Socket Event: `manage#subscription:stripe`
   *
   * Creates a Stripe Billing Portal session so the authenticated user can manage their
   * active subscription (cancel, update payment method, view invoices) in Stripe's hosted UI.
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} _data - Unused payload
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication
   * - Makes HTTP requests to: PayIn node (stripe/billing-portal endpoint)
   *
   * @throws {callback} { success: false, message: string } - Auth check failed or portal creation failed
   * @throws {callback} { success: true, data: string }    - Portal URL
   */
  async handle_StripeManageSubscription (socket, _data, callback)
  {
    if (!await this.#preventInvalidEmailAnd2FAStatus(socket, callback)) return

    const { uuid, suid } = socket?.locals?.authentication?.ajwtData?.ids
    const { API_MS_SECURE_KEY, API_PAYIN_ADDR, API_PAYIN_PORT, API_PROTO } = process.env

    const REQ_URI  = `${API_PROTO}://${API_PAYIN_ADDR}:${API_PAYIN_PORT}/api/v1/payin/stripe/billing-portal`
    const REQ_BODY = { ids: { uuid, suid } }
    const REQ_HDR  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }

    try {
      const res         = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
      const portal_url  = res?.data?.['PubSub Response']?.body?.url

      if (!portal_url) {
        LogErr(this.appConfig.meta.name, __filename, 'handle_StripeManageSubscription: no portal URL returned', res?.data)
        callback && callback({ success: false, message: 'Failed to open subscription management. Please try again.' })
        return
      }

      callback && callback({ success: true, data: portal_url })
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'handle_StripeManageSubscription error:', err)
      const message = err?.response?.data?.['PubSub Response']?.err || err?.message || 'No active subscription found.'
      callback && callback({ success: false, message })
    }
  }

  /**
   * Removes the browser socket from its active Session content room
   *
   * @param {Object} socket
   * @param {Function} callback
   *
   * @returns {void}
   */
  handle_LeaveContent(socket, callback = ()=>{})
  {
    const contentId = normalizeSnowflakeId(socket?.locals?.references?.session?.contentId)

    if (contentId) {
      socket.leave(contentId)
    }

    if (socket?.locals?.references?.session) {
      socket.locals.references.session = undefined
    }

    callback && callback({ success: true, message: 'Left Session content room.' })
  }

  /**
   * Join Content Coordinator
   *
   * Gatekeeper for content joins. Coordinates disconnects and sets readiness flags
   * across Chat/Stream nodes before allowing client to join directly.
   *
   * Socket Event: `join#content`
   */
  async handle_JoinContent(socket, data, callback)
  {
    const contentId = normalizeSnowflakeId(data?.contentId)
    const userId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const flagData = { contentId, expiresAt: Date.now() + 30000 }

    // Helper functions
    const emitWithAck = (room, event, data) => {
      return new Promise((resolve, reject) => {
        this.io
          .timeout(5000)
          .to(room)
          .emit(event, data, (err, res) => {
            if (err) return reject(new Error(`${room} ${event} timeout`))
            if (!Array.isArray(res) || res.length === 0) return reject(new Error(`${room} ${event} failed`))
            const anySuccess = res.some(r => r?.success)
            return anySuccess ? resolve(res) : reject(new Error(`${room} ${event} failed`))
          })
      })
    }

    const broadcastForceLeaveUserAndSetJoinReadiness = (userId, flagData) => {
      const payload = { userId, flagData }

      return Promise.all([
        emitWithAck('pubsub:chat', 'force-leave#user', payload),
        emitWithAck('pubsub:stream', 'force-leave#user', payload)
      ])
    }

    try {
      // 1. Validate content exists and user has access
      const contentRef = this.appConfig.storage.Content.find(c => normalizeSnowflakeId(c._id) === normalizeSnowflakeId(contentId))
      if (!contentRef) throw new Error('Content not found')

      const { isAvail: hasAccess } = this.middleware.isUserPermissableCheck(socket, contentRef)
      if (!hasAccess) throw new Error('Access denied')

      // 2. Force-leave existing node sessions and set next-join readiness atomically per node
      await broadcastForceLeaveUserAndSetJoinReadiness(userId, flagData)

      // 3. Ensure only one content (room) is joined at a time
      const previousContentId = normalizeSnowflakeId(socket?.locals?.references?.session?.contentId)
      if (previousContentId && previousContentId !== contentId) {
        socket.leave(previousContentId)
      }
      socket.join(contentId)

      // 4. Track join in socket locals
      socket.locals.references.session = { contentId, joinedAt: Date.now() }

      // 5. Notify any prior browser sessions for this user to self-eject
      socket
        .to(`user_id:${userId}`)
        .emit('device-switch', {
          reason: 'Content session moved to another device',
          contentId,
          userId
        })

      callback && callback({ success: true, message: 'Ready to join Chat and Stream nodes' })

    } catch (error) {
      callback({ success: false, message: error.message })
    }
  }


  /**
   * Handles PubSub internal content purchases (bit-based)
   *
   * Processes internal content purchases using user's bit balance. Requires verified email
   * and 2FA enrollment. Validates bit balance, deducts bits, and updates user access/content.
   *
   * Socket Event: `purchase#content:pubsub`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Purchase request data
   * @param {string} data.action - Purchase action (access tier subscription, etc.)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.authentication, this.appConfig.storage.Users
   * - Makes HTTP requests to: Crypto node (snowflake ID, access-keys, encryption), MDBIN node (update endpoint)
   * - Writes to: MongoDB (User document: access level, bit balance, transactions)
   * - Triggers: handle_Sync() to update local storage
   *
   * @throws {callback} { success: false, message: string } - Validation failed or insufficient bits
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Requires verified email and 2FA enrollment
   * - Validates user has sufficient bit balance for purchase
   * - Deducts bits from user balance
   * - Updates user access level and expiration for subscription purchases
   * - Creates transaction record in user's secured.transactions
   * - For access gifts: generates gift codes (hashed and encrypted)
   */
  async handle_PubSubPurchaseContent(socket, data, callback)
  {
    // Require verified email and 2FA before internal content purchases
    if (!await this.#preventInvalidEmailAnd2FAStatus(socket, callback)) return

    const {
      API_MS_SECURE_KEY,
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_CRYPTO_ADDR,
      API_CRYPTO_PORT
    } = process.env

    // content_unlock:<cuid> (bit transfer)
    const { action: actionString } = data
    const [action, cuid] = actionString?.split(':')

    if (actionString === 'standard_ads') {
      const { userDocRef } = socket?.locals?.references?.db || {}
      const buyerUuid = normalizeSnowflakeId(userDocRef?._id)
      const currentAccess = userDocRef?.status?.access?.level

      if (!userDocRef || !buyerUuid) {
        callback && callback({ success: false, message: 'Could not find user.' })
        return
      }

      if (currentAccess > 0) {
        callback && callback({ success: false, message: 'Standard Ad Support cannot replace an active higher pass.' })
        return
      }

      const API_META_EPOCH_NUM = Number(process.env.API_META_EPOCH || 0)
      const oneMonthFromNowEpoch = (() => {
        const customEpochDate = new Date()
        customEpochDate.setMonth(customEpochDate.getMonth() + 1)
        return customEpochDate.getTime()
      })()
      const exp = oneMonthFromNowEpoch - API_META_EPOCH_NUM
      const watchSecondsInc = Object.fromEntries(
        Object.entries(getWatchSecondsIncrementByQuality(0))
          .map(([qualityKey, secsToAdd]) => [`status.balances.watchSeconds.${qualityKey}`, secsToAdd])
      )

      try {
        await axios.post(
          `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`,
          {
            ops: [{
              model: 'User',
              op: 'updateOne',
              filter: { _id: buyerUuid },
              update: {
                $set: {
                  'status.access.level': 0,
                  'status.access.expirationEpoch': exp,
                  'status.access.orderNumber': `standard_ads:${buyerUuid}:${Date.now()}`,
                  'status.access.source': 'system',
                  'status.access.reason': 'set',
                  'status.access.ref.checkout_session_id': null,
                  'status.access.ref.payment_intent_id': null,
                  'status.access.adSupport.enabled': true,
                  'status.access.adSupport.lockedUntilEpoch': exp,
                  'status.access.changed_at': new Date(),
                  'status.access.changed_by': buyerUuid
                },
                ...(Object.keys(watchSecondsInc).length ? { $inc: watchSecondsInc } : {})
              }
            }]
          },
          { headers: { 'ms-secure-key': API_MS_SECURE_KEY } }
        )
      } catch (err) {
        LogErr('Session', 'Session_Socketware_t.js', 'Failed to enable Standard Ad Support.', err?.response?.data || err?.message || err)
        callback && callback({ success: false, message: 'Unable to enable Standard Ad Support. Please try again later.' })
        return
      }

      await this.handle_Sync('user', { _id: buyerUuid })
      callback && callback({ success: true, message: 'Standard Pass enabled with Ad Support.' })
      return
    }

    // ensure valid request
    if (action !== 'content_unlock' || typeof cuid !== 'string') {
      callback && callback({ success: false, message: 'Invalid request.' })
      return
    }

    // useful refs
    const contentRef = this?.appConfig?.storage?.Content?.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(cuid))
    const { userDocRef } = socket?.locals?.references?.db

    // preventing invalid refs
    if (!userDocRef) {
      callback && callback({ success: false, message: 'Could not find user.' })
      LogErr('Session', 'Session_Socketware_t.js', 'Could not locate specified user within local node storage. Rejecting request. UUID:', normalizeSnowflakeId(userDocRef?._id))
      return
    }
    if (!contentRef) {
      callback && callback({ success: false, message: 'Could not find the Content.' })
      LogErr('Session', 'Session_Socketware_t.js', 'Could not locate specified content within local node storage. Rejecting request. CUID:', normalizeSnowflakeId(cuid))
      return
    }

    // parsing ppv info
    const { enabled=undefined, cost=undefined } = contentRef?.preferences?.at(0)?.content?.monetization?.payPerView

    // dont process if ppv not enabled
    if (!enabled) {
      LogErr('Session', 'Session_Socketware_t.js', `User (${normalizeSnowflakeId(userDocRef?._id)}) attempted to order something that doesn't have PPV enabled... ???`)
      callback && callback({ success: false, message: 'This content does not require an order to access!' })
      return
    }

    // all conditions have been checked - ready to exchange bits
    const hostUuid   = normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)
    const buyerUuid  = normalizeSnowflakeId(userDocRef._id)
    const contentUid = normalizeSnowflakeId(contentRef._id)

    // preventing self purchase
    if (hostUuid === buyerUuid) {
      callback && callback({ success: false, message: 'You cannot purchase your own content.' })
      LogErr('Session', 'Session_Socketwaret.js', `User (${normalizeSnowflakeId(hostUuid)}) attempted to purchase their own content.`)
      return
    }

    // fetch bit info
    const currentUserBits   = userDocRef?.status?.balances?.bits
    const hasEnoughCurrency = currentUserBits >= cost
    // prevent not-enough bits condition
    if (!hasEnoughCurrency) {
      LogErr('Session', 'Session_Socketware_t.js', `User (${normalizeSnowflakeId(userDocRef?._id)}) does not have enough bits to complete the order.`)
      callback && callback({ success: false, message: 'You do not have enough Bits for this order!' })
      return
    }

    // final check - prevent ordering the same thing twice (repurpose other funcs for data fetch)
    const transactions = await new Promise(r => this.handle_FilteredTransactionDataFetch(socket, res => r(res?.data)))
    const trxRef = transactions?.content?.find(trx => normalizeSnowflakeId(trx?.content?.ids?.content) === normalizeSnowflakeId(cuid))
    // prevent ref already present
    if (trxRef) {
      callback && callback({ success: false, message: 'Content was already ordered and cannot be ordered again!' })
      LogErr('Session', 'Session_Socketwaret.js', 'Content was already ordered and cannot be ordered again!')
      return
    }

    // db helper func
    async function sendUpdatesToMdbin() {
      const orderId = await (async () => {
        const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
        const REQ_BDY = undefined
        const REQ_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'snowflake' } }
        try {
          const stat = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
          const snowflake = stat.data['PubSub Response']?.payload?.snowflake
          LogInfo('Session', 'Session_APIware_t.js', `Snowflake generation via crypto complete: ${snowflake}`)
          return snowflake
        } catch (_err) {
          LogErr('Session', 'Session_APIware_t.js', 'Snowflake generation via crypto failed.')
          return undefined
        }
      })()

      try {
        const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
        const REQ_BDY = {
          ops: [
            { // buyer update
              model: 'User',
              op: 'updateOne',
              filter: { _id: buyerUuid },
              update: {
                $inc: { 'status.balances.bits': -Number(cost) },
                $push: {
                  'secured.transactions.content': {
                    $each: [
                      {
                        ouid: orderId,
                        content: {
                          ids: {
                            content: contentUid,
                            host:    hostUuid,
                            buyer:   buyerUuid
                          },
                          role: 'buyer'
                        },
                        pubsub: {
                          created_at: new Date(),
                          action: 'content_purchased',
                          amount_bits: Number(cost),
                          status: 'completed',
                          currency: 'bits'
                        }
                      }
                    ],
                    $slice: -10000 // keep array size at 10,000
                  }
                }
              }
            },
            { // host update
              model: 'User',
              op: 'updateOne',
              filter: { _id: hostUuid },
              update: {
                $inc: { 'status.balances.bits': cost },
                $push: {
                  'secured.transactions.content': {
                    $each: [
                      {
                        ouid: orderId,
                        content: {
                          ids: {
                            content:  contentUid,
                            host:  hostUuid,
                            buyer: buyerUuid
                          },
                          role: 'host'
                        },
                        pubsub: {
                          created_at: new Date(),
                          action: 'content_sold',
                          amount_bits: Number(cost),
                          status: 'completed',
                          currency: 'bits'
                        }
                      }
                    ],
                    $slice: -10000 // keep array size at 10,000
                  }
                }
              }
            }
          ]
        }
        const REQ_HDR = {
          headers: {
            context: 'suggestion',
            'ms-secure-key': API_MS_SECURE_KEY
          }
        }

        await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
        // const { status, message, code } = res.data?.['PubSub Response'].header
        return true
      } catch (err) {
        console.error('sendUpdateToMdbin failed:', err?.response?.data || err.message)
        return false
      }
    }

    // Update mdb docs (host/buyer)
    const updateStat = await sendUpdatesToMdbin()
    if (!updateStat) return // prevent further processing

    // fetch user docs for session local storage for client fetch
    await this.handle_Sync('user', { _id: hostUuid })
    await this.handle_Sync('user', { _id: buyerUuid })

    // all seems good - send update out
    callback && callback({ success: true, message: 'Order complete and Content unlocked! Enjoy!' })
  }

  /**
   * Handles Stripe transaction status updates from PayIn node
   *
   * Receives transaction completion/chargeback updates from PayIn node and updates
   * local user state accordingly. Handles purchase completion and chargeback scenarios.
   *
   * Socket Event: `feedback#pay:stripe` (internal - from PayIn node)
   *
   * @param {Object} socket - Socket.IO socket object (unused, event is broadcast)
   * @param {Object} data - Transaction update data
   * @param {Object} data.ids - User IDs (uuid, suid)
   * @param {string} data.action - Purchase action that was completed
   * @param {string} data.orderId - Order ID
   * @param {Object} [data.chargeback] - Chargeback information (if applicable)
   * @param {string} [data.chargeback.reason] - Chargeback reason
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Users
   * - Writes to: this.appConfig.storage.Users (updates access, transactions, bit balance)
   * - Triggers: handle_Sync() to update local storage and notify child nodes
   *
   * @note
   * - Called automatically by PayIn node upon transaction completion
   * - Updates user access level for subscription purchases
   * - Updates bit balance for bit bundle purchases
   * - Handles chargeback scenarios (reverses access/balance changes)
   * - Creates transaction records in user's secured.transactions
   */
  async handle_StripeTransactionStatusUpdate(socket, data)
  {
    const handlePurchaseCompletion = async () => {
      const client_uuid = data?.ids?.uuid
      this.handle_Sync('user', { _id: client_uuid }, async () => {
        LogInfo('Session', __filename, 'Updated user state on purchase completion; emitting ack')
        const io = this.appConfig.drivers.socket
        io.to(`user_id:${client_uuid}`).emit('purchase#content-ack', data)
      })
    }

    const handlePurchaseChargeback = async () => {
      const client_uuid = data?.ids?.uuid
      // use internal suspend path (no client socket, trusted internal)
      const SUS_REQ = {
        _id: client_uuid,
        permLevelToSet: -1,
        reasonKeys: ['chargeback'],
        otherMessage: data?.chargeback?.reason || 'chargeback'
      }
      try {
        this.MOD_handle_UpdatePermissions('user', socket, SUS_REQ)
      } catch (err) {
        LogErr('Session', __filename, 'Failed to process chargeback suspension', err)
      }
    }

    const isChargeback = Boolean(data?.chargeback)
    if (isChargeback) return handlePurchaseChargeback()
    return handlePurchaseCompletion()
  }

  /* ~~~ */

  // The below callback overrides are intented
  // for session to pass along the event to
  // connected client pubsub nodes for data
  // continuity.

  /**
   * Handles content creation synchronization
   *
   * Overrides parent method to handle content creation events from MDBIN node.
   * Updates local storage and notifies child nodes of new content.
   *
   * @param {Object} socket - Socket.IO socket object (may be undefined for internal sync)
   * @param {string} context - Content context (EI_t.SPEC_CNT, EI_t.SPEC_USR, etc.)
   * @param {Object} emitData - Document data to create
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage (context-specific array)
   * - Writes to: this.appConfig.storage (pushes new document)
   * - Calls: super.handle_Create() for base functionality
   */
  handle_Create(socket, context, emitData)
  {
    super.handle_Create(socket, context, emitData)

    const status = socket?.locals?.processingStatus
    if (status === 'OK') {
      LogInfo(this.appConfig.meta.name, __filename, 'Create Status: OK. Emitting to update to pubsub client nodes.')

      this.io
        .to('pubsub:chat')
        .to('pubsub:voice')
        .emit(`update.all#${context}`)
    } else {
      LogWarn(this.appConfig.meta.name, __filename, 'Create Status: FAIL. Not emitting to pubsub client nodes.')
    }
  }

  /**
   * Handles content update synchronization
   *
   * Overrides parent method to handle content update events from MDBIN node.
   * Updates local storage and notifies child nodes of content changes.
   *
   * @param {Object} socket - Socket.IO socket object (may be undefined for internal sync)
   * @param {string} context - Content context (EI_t.SPEC_CNT, EI_t.SPEC_USR, etc.)
   * @param {Object} emitData - Document data to update
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage (context-specific array)
   * - Writes to: this.appConfig.storage (updates existing document)
   * - Calls: super.handle_Update() for base functionality
   */
  handle_Update(socket, context, emitData)
  {
    super.handle_Update(socket, context, emitData)

    const status = socket?.locals?.processingStatus
    if (status === 'OK') {
      LogInfo(this.appConfig.meta.name, __filename, 'Update Status: OK. Emitting to update to pubsub client nodes.')

      this.io
        .to('pubsub:chat')
        .to('pubsub:voice')
        .emit(`update.all#${context}`)
    } else {
      LogWarn(this.appConfig.meta.name, __filename, 'Update Status: FAIL. Not emitting to pubsub client nodes.')
    }
  }

  /**
   * Handles bulk content update synchronization
   *
   * Overrides parent method to handle bulk content update events from MDBIN node.
   * Updates multiple documents in local storage and notifies child nodes.
   *
   * @param {Object} socket - Socket.IO socket object (may be undefined for internal sync)
   * @param {string} context - Content context (EI_t.SPEC_CNT, EI_t.SPEC_USR, etc.)
   * @param {Array<Object>} emitData - Array of document data to update
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage (context-specific array)
   * - Writes to: this.appConfig.storage (updates multiple documents)
   * - Calls: super.handle_UpdateAll() for base functionality
   */
  handle_UpdateAll(socket, context, emitData)
  {
    super.handle_UpdateAll(socket, context, emitData)

    const status = socket?.locals?.processingStatus
    if (status === 'OK') {
      LogInfo(this.appConfig.meta.name, __filename, 'Update All Status: OK. Emitting to update to pubsub client nodes.')

      this.io
        .to('pubsub:chat')
        .to('pubsub:voice')
        .emit(`update.all#${context}`)
    } else {
      LogWarn(this.appConfig.meta.name, __filename, 'Update All Status: FAIL. Not emitting to pubsub client nodes.')
    }
  }

  // Updates/Creates state designated for sync by Core
  /**
   * Handles content synchronization from MDBIN node
   *
   * Fetches updated document from MDBIN node and updates local storage. This is the
   * primary method for keeping Session node storage in sync with MongoDB. Also notifies
   * child nodes (Chat, Stream, Core) of the update.
   *
   * Socket Event: `sync#user`, `sync#content` (internal - from MDBIN node or self-triggered)
   *
   * @param {string} context - Content context (EI_t.SPEC_USR, EI_t.SPEC_CNT, etc.)
   * @param {Object} emitData - Sync request data
   * @param {string} emitData._id - Document ID to sync
   * @param {Function} [callback] - Optional callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage (context-specific array)
   * - Makes HTTP requests to: MDBIN node (query endpoint)
   * - Writes to: this.appConfig.storage (updates or creates document)
   * - Emits socket events: 'query.all#user-ack', 'query.all#content-ack', etc. to child nodes
   *
   * @note
   * - Primary synchronization method for MDBIN -> Session -> Child nodes
   * - Fetches document by ID from MDBIN using 'id' findType
   * - Updates existing document or creates new one in local storage
   * - Notifies all child nodes (Chat, Stream, Core) of the update
   * - Uses 'unsecured' queryDepth for internal synchronization
   * - Normalizes document ID from object to string format
   */
  async handle_Sync(context, emitData, callback = ()=>{})
  {
    const emitWithAck = (room, event, data) => {
      return new Promise((resolve, reject) => {
        this.io
          .timeout(5000)
          .to(room)
          .emit(event, data, (err, res) => {
            if (err) return reject(new Error(`${room} ${event} timeout`))
            if (!Array.isArray(res) || res.length === 0) return reject(new Error(`${room} ${event} failed`))
            const anySuccess = res.some(r => r?.success)
            return anySuccess ? resolve(res) : reject(new Error(`${room} ${event} failed`))
          })
      })
    }
    const broadcastForceLeaveUserToNodes = (data) => {
      return Promise.all([
        emitWithAck('pubsub:chat', 'force-leave#user', data),
        emitWithAck('pubsub:stream', 'force-leave#user', data)
      ])
    }
    const broadcastForceLeaveContentToNodes = (data) => {
      return Promise.all([
        emitWithAck('pubsub:chat', 'force-leave#content', data),
        emitWithAck('pubsub:stream', 'force-leave#content', data)
      ])
    }
    const handle_SyncBrowserFanout = async (payload, syncEmitData = {}) => {
      const collapsedPayload = collapseTrailingArrays(payload)
      const normalizedId = normalizeSnowflakeId(collapsedPayload?._id || payload?._id)

      if (collapsedPayload && normalizedId) {
        collapsedPayload._id = normalizedId
      }

      if (context === EI_t.SPEC_USR) {
        const userId = normalizedId
        const rawSessionContentId = syncEmitData?.sessionContentId
        const currentContentId = (typeof rawSessionContentId === 'string' || typeof rawSessionContentId === 'number' || (typeof rawSessionContentId === 'object' && rawSessionContentId != null))
          ? normalizeSnowflakeId(rawSessionContentId)
          : undefined
        const targetContentIds = new Set(currentContentId ? [currentContentId] : [])

        try {
          const responses = await emitWithAck('pubsub:chat', 'fetch#user-contentids', { userId })
          const surplusContentIds = responses
            .flatMap(res => res?.data?.contentIds || [])
            .map((contentId) => {
              if (contentId == null || typeof contentId === 'boolean') return undefined
              const t = typeof contentId
              if (t !== 'string' && t !== 'number' && t !== 'object') return undefined
              return normalizeSnowflakeId(contentId)
            })
            .filter(contentId => !!contentId)

          for (const contentId of surplusContentIds) {
            if (contentId === currentContentId) continue
            targetContentIds.add(contentId)
          }
        } catch (err) {
          LogWarn(this.appConfig.meta.name, __filename, 'Failed to fetch surplus chat content ids for Session user update fanout.', {
            err: err?.message || String(err),
            userId
          })
        }

        targetContentIds.forEach(contentId => {
          this.io
            .to(contentId)
            .emit('update#user-ack', { status: 'OK', message: 'Received user doc update indicator.', data: collapsedPayload })
        })

        const isUserSuspended = collapsedPayload?.status?.permissions?.level === -1
        if (isUserSuspended) {
          try {
            await broadcastForceLeaveUserToNodes({ userId })
          } catch (err) {
            LogWarn(this.appConfig.meta.name, __filename, 'Failed to broadcast user suspension cleanup to child nodes.', {
              err: err?.message || String(err),
              userId
            })
          }
        }
      }

      if (context === EI_t.SPEC_CNT) {
        const contentId = normalizedId
        this.io
          .to(contentId)
          .emit('update#content-ack', { status: 'OK', message: 'Received content doc update indicator.', data: collapsedPayload })

        const isContentSuspended = collapsedPayload?.status?.permissions?.level === -1
        if (isContentSuspended) {
          try {
            await broadcastForceLeaveContentToNodes({ contentId })
          } catch (err) {
            LogWarn(this.appConfig.meta.name, __filename, 'Failed to broadcast content suspension cleanup to child nodes.', {
              err: err?.message || String(err),
              contentId
            })
          }
        }
      }
    }

    const {
      API_MS_SECURE_KEY,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_PROTO
    } = process.env

    const API_MDBIN_NODE_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
    const REQ_BODY = {
      "findType":   "id",
      "queryDepth": "unsecured",
      "filterBy":   { "_id": normalizeSnowflakeId(emitData._id) }
    }
    const REQ_HDR = {
      headers: {
        context,
        'ms-secure-key': API_MS_SECURE_KEY
      }
    }

    try {
      { // Phase 1: Gettin data from MDBIN
        const res         = await axios.post(API_MDBIN_NODE_URI, REQ_BODY, REQ_HDR)
        const { data }    = res
        let   { payload } = data['PubSub Response']
        payload           = payload[0]

        // If invalid payload (no doc found)
        if (!payload)
        {
          LogInfo(this.appConfig.meta.name, __filename, 'Failed to locate document within MDBIN. Preventing local storage update.', { _id: normalizeSnowflakeId(emitData?._id) })
          throw 'Failed to locate document within MDBIN. Preventing local storage update.'
        }

        // Mapping the retrieved Content and setting the Global State
        LogInfo(this.appConfig.meta.name, __filename, 'Successfully retrieved Content data from MDBIN. Updating local store.', { _id: normalizeSnowflakeId(emitData?._id) })

        // Enfroce ID object compliance -> string for comparison
        data._id = normalizeSnowflakeId(emitData._id)

        // Update internal state
        const storageKey = this.determineStorageKey(context)
        const docRef = this.appConfig.storage[storageKey].find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(emitData._id)) // Correct this find index

        // Handle variable document existence
        if (docRef)
        {
          // Update storage while ensuring references are retained
          Object.assign(docRef, payload)
          // Emit data to Voice/Chat nodes for update
          this.io
            .to('pubsub:chat')
            .to('pubsub:stream')
            .emit(`update#${context}`, payload, {self: true})
        }
        else
        {
          // Append to storage
          this.appConfig.storage[storageKey].push(payload)
          // Emit data to Voice/Chat nodes for update
          this.io
            .to('pubsub:chat')
            .to('pubsub:stream')
            .emit(`create#${context}`, payload, {self: true})
        }

        await handle_SyncBrowserFanout(payload, emitData)

        // If defined - pass back
        callback && callback({ success: true })

        // Consider removing the data field from logging.
        LogInfo(this.appConfig.meta.name, __filename, 'Provided data successfully in sync with MDB document.', payload)
      }
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'Error:', err?.data)
    }
  }
}
