// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t   from './ps_modules/APIware_t.js'
import { LogErr, LogWarn } from './ps_modules/LogMessage_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'
import crypto from 'crypto'

const __filename = 'Session_APIware_t.js'

const emitDeviceListUpdate = (socket, uuid, payload = {}) => {
  const normalizedUuid = normalizeSnowflakeId(uuid)
  if (!normalizedUuid) return

  try {
    socket
      .to(`user_id:${normalizedUuid}`)
      .emit('devices#updated', payload)
  } catch {}
}

/**
 * Session APIware - HTTP endpoint handler for Session node
 *
 * This class extends APIware_t to provide HTTP endpoint registration for the Session microservice.
 * It handles internal node-to-node communication for session management, suspension queries,
 * and session batch data operations.
 *
 * @class Session_APIware_t
 * @extends {APIware_t}
 *
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Content, Users, Reports, Suggestions, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.registrations - Event and endpoint registrations
 *
 * @example
 * const sessionAPIware = new Session_APIware_t({
 *   meta: { name: 'Session', ip: '127.0.0.1', port: 3002, rootDir: '/path/to/session' },
 *   storage: { Content: [], Users: [], Reports: [], Suggestions: [] },
 *   cache: { SessionBatchData: {} },
 *   drivers: { socket: io, http: http },
 *   registrations: { events: [], endpoints: [], periodics: [] }
 * })
 */
export default
class Session_APIware_t extends APIware_t {
  /**
   * Creates an instance of Session_APIware_t
   *
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig)
  {
    super(appConfig)
    // Perform preflight checks before initialization
    this.preflightChecks()
  }

  /**
   * Preflight checks for Session node environment variables
   *
   * Validates that critical environment variables are not set to development defaults
   * in release environments. Checks NCMEC credentials.
   *
   * @override
   *
   * @returns {void}
   *
   * @throws {Error} If critical environment variables are set to development defaults in release
   *
   * @sideeffects
   * - Reads from: process.env.NODE_ENV, process.env.API_MS_SECURE_KEY, NCMEC-related env vars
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
      'NCMEC_COMPANY_CONTACT_EMAIL',
      'NCMEC_USER',
      'NCMEC_PASS'
    ]

    for (const envVar of envVars) {
      const value = process.env[envVar]
      const trimmedValue = value?.trim() || ''

      // Check if value is empty (blocker for both release and release-candidate)
      if (!value || trimmedValue === '') {
        LogErr('Session', __filename, `CRITICAL: ${envVar} is not set. Application cannot start.`)
        process.exit(1)
      }

      // Check if value includes 'REPLACE' (blocker for both release and release-candidate)
      if (value.includes('REPLACE')) {
        LogErr('Session', __filename, `CRITICAL: ${envVar} contains prohibited value. Application cannot start.`)
        process.exit(1)
      }
    }
  }

  /**
   * Initializes the Session APIware
   *
   * Registers endpoints and middleware for Session node HTTP API.
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers endpoints via register_Endpoints()
   * - Registers middleware via super.register_Middleware()
   */
  // @override
  initialize()
  {
    this.register_Endpoints()
    super.register_Endpoints()
    super.register_Middleware()
  }

  /**
   * Registers HTTP endpoints for Session node
   *
   * Registers the following endpoints:
   * - POST /api/v1/session/query: Query suspended users or session batch data
   * - POST /api/v1/session/rotate: Rotate session batch hash (invalidates all sessions)
   * - POST /api/v1/session/increment: Register active session batch device
   * - POST /api/v1/session/decrement: Remove active session batch device
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers Express route handlers via this.express.post()
   * - All endpoints require ms-secure-key header (node-to-node only)
   */
  register_Endpoints()
  {
    // Endpoint should ONLY be avail. to Core
    this.express.post('/api/v1/session/query',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSuspendedUserQuery.bind(this),
      this.handleSessionBatchHashesQuery.bind(this))

    // Session batch hash rotation endpoint
    this.express.post('/api/v1/session/rotate',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSessionBatchHashRotation.bind(this))

    // Session batch device registration endpoint
    this.express.post('/api/v1/session/increment',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSessionBatchIncrement.bind(this))

    // Session batch device removal endpoint
    this.express.post('/api/v1/session/decrement',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSessionBatchDecrement.bind(this))

    // Session batch device release endpoint
    this.express.post('/api/v1/session/disconnect-devices',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSessionBatchDisconnectDevices.bind(this))
  }

  /**
   * Validates request context for Session endpoints
   *
   * Ensures that the context header is valid for the requested operation.
   * Supported contexts: 'suspension' (for user queries), 'sessionbatch' (for batch operations).
   *
   * Endpoint: All Session endpoints
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context ('suspension' or 'sessionbatch')
   *
   * @returns {void} Calls next() if valid, or sends 400 response
   *
   * @throws {400} Bad Request - Invalid context provided
   *
   * @sideeffects
   * - Logs warning on invalid context attempts
   */
  preventInvalidContext (req, res, next)
  {
    const { context=undefined } = req.headers

    // If suspension - proper. cont...
    if (context === 'suspension' || context === 'sessionbatch')
      return next()

    LogWarn(this.appConfig.meta.name, __filename, 'Invalid context was provided to Session node... Suspect. Logged.', { 'x-request-id': res?.locals?.correlationId })
    return res.status(400).send({
      "PubSub Response": {
        header: {
          status:   'Error',
          code:     400,
          response: 'Invalid context was provided to Session node... Suspect. Logged.',
          node:     this.appConfig.meta.name
        }
      }
    })
  }

  /**
   * Handles suspended user query
   *
   * Queries whether a user is actively suspended based on their current permission level.
   * Returns boolean indicating if user has negative permission level (suspended/banned).
   *
   * Endpoint: POST /api/v1/session/query (context: 'suspension')
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'suspension')
   * @param {Object} req.body - Request body
   * @param {string} req.body.uuid - User UUID to query
   *
   * @returns {void} Sends HTTP response with suspension status, or calls next()
   *
   * @throws {200} Success - Returns isActivelySuspended boolean
   * @throws {400} Bad Request - User not found in local storage
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Users
   *
   * @note
   * - Only processes when context is 'suspension'
   * - Negative permission levels (< 0) indicate suspension
   * - Permission restoration is handled by Session periodics (not this endpoint)
   */
  handleSuspendedUserQuery (req, res, next)
  {
    const { uuid=undefined }    = req.body
    const { context=undefined } = req.headers

    // Preventing processing if incorrect context
    if (context !== 'suspension')
      return next()

    // Retrieve user doc index
    const userDoc = this.appConfig.storage.Users.find(user => {
      const foundUuid = normalizeSnowflakeId(user._id)
      const providedUuid = normalizeSnowflakeId(uuid)
      return foundUuid === providedUuid
    })

    // User could not be found
    if (!userDoc)
    {
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:   'Error',
            code:     400,
            response: 'Specified user could not be located within local storage.',
            node:     this.appConfig.meta.name
          }
        }
      })
    }

    const currentPermissionsLevel = userDoc?.status?.permissions?.at(-1).level // retrieving most-recent permissions object
    const isActivelySuspended     = currentPermissionsLevel < 0                // negative values indicate negative permissions status (suspended or banned)

    // If no suspensions present in memory - respond
    return res.status(200).send({
      "PubSub Response": {
        header: {
          status:   'Success',
          code:     200,
          response: 'Query completed successfully',
          node:     this?.appConfig?.meta?.name
        },
        data: { isActivelySuspended }
      }
    })

    // NOTE:
    // THE FOLLOWING LOGIC IS EXPIRATION BACKUP CHECKS
    // REALISTICALLY, SESSION SHOULD BE MONITORING
    // SUSPENSIONS AND RESTORE PERMISSIONS TO DEFUALT
    // MAKING THE FOLLOWING LOGIC UNECESSARY.

    // Perform suspension checks on the time
    // const pubsubClock      = new PubSubClock_t(this.appConfig)
    // const currentEpochTime = pubsubClock.getDateTimeAsEpoch()
    // const suspensionExpirationEpoch = new Long(currentAccessLevel?.expirationEpoch?.low, currentAccessLevel?.expirationEpoch?.high, currentAccessLevel?.expirationEpoch?.unsigned)

    // isSuspensionActive = currentEpochTime <= suspensionExpirationEpoch // If time has passed the expiration suspension time - it has expired; otherwise still active

    // return res.status(200).send({
    //   "PubSub Response": {
    //     header: {
    //       status:   'Success',
    //       code:     200,
    //       response: 'Suspension query completed successfully.',
    //       node:     this.appConfig.meta.name
    //     },
    //     data: { isSuspensionActive }
    //   }
    // })
  }

  /**
   * Handles session batch hash query
   *
   * Retrieves session batch data (hash and active devices) for a user. Used by other nodes
   * to validate session tokens and enforce device limits.
   *
   * Endpoint: POST /api/v1/session/query (context: 'sessionbatch')
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'sessionbatch')
   * @param {Object} req.body - Request body
   * @param {string} req.body.uuid - User UUID to query
   *
   * @returns {void} Sends HTTP response with batch data, or calls next()
   *
   * @throws {200} Success - Returns batch hash, active device count, and device metadata
   * @throws {400} Bad Request - Invalid UUID provided
   * @throws {404} Not Found - Batch data not found for user
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.SessionBatchData
   *
   * @note
   * - Only processes when context is 'sessionbatch'
   * - Returns session batch hash (used for session validation)
   * - Returns device count derived from active devices
   */
  handleSessionBatchHashesQuery (req, res, next)
  {
    const { context=undefined } = req.headers
    if (context !== 'sessionbatch')
      return next()

    const { uuid=undefined } = req.body
    const normalizedUuid = normalizeSnowflakeId(uuid)
    if (!normalizedUuid)
      return res.status(400).send({
        'PubSub Response': { header: { status: 'Error', code: 400, response: 'Invalid uuid provided.', node: this.appConfig.meta.name } }
      })

    const mapRef = this?.appConfig?.cache?.SessionBatchData
    const batchData = mapRef[normalizedUuid]

    if (!batchData) {
      return res.status(404).send({ 'PubSub Response': { header: { status: 'Error', code: 404, response: 'Batch data not found.' } } })
    }

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: 'Session batch query completed', node: this.appConfig.meta.name },
        payload: {
          batch: batchData.hash,
          deviceCount: Object.keys(batchData.devices || {}).length,
          devices: Object.values(batchData.devices || {})
        }
      }
    })
  }

  /**
   * Handles session batch hash rotation
   *
   * Rotates the session batch hash for a user, invalidating all existing sessions.
   * Clears active devices. Used for security recovery or forced logout scenarios.
   *
   * Endpoint: POST /api/v1/session/rotate (context: 'sessionbatch')
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'sessionbatch')
   * @param {Object} req.body - Request body
   * @param {string} req.body.uuid - User UUID to rotate hash for
   *
   * @returns {void} Sends HTTP response with new batch data, or calls next()
   *
   * @throws {200} Success - Returns new batch hash and an empty device set
   * @throws {400} Bad Request - Invalid UUID provided
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.SessionBatchData
   * - Writes to: this.appConfig.cache.SessionBatchData (updates or creates entry)
   * - Emits socket events: 'query.all#sbd-ack' to Chat, Stream, Core nodes
   *
   * @note
   * - Only processes when context is 'sessionbatch'
   * - Generates new random hash (16 hex characters)
   * - Clears active devices; the next login registers its generated SUID after JWT creation
   * - Creates new entry if user has no existing session data
   * - Immediately broadcasts update to all child nodes
   * - Invalidates all other sessions (security feature)
   */
  handleSessionBatchHashRotation (req, res, next)
  {
    const { context=undefined } = req.headers
    if (context !== 'sessionbatch')
      return next()

    const { uuid=undefined } = req.body
    const normalizedUuid = normalizeSnowflakeId(uuid)
    if (!normalizedUuid)
      return res.status(400).send({
        'PubSub Response': { header: { status: 'Error', code: 400, response: 'Invalid uuid provided.', node: this.appConfig.meta.name } }
      })

    const mapRef = this?.appConfig?.cache?.SessionBatchData
    const mint = () => crypto.randomBytes(8).toString('hex')

    // Get existing user session data
    let userSessionData = mapRef[normalizedUuid]
    const isExistingUser = !!userSessionData

    if (!userSessionData) {
      // First time - create new session data
      userSessionData = { hash: mint(), devices: {} }
    } else {
      // Existing user - rotate hash and clear registered devices
      // This invalidates all other sessions (used for recovery/security)
      userSessionData.hash = mint()
      userSessionData.devices = {}
    }

    // Update the cache
    mapRef[normalizedUuid] = userSessionData

    // Immediately emit updated map to nodes
    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    const responseMessage = isExistingUser ?
      'Session batch rotated (invalidates all other sessions)' :
      'Session batch created'

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: responseMessage, node: this.appConfig.meta.name },
        payload: { batch: userSessionData.hash, deviceCount: Object.keys(userSessionData.devices || {}).length, devices: Object.values(userSessionData.devices || {}) }
      }
    })
  }

  /**
   * Handles session batch device registration
   *
   * Registers a new active device/session in session batch data. Used to track and
   * enforce device limits (max 3 devices).
   *
   * Endpoint: POST /api/v1/session/increment (context: 'sessionbatch')
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'sessionbatch')
   * @param {Object} req.body - Request body
   * @param {string} req.body.uuid - User UUID to register device for
   *
   * @returns {void} Sends HTTP response with updated device count, or calls next()
   *
   * @throws {200} Success - Returns updated device count
   * @throws {400} Bad Request - Invalid UUID provided
   * @throws {404} Not Found - Session batch data not found (must exist before registration)
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.SessionBatchData
   * - Writes to: this.appConfig.cache.SessionBatchData (adds device metadata)
   * - Emits socket events: 'query.all#sbd-ack' to Chat, Stream, Core nodes
   *
   * @note
   * - Only processes when context is 'sessionbatch'
   * - Requires existing session batch data (cannot register against non-existent entry)
   * - Immediately broadcasts update to all child nodes
   * - Device limit enforcement handled by socket middleware (not this endpoint)
   */
  handleSessionBatchIncrement (req, res, next)
  {
    const { context=undefined } = req.headers
    if (context !== 'sessionbatch')
      return next()

    const { uuid=undefined, suid=undefined, device={} } = req.body || {}
    const normalizedUuid = normalizeSnowflakeId(uuid)
    const normalizedSuid = normalizeSnowflakeId(suid)
    if (!normalizedUuid)
      return res.status(400).send({
        'PubSub Response': { header: { status: 'Error', code: 400, response: 'Invalid uuid provided.', node: this.appConfig.meta.name } }
      })
    if (!normalizedSuid)
      return res.status(400).send({
        'PubSub Response': { header: { status: 'Error', code: 400, response: 'Invalid suid provided.', node: this.appConfig.meta.name } }
      })

    const mapRef = this?.appConfig?.cache?.SessionBatchData
    const userSessionData = mapRef[normalizedUuid]

    if (!userSessionData) {
      return res.status(404).send({
        'PubSub Response': { header: { status: 'Error', code: 404, response: 'Session batch data not found.', node: this.appConfig.meta.name } }
      })
    }

    userSessionData.devices = userSessionData.devices || {}
    userSessionData.devices[normalizedSuid] = {
      suid: normalizedSuid,
      deviceClass: device?.deviceClass || 'desktop',
      deviceName: device?.deviceName || 'Unknown device',
      userAgent: device?.userAgent || '',
      connectedAt: device?.connectedAt || Date.now(),
      lastSeenAt: Date.now()
    }

    const devices = Object.values(userSessionData.devices || {})

    // Immediately emit updated map to nodes
    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    emitDeviceListUpdate(this.appConfig.drivers.socket, normalizedUuid, {
      reason: 'device-connected',
      device: userSessionData.devices[normalizedSuid],
      devices
    })

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: 'Device registered.', node: this.appConfig.meta.name },
        payload: { deviceCount: devices.length, device: userSessionData.devices[normalizedSuid] }
      }
    })
  }

  /**
   * Handles session batch device removal
   *
   * Removes a device from a user's session batch data. Called when a device/session
   * is explicitly logged out. Used to keep device limits accurate (max 3 devices).
   *
   * Endpoint: POST /api/v1/session/decrement (context: 'sessionbatch')
   */
  handleSessionBatchDecrement (req, res, next)
  {
    const { context=undefined } = req.headers
    if (context !== 'sessionbatch')
      return next()

    const { uuid=undefined, suid=undefined } = req.body || {}
    const normalizedUuid = normalizeSnowflakeId(uuid)
    const normalizedSuid = normalizeSnowflakeId(suid)
    if (!normalizedUuid)
      return res.status(400).send({
        'PubSub Response': { header: { status: 'Error', code: 400, response: 'Invalid uuid provided.', node: this.appConfig.meta.name } }
      })

    const mapRef = this?.appConfig?.cache?.SessionBatchData
    const userSessionData = mapRef[normalizedUuid]

    if (!userSessionData) {
      // treat as idempotent logout (nothing to decrement)
      return res.status(200).send({
        'PubSub Response': {
          header: { status: 'Success', code: 200, response: 'No session batch data to decrement.', node: this.appConfig.meta.name },
          payload: { deviceCount: 0, devices: [] }
        }
      })
    }

    userSessionData.devices = userSessionData.devices || {}
    if (normalizedSuid) {
      delete userSessionData.devices[normalizedSuid]
    }
    const devices = Object.values(userSessionData.devices || {})

    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    emitDeviceListUpdate(this.appConfig.drivers.socket, normalizedUuid, {
      reason: 'device-disconnected',
      suids: normalizedSuid ? [normalizedSuid] : [],
      devices
    })

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: 'Device count decremented.', node: this.appConfig.meta.name },
        payload: { deviceCount: devices.length, devices }
      }
    })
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
    sockets.forEach(socket => {
      const socketUuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      const socketSuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
      if (socketUuid === normalizedUuid && dedupedSuids.includes(socketSuid)) {
        disconnectedCount += 1
        socket.emit('force-logout#session', {
          reason: 'device-disconnected',
          message: 'This device was disconnected from another session.'
        })
        setTimeout(() => socket.disconnect(true), 100)
      }
    })

    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    emitDeviceListUpdate(this.appConfig.drivers.socket, normalizedUuid, {
      reason: 'device-disconnected',
      suids: dedupedSuids,
      devices: Object.values(userSessionData?.devices || {})
    })

    return {
      success: true,
      suids: dedupedSuids,
      disconnectedCount,
      deviceCount: Object.keys(userSessionData?.devices || {}).length,
      devices: Object.values(userSessionData?.devices || {})
    }
  }

  handleSessionBatchDisconnectDevices (req, res, next)
  {
    const { context=undefined } = req.headers
    if (context !== 'sessionbatch')
      return next()

    const { uuid=undefined, suids=[] } = req.body || {}
    const result = this.releaseSessionDevices(uuid, suids)

    if (!result.success) {
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, response: result.message, node: this.appConfig.meta.name }
        }
      })
    }

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: 'Devices disconnected.', node: this.appConfig.meta.name },
        payload: { deviceCount: result.deviceCount, disconnectedCount: result.disconnectedCount, suids: result.suids, devices: result.devices }
      }
    })
  }

}
