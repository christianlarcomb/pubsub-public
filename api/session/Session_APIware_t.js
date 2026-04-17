// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t   from './ps_modules/APIware_t.js'
import { LogErr, LogWarn } from './ps_modules/LogMessage_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'
import crypto from 'crypto'

const __filename = 'Session_APIware_t.js'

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
 * @param {Object} appConfig.storage - In-memory storage (Cards, Users, Reports, Suggestions, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.registrations - Event and endpoint registrations
 * 
 * @example
 * const sessionAPIware = new Session_APIware_t({
 *   meta: { name: 'Session', ip: '127.0.0.1', port: 3002, rootDir: '/path/to/session' },
 *   storage: { Cards: [], Users: [], Reports: [], Suggestions: [] },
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
   * - POST /api/v1/session/increment: Increment session batch device count
   * - POST /api/v1/session/decrement: Decrement session batch device count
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

    // Session batch device count increment endpoint
    this.express.post('/api/v1/session/increment',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSessionBatchIncrement.bind(this))

    // Session batch device count decrement endpoint
    this.express.post('/api/v1/session/decrement',
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Prevention */
      this.preventInvalidContext.bind(this),
      /* Processing */
      this.handleSessionBatchDecrement.bind(this))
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
   * Retrieves session batch data (hash and device count) for a user. Used by other nodes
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
   * @throws {200} Success - Returns batch hash and device count
   * @throws {400} Bad Request - Invalid UUID provided
   * @throws {404} Not Found - Batch data not found for user
   * 
   * @sideeffects
   * - Reads from: this.appConfig.cache.SessionBatchData
   * 
   * @note
   * - Only processes when context is 'sessionbatch'
   * - Returns session batch hash (used for session validation)
   * - Returns device count (current number of active sessions)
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
        payload: { batch: batchData.hash, deviceCount: batchData.deviceCount || 0 }
      }
    })
  }

  /**
   * Handles session batch hash rotation
   * 
   * Rotates the session batch hash for a user, invalidating all existing sessions.
   * Resets device count to 1. Used for security recovery or forced logout scenarios.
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
   * @throws {200} Success - Returns new batch hash and device count (1)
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
   * - Resets device count to 1 (new session)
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
      userSessionData = { hash: mint(), deviceCount: 1 }
    } else {
      // Existing user - rotate hash and reset device count to 1
      // This invalidates all other sessions (used for recovery/security)
      userSessionData.hash = mint()
      userSessionData.deviceCount = 1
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
        payload: { batch: userSessionData.hash, deviceCount: userSessionData.deviceCount }
      }
    })
  }

  /**
   * Handles session batch device count increment
   * 
   * Increments the device count for a user's session batch data. Called when a new
   * device/session is established. Used to track and enforce device limits (max 3 devices).
   * 
   * Endpoint: POST /api/v1/session/increment (context: 'sessionbatch')
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   * 
   * @param {string} req.headers.context - Request context (must be 'sessionbatch')
   * @param {Object} req.body - Request body
   * @param {string} req.body.uuid - User UUID to increment device count for
   * 
   * @returns {void} Sends HTTP response with updated device count, or calls next()
   * 
   * @throws {200} Success - Returns updated device count
   * @throws {400} Bad Request - Invalid UUID provided
   * @throws {404} Not Found - Session batch data not found (must exist before increment)
   * 
   * @sideeffects
   * - Reads from: this.appConfig.cache.SessionBatchData
   * - Writes to: this.appConfig.cache.SessionBatchData (increments deviceCount)
   * - Emits socket events: 'query.all#sbd-ack' to Chat, Stream, Core nodes
   * 
   * @note
   * - Only processes when context is 'sessionbatch'
   * - Requires existing session batch data (cannot increment non-existent entry)
   * - Immediately broadcasts update to all child nodes
   * - Device limit enforcement handled by socket middleware (not this endpoint)
   */
  handleSessionBatchIncrement (req, res, next)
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
    const userSessionData = mapRef[normalizedUuid]

    if (!userSessionData) {
      return res.status(404).send({
        'PubSub Response': { header: { status: 'Error', code: 404, response: 'Session batch data not found.', node: this.appConfig.meta.name } }
      })
    }

    // Increment device count
    userSessionData.deviceCount = (userSessionData.deviceCount || 0) + 1

    // Immediately emit updated map to nodes
    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: 'Device count incremented.', node: this.appConfig.meta.name },
        payload: { deviceCount: userSessionData.deviceCount }
      }
    })
  }

  /**
   * Handles session batch device count decrement
   * 
   * Decrements the device count for a user's session batch data. Called when a device/session
   * is explicitly logged out. Used to keep device limits accurate (max 3 devices).
   * 
   * Endpoint: POST /api/v1/session/decrement (context: 'sessionbatch')
   */
  handleSessionBatchDecrement (req, res, next)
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
    const userSessionData = mapRef[normalizedUuid]

    if (!userSessionData) {
      // treat as idempotent logout (nothing to decrement)
      return res.status(200).send({
        'PubSub Response': {
          header: { status: 'Success', code: 200, response: 'No session batch data to decrement.', node: this.appConfig.meta.name },
          payload: { deviceCount: 0 }
        }
      })
    }

    userSessionData.deviceCount = Math.max(0, (userSessionData.deviceCount || 0) - 1)

    try {
      this.appConfig.drivers.socket
        .to('pubsub:chat')
        .to('pubsub:stream')
        .to('pubsub:core')
        .emit('query.all#sbd-ack', mapRef, { self: true })
    } catch {}

    return res.status(200).send({
      'PubSub Response': {
        header: { status: 'Success', code: 200, response: 'Device count decremented.', node: this.appConfig.meta.name },
        payload: { deviceCount: userSessionData.deviceCount }
      }
    })
  }

}
