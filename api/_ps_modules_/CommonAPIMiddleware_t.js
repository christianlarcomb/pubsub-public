// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogInfo, LogErr, LogDebug } from "./LogMessage_t.js"
import crypto from 'crypto'

const __filename = 'CommonAPIMiddleware_t.js'
const DEFAULT_TRUSTED_INTERNAL_CIDRS = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']

function parseTrustedInternalCidrs() {
  const override = String(process.env.API_TRUSTED_INTERNAL_CIDRS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)

  return override.length > 0 ? override : DEFAULT_TRUSTED_INTERNAL_CIDRS
}

function ipv4ToUint32(ip) {
  const octets = String(ip || '').split('.')
  if (octets.length !== 4) return null

  let out = 0
  for (const octet of octets) {
    if (!/^\d+$/.test(octet)) return null
    const value = Number(octet)
    if (value < 0 || value > 255) return null
    out = (out * 256) + value
  }

  return out >>> 0
}

function isIpv4InCidr(ip, cidr) {
  const [baseIp, prefixRaw] = String(cidr || '').split('/')
  const prefix = Number(prefixRaw)
  const ipInt = ipv4ToUint32(ip)
  const baseInt = ipv4ToUint32(baseIp)

  if (ipInt === null || baseInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return false
  }

  if (prefix === 0) return true
  const mask = prefix === 32 ? 0xFFFFFFFF : ((0xFFFFFFFF << (32 - prefix)) >>> 0)
  return (ipInt & mask) === (baseInt & mask)
}

function isTrustedInternalIp(rawIp) {
  const ip = String(rawIp || '').replace('::ffff:', '').trim()
  if (ip === '127.0.0.1' || ip === '::1') return true
  return parseTrustedInternalCidrs().some(cidr => isIpv4InCidr(ip, cidr))
}

/**
 * Generates a unique correlation ID
 *
 * Format: <timestamp>-<random-hex>
 * Example: 1734123456789-a1b2c3d4e5f6
 *
 * @returns {string} Unique correlation ID
 */
function generateCorrelationID() {
  const timestamp = Date.now()
  const random = crypto.randomBytes(6).toString('hex')
  return `${timestamp}-${random}`
}

function normalizeLoggedIp(rawIp) {
  return String(rawIp || '').replace('::ffff:', '').trim() || undefined
}

/**
 * Request metadata for untrusted-source diagnostics (no secrets).
 */
function buildUntrustedRequestLogData(req, peerIp, { msSecureKey } = {}) {
  const userAgent = String(req?.headers?.['user-agent'] || req?.get?.('user-agent') || '').slice(0, 512)
  const xForwardedFor = String(req?.headers?.['x-forwarded-for'] || '').slice(0, 256)
  const referer = String(req?.headers?.referer || req?.headers?.referrer || '').slice(0, 256)
  const keyLen = String(msSecureKey || '').length
  const expectedLen = String(process.env.API_MS_SECURE_KEY || '').length

  return {
    peerIp: normalizeLoggedIp(peerIp),
    clientIp: normalizeLoggedIp(req?.ip),
    xForwardedFor: xForwardedFor || undefined,
    method: req?.method,
    path: req?.originalUrl || req?.url,
    host: req?.headers?.host,
    referer: referer || undefined,
    userAgent: userAgent || undefined,
    accept: req?.headers?.accept,
    contentType: req?.headers?.['content-type'],
    msSecureKeyProvided: Boolean(msSecureKey),
    msSecureKeyLength: keyLen,
    expectedMsSecureKeyLength: expectedLen,
    msSecureKeyLengthMatch: keyLen === expectedLen
  }
}

/**
 * Common API middleware for PubSub nodes
 *
 * Provides shared Express middleware functions used across all API nodes:
 * - Trusted source validation (ms-secure-key)
 * - Health check handling
 * - Authentication token validation (missing, invalid, type checking)
 * - Suspension checking (stub)
 *
 * @class CommonAPIMiddleware_t
 */
export default
class CommonAPIMiddleware_t {
  /**
   * Creates a new CommonAPIMiddleware_t instance
   *
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig)
  {
    this.appConfig = appConfig
  }

  /**
   * Validates that requests come from trusted internal nodes
   *
   * Checks the 'ms-secure-key' header against the API_MS_SECURE_KEY environment
   * variable. This ensures that only internal microservice nodes can communicate
   * with each other, preventing unauthorized external access.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers['ms-secure-key'] - Microservice secure key (accessed via bracket notation for header name with hyphen)
   *
   * @returns {void} Calls next() if key is valid, or sends 401 error
   *
   * @throws {401} Unauthorized - Request from untrusted source
   *
   * @sideeffects
   * - Reads from: req.headers['ms-secure-key'], process.env.API_MS_SECURE_KEY
   *
   * @example
   * // Valid: ms-secure-key header matches API_MS_SECURE_KEY
   * // Invalid: Missing or mismatched key returns 401
   */
  isTrustedSource(req, res, next)
  {
    const msSecureKey = req?.headers['ms-secure-key']

    // Network-level validation: ensure request originates from docker network or loopback
    // This prevents external attackers with stolen ms-secure-key from impersonating nodes
    // IMPORTANT: use the immediate peer address, not req.ip (req.ip is client-derived when trust proxy is enabled)
    const peerIpRaw = req?.socket?.remoteAddress || req?.connection?.remoteAddress || ''
    const peerIp = String(peerIpRaw).replace('::ffff:', '')
    const isFromTrustedNetwork = isTrustedInternalIp(peerIp)

    if (!isFromTrustedNetwork) {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Request from untrusted network!',
        buildUntrustedRequestLogData(req, peerIp, { msSecureKey })
      )
      return res.status(401).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 401,
            response: 'Request was not from a trusted internal network!',
            node: process.env.API_META_NAME,
            worker: process.pid
          }
        }
      })
    }

    // Confirming the provided token matches what is stored on all nodes
    // Using constant-time comparison to prevent timing attacks
    const a = Buffer.from(msSecureKey || '')
    const b = Buffer.from(process.env.API_MS_SECURE_KEY || '')
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Received request from an untrusted node!',
        buildUntrustedRequestLogData(req, peerIp, { msSecureKey })
      )

      return res.status(401).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 401,
            response: 'Request was not from a trusted internal node source!',
            node: process.env.API_META_NAME,
            worker: process.pid
          }
        }
      })
    }

    LogInfo(this?.appConfig?.meta?.name, __filename, 'Received request from a trusted node!')

    return next()
  }

  /**
   * Handles health check endpoint requests
   *
   * Returns a 200 OK response indicating the node is healthy and responsive.
   * Used by other nodes and monitoring systems to verify node availability.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @returns {void} Sends 200 OK response with health status
   *
   * @throws {200} Success - Node is healthy
   *
   * @sideeffects
   * - Reads from: process.env.API_META_NAME
   *
   * @example
   * GET /api/v1/{nodeName}/healthcheck
   * Response: { "PubSub Response": { header: { status: "Healthy", code: 200, response: "Request is responsive!", node: "...", worker: <pid> } } }
   */
  handleHealthCheck(req, res)
  {
    LogInfo(this?.appConfig?.meta?.name, __filename, 'Node pinged with successful status!')

    const hydrationChecks = this.appConfig?.flags?.hydrationChecks || {}
    const {
      users = false,
      content = false,
      reports = false,
      suggestions = false,
      appInviteCodeSets = false,
      connections = false
    } = hydrationChecks

    const hydrationChecksArray = []
    const isHydrationCheckSet = users || content || reports || suggestions || appInviteCodeSets || connections
    if (users)             hydrationChecksArray.push({ key: 'users', value: this.appConfig?.storage?.Users?.length > 0 })
    if (content)           hydrationChecksArray.push({ key: 'content', value: this.appConfig?.storage?.Content?.length > 0 })
    if (reports)           hydrationChecksArray.push({ key: 'reports', value: this.appConfig?.storage?.Reports?.length > 0 })
    if (suggestions)       hydrationChecksArray.push({ key: 'suggestions', value: this.appConfig?.storage?.Suggestions?.length > 0 })
    if (appInviteCodeSets) hydrationChecksArray.push({ key: 'appInviteCodeSets', value: this.appConfig?.storage?.AppInviteCodeSets?.length > 0 })
    if (connections)       hydrationChecksArray.push({ key: 'connections', value: this.appConfig?.storage?.Connections?.length > 0 })

    const isHydrationCheckPassed = hydrationChecksArray.every(({ value }) => value)

    const status  = isHydrationCheckSet && !isHydrationCheckPassed ? 'DEGRADED' : 'READY'
    const message = status === 'READY'
      ? 'API and data ready.'
      : 'Awaiting data hydration...'

    return res.status(200).send({
      'PubSub Response': {
        header: {
          status:   'Success',
          code:     200,
          response: 'Request is responsive!',
          worker:   process.pid
        },
        payload: {
          node: this?.appConfig?.meta?.name,
          status,
          message,
          hydration: hydrationChecksArray
        }
      }
    })
  }

  /**
   * Ensures an authorization token is present in request headers
   *
   * Extracts the Bearer token from the Authorization header and stores it in
   * res.locals.authToken. Skips validation if hCaptcha verification succeeded.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.authorization - Authorization header (e.g., 'Bearer <token>')
   *
   * @param {boolean} [res.locals.hCaptchaSuccess] - Flag indicating successful hCaptcha verification
   *
   * @returns {void} Calls next() if token is present or hCaptcha succeeded, or sends 401 error
   *
   * @throws {401} Unauthorized - Missing authorization credentials
   *
   * @sideeffects
   * - Reads from: req.headers.authorization, res.locals.hCaptchaSuccess
   * - Writes to: res.locals.authToken (extracted JWT token)
   */
  preventMissingAuthToken(req,res,next)
  {
    // Ignoring if hCaptcha request
    if (res.locals.hCaptchaSuccess)
      return next()

    // Parsing the available auth header
    if (req.headers.authorization !== undefined) {
      res.locals.authToken = req?.headers?.authorization?.split(' ')[1]
      return next()
    }

    // If this is reached - something went wrong
    LogErr(this?.appConfig?.meta?.name, __filename, 'Missing request authorization credentials.')
    res.status(401).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    401,
          message: `Missing request authorization credentials.`,
          worker:  process.pid
        }
      }
    })
  }

  /**
   * Validates authorization token by decrypting via Crypto node
   *
   * Sends the auth token to the Crypto node for decryption and validates the
   * session batch hash against in-memory cache. Skips validation if hCaptcha
   * verification succeeded. Stores decrypted token contents in res.locals.authTokenContents.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} res.locals.authToken - Authorization token (from preventMissingAuthToken)
   *
   * @param {boolean} [res.locals.hCaptchaSuccess] - Flag indicating successful hCaptcha verification
   *
   * @returns {void} Calls next() if token is valid, or sends 403/401/426 error
   *
   * @throws {403} Forbidden - Invalid auth token (decryption failed)
   * @throws {401} Unauthorized - Invalid session batch hash
   * @throws {426} Upgrade Required - Missing session batch hash (token upgrade required)
   *
   * @sideeffects
   * - Reads from: res.locals.authToken, res.locals.hCaptchaSuccess, process.env (API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MS_SECURE_KEY), appConfig.storage.SessionBatchData
   * - Writes to: res.locals.authTokenContents (decrypted JWT contents)
   * - Makes HTTP requests to: Crypto node /api/v1/crypto/decrypt
   */
  async preventInvalidAuthToken(req,res,next)
  {
    // Ignoring if hCaptcha request
    if(res.locals.hCaptchaSuccess)
      return next()

    const {API_CRYPTO_ADDR, API_CRYPTO_PORT, API_PROTO} = process.env

    const CRYPTO_NODE_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
    const REQ_BODY = { array: [res.locals.authToken] }
    const HEADERS = {
      headers: {
        context: 'jwts',
        'ms-secure-key': process.env.API_MS_SECURE_KEY
      }
    }

    let response
    try{
      response = await axios.post(CRYPTO_NODE_URI, REQ_BODY, HEADERS)

      LogInfo(this?.appConfig?.meta?.name, __filename, 'Communicated with the Crypto node.')
    } catch(_err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Invalid auth token provided.')

      return res.status(403).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    403,
            message: `Invalid auth token provided.`,
            worker:  process.pid
          }
        }
      })
    }

    const contents = response.data['PubSub Response']?.payload[0]

    LogInfo(this?.appConfig?.meta?.name, __filename, 'Successfully parsed token contents.')

    // Session-batch validation (for API calls into Session)
    const uuid = contents?.ids?.uuid
    const sbhInJWT = contents?.sessionBatchHash
    const expected = this.appConfig?.storage?.SessionBatchData?.[normalizeSnowflakeId(uuid)]?.hash
    if (!sbhInJWT) {
      return res.status(426).send({
        'PubSub Response': { header: { status: 'Error', code: 426, message: 'Token upgrade required.' } }
      })
    }
    if (sbhInJWT !== expected) {
      return res.status(401).send({
        'PubSub Response': { header: { status: 'Error', code: 401, message: 'Invalid session batch.' } }
      })
    }

    // Store for downstream just prior to continue
    res.locals.authTokenContents = contents
    return next()
  }

  /**
   * Ensures the authorization token is an AJWT (Access JWT)
   *
   * Validates that the decrypted token (from preventInvalidAuthToken) has type 'ajwt'.
   * Skips validation if hCaptcha verification succeeded. This middleware is used
   * for endpoints that require access tokens rather than session tokens.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents, including `type`
   *
   * @param {boolean} [res.locals.hCaptchaSuccess] - Flag indicating successful hCaptcha verification
   *
   * @returns {void} Calls next() if token is 'ajwt' or hCaptcha succeeded, or sends 400 error
   *
   * @throws {400} Bad Request - Incorrect token type (expected AJWT, received SJWT)
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.type, res.locals.hCaptchaSuccess
   */
  preventIncorrectAuthTokenAJWT(req, res, next)
  {
    // Ignoring if hCaptcha request
    if(res.locals.hCaptchaSuccess)
      return next()

    const {type} = res.locals.authTokenContents

    // Continue when request has/is:
    // - A validated AJWT
    // - A validated hCaptcha request
    if(type === 'ajwt' || res.locals.hCaptchaSuccess)
      return next()

    LogErr(this?.appConfig?.meta?.name, __filename, 'Invalid AJWT provided. Rejecting request.')

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    403,
          message: `Incorrect auth token provided... Why (•ิ_•ิ)?`,
          worker:  process.pid
        },
        err: "Expecting a valid ajwt."
      }
    })
  }

  /**
   * Ensures the authorization token is an SJWT (Session JWT)
   *
   * Validates that the decrypted token (from preventInvalidAuthToken) has type 'sjwt'.
   * This middleware is used for endpoints that require session tokens rather than
   * access tokens (e.g., token refresh endpoints).
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents, including `type`
   *
   * @returns {void} Calls next() if token is 'sjwt', or sends 400 error
   *
   * @throws {400} Bad Request - Incorrect token type (expected SJWT, received AJWT)
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.type
   */
  preventIncorrectAuthTokenSJWT(req, res, next)
  {
    const {type} = res.locals.authTokenContents

    // Requesting token is not a valid AJWT or HJWT - Ignore
    if(type === 'sjwt')
      return next()

    LogErr(this?.appConfig?.meta?.name, __filename, 'Incorrect auth token provided... Why (•ิ_•ิ)? Expected SJWT and recieved AJWT. Suspicious.')

    res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    403,
          message: `Incorrect auth token provided... Why (•ิ_•ิ)?`,
          worker:  process.pid
        },
        err: "Expecting SJWT"
      }
    })
  }

  /**
   * Parses correlation ID from incoming request header
   *
   * Extracts 'x-request-id' or 'x-correlation-id' from request headers
   * and sets it in res.locals.correlationId for use in route handlers and logging.
   * Used by nodes receiving communications from other nodes.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers['x-request-id'] - Correlation ID from request header
   *
   * @returns {void} Calls next() after setting res.locals.correlationId
   *
   * @sideeffects
   * - Reads from: req.headers['x-request-id'], req.headers['x-correlation-id']
   * - Writes to: res.locals.correlationId
   *
   * @example
   * // Request with header: x-request-id: 1734123456789-a1b2c3d4e5f6
   * // Sets: res.locals.correlationId = '1734123456789-a1b2c3d4e5f6'
   */
  parseCorrelationIdHeader(req, res, next) {
    const correlationId = req.headers['x-request-id'] || null

    res.locals.correlationId = correlationId

    return next()
  }

  /**
   * Generates a new correlation ID for the request
   *
   * Generates a unique correlation ID and sets it in res.locals.correlationId
   * for use in route handlers, logging, and axios propagation.
   * Used by forward-facing endpoints (e.g., Core node).
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @returns {void} Calls next() after setting res.locals.correlationId
   *
   * @sideeffects
   * - Writes to: res.locals.correlationId
   *
   * @example
   * // Generates: res.locals.correlationId = '1734123456789-a1b2c3d4e5f6'
   */
  generateCorrelationId(req, res, next) {
    const correlationId = generateCorrelationID()

    res.locals.correlationId = correlationId

    return next()
  }

  /**
   * Logs the full request details with correlation ID
   *
   * Logs comprehensive request information including method, URL, headers, query params,
   * and request body. This is intended for entrypoint endpoints (e.g., Core node) to
   * provide complete visibility into incoming requests for debugging and security auditing.
   *
   * The correlation ID should be set before this middleware (via generateCorrelationId).
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @returns {void} Calls next() after logging
   *
   * @sideeffects
   * - Reads from: req.method, req.url, req.headers, req.query, req.body, res.locals.correlationId
   * - Writes to: console (via LogInfo)
   *
   * @note
   * - Logs entire request body which may contain sensitive data (passwords, tokens, etc.)
   * - Consider sanitizing sensitive fields in production if needed
   *
   * @example
   * // Request: POST /api/v1/core/create
   * // Body: { email: "user@example.com", password: "secret123" }
   * // Logs: Full request details with correlation ID
   */
  /**
   * Recursively sanitizes sensitive fields in an object
   *
   * @param {*} obj - Object to sanitize
   * @param {string[]} sensitiveKeys - Array of keys to redact
   * @returns {*} Sanitized object
   */
  sanitizeSensitiveFields(obj, sensitiveKeys = ['password', 'email', 'code', 'otp', 'totp', 'recovery', 'verification', 'token', 'secret', 'oldPassword', 'newPassword', 'mfaAuth']) {
    if (!obj || typeof obj !== 'object') {
      return obj
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.sanitizeSensitiveFields(item, sensitiveKeys))
    }

    const sanitized = {}
    for (const [key, value] of Object.entries(obj)) {
      const keyLower = key.toLowerCase()
      // Check if this key or any part of it matches sensitive patterns
      const isSensitive = sensitiveKeys.some(sensitiveKey =>
        keyLower.includes(sensitiveKey.toLowerCase()) ||
        sensitiveKey.toLowerCase().includes(keyLower)
      )

      if (isSensitive) {
        sanitized[key] = '[REDACTED]'
      } else if (typeof value === 'object' && value !== null) {
        // Recursively sanitize nested objects
        sanitized[key] = this.sanitizeSensitiveFields(value, sensitiveKeys)
      } else {
        sanitized[key] = value
      }
    }

    return sanitized
  }

  logFullRequestWithCorrelationId(req, res, next) {
    const correlationId = res.locals.correlationId || 'NO_CORRELATION_ID'

    // Sanitize headers to remove sensitive data (but keep structure)
    const sanitizedHeaders = { ...req.headers }
    // Remove sensitive headers if present
    if (sanitizedHeaders['authorization']) {
      sanitizedHeaders['authorization'] = '[REDACTED]'
    }
    if (sanitizedHeaders['cookie']) {
      sanitizedHeaders['cookie'] = '[REDACTED]'
    }

    // Sanitize request body to remove sensitive credentials
    const sanitizedBody = req.body ? this.sanitizeSensitiveFields(req.body) : req.body

    const requestDetails = {
      'x-request-id': correlationId,
      method: req.method,
      url: req.url,
      path: req.path,
      query: req.query,
      headers: sanitizedHeaders,
      body: sanitizedBody,
      ip: req.ip || req.connection?.remoteAddress,
      timestamp: new Date().toISOString()
    }

    LogDebug(
      this?.appConfig?.meta?.name,
      __filename,
      `Full request details for ${req.method} ${req.path}`,
      requestDetails
    )

    return next()
  }
}