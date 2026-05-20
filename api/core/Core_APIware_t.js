// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t     from './ps_modules/APIware_t.js'
import axios         from 'axios'
import fileUpload    from 'express-fileupload'
import rateLimit     from 'express-rate-limit'
import crypto        from 'crypto'
import { sendRecoveryEmail } from './helpers/SendRecoveryEmail_t.js'
import { sendVerificationEmail } from './helpers/SendVerificationEmail_t.js'
import { sendEnableEmail2FAEmail } from './helpers/SendEnableEmail2FAEmail_t.js'
import { sendLoginAttemptEmail } from './helpers/SendLoginAttemptEmail_t.js'
import { createCoreRateLimits } from './helpers/RateLimits_t.js'
import { LogErr, LogInfo, LogWarn, LogDebug } from './ps_modules/LogMessage_t.js'
import Long          from 'long'
import PubSubClock_t from './ps_modules/PubSubClock_t.js'
import { normalizeSnowflakeId, detectAndSanitize } from './ps_modules/CommonHelperFuncs_t.js'

// Environment configuration include
/* eslint-disable-next-line no-unused-vars */
import dotenv from 'dotenv/config'

const __filepath = import.meta.url.slice(5)
const __filename = 'Core_APIware_t.js'

const getCapacityMaxByAccessLevel = (accessLevel) => {
  if (accessLevel === 0) return 50
  if (accessLevel === 1) return 10000
  if (accessLevel >= 2) return Number.MAX_SAFE_INTEGER
  return 0
}

// Convert bytes to base-35 code (1-9, A-Z) - 6 characters
const generateBase35Code = (bytes) => {
  const alphabet = '123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ' // 1-9, A-Z (35 chars)
  const num = bytes.readUInt32BE(0) % (35 ** 6) // Ensure it fits in 6 base-35 digits
  let code = ''
  let n = num
  for (let i = 0; i < 6; i++) {
    code = alphabet[n % 35] + code
    n = Math.floor(n / 35)
  }
  return code
}

const AVAIL_PRIMARY_CDN_PATHS = [
  '/profile_defaults/primary/astronaught.png',
  '/profile_defaults/primary/book.png',
  '/profile_defaults/primary/chameleon.png',
  '/profile_defaults/primary/coffee.png',
  '/profile_defaults/primary/cyberpunk.png',
  '/profile_defaults/primary/golden.png',
  '/profile_defaults/primary/magic.png',
  '/profile_defaults/primary/night.png',
  '/profile_defaults/primary/proud.png',
  '/profile_defaults/primary/warrior.png'
]
const AVAIL_SECONDARY_CDN_PATHS = [
  '/profile_defaults/secondary/boat.png',
  '/profile_defaults/secondary/cybercity.png',
  '/profile_defaults/secondary/lights.png',
  '/profile_defaults/secondary/marble.png',
  '/profile_defaults/secondary/paint.png',
  '/profile_defaults/secondary/photo.png',
  '/profile_defaults/secondary/sky.png',
  '/profile_defaults/secondary/vancity.png'
]

const MEGABYTE_OFFSET = 1024 * 1024
const DEFAULT_RESTRICTED_LOGIN_EMAILS = new Set([
  'root@pubsubllc.com',
  'mod@pubsubllc.com',
  'default@pubsubllc.com',
  'banned@pubsubllc.com'
])
const LOGIN_MAX_DEVICES = 3
const LOGIN_DEVICE_LIMIT_TTL_MS = 10 * 60 * 1000

const normalizeEmail = (value) =>
  (value || '').toString().trim().toLowerCase()

const normalizeNetworkIp = (value) =>
  String(value || '').replace('::ffff:', '').trim()

const sha256Hex = (value) =>
  crypto.createHash('sha256').update(String(value || '')).digest('hex')

const DEFAULT_TRUSTED_INTERNAL_CIDRS = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']

const parseTrustedInternalCidrs = () => {
  const override = String(process.env.API_TRUSTED_INTERNAL_CIDRS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)

  return override.length > 0 ? override : DEFAULT_TRUSTED_INTERNAL_CIDRS
}

const ipv4ToUint32 = (ip) => {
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

const isIpv4InCidr = (ip, cidr) => {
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

const isTrustedNetworkIp = (value) => {
  const ip = normalizeNetworkIp(value)
  if (ip === '127.0.0.1' || ip === '::1') return true
  return parseTrustedInternalCidrs().some(cidr => isIpv4InCidr(ip, cidr))
}

/**
 * Core APIware - Primary RESTful API node for user and content management
 *
 * The Core node serves as the main entry point for client requests. It handles user account creation,
 * authentication, content creation (users and content), profile updates, password recovery, email verification,
 * and 2FA management. The Core node coordinates with other microservices (Crypto, MDBIN, CDNIN, Session)
 * to complete complex operations.
 *
 * Global Storage References:
 * - `appConfig.storage.Users` - Cached user documents (truncated, non-secured data)
 * - `appConfig.storage.Content` - Cached content documents
 * - `appConfig.storage.Connections` - Actively connected users
 * - `appConfig.storage.AppInviteCodeSets` - Application invite code sets (for invite-only mode)
 *
 * Global Cache References:
 * - `appConfig.cache.SessionBatchData` - Session batch hashes and active devices by UUID (uuid -> { hash, devices })
 * - `appConfig.cache.RecoveryRequests` - Password recovery codes (email -> { codeHashed, issuedAtEpoch, attemptCount })
 * - `appConfig.cache.EmailVerificationRequests` - Email verification codes (email -> { codeHashed, accountCreationCode, issuedAtEpoch })
 * - `appConfig.cache.TwoFactorEmailEnrollRequests` - 2FA enrollment OTPs (uuid -> { codeHashed, expiresAt, issuedAtEpoch })
 * - `appConfig.cache.TwoFactorEmailVerifyRequests` - 2FA login OTPs (challengeId -> { codeHashed, expiresAt, issuedAtEpoch })
 * - `appConfig.cache.UserLoginPendingMFA` - Users awaiting 2FA verification (challengeId -> { userId, network, issuedAtEpoch })
 * - `appConfig.cache.UserLoginPendingDeviceLimit` - Users awaiting device release after verified login (challengeId -> { userId, network, issuedAtEpoch })
 * - `appConfig.cache.CreateRequestCooldowns` - Create request rate limiting (uuid -> cooldown timestamp)
 *
 * @class Core_APIware_t
 * @extends {APIware_t}
 */
export default
class Core_APIware_t extends APIware_t
{
  /**
   * Creates a new Core_APIware_t instance
   *
   * Initializes rate limiters for login, recovery, verification, and content creation flows.
   * Rate limiters are configured with different cooldown periods based on operation success/failure.
   *
   * @param {Object} appConfig - Application configuration object
   * @param {Object} appConfig.meta - Node metadata (name, ip, port, rootDir)
   * @param {Object} appConfig.storage - Global storage arrays (Users, Content, Connections, AppInviteCodeSets)
   * @param {Object} appConfig.cache - Global cache objects (SessionBatchData, RecoveryRequests, etc.)
   * @param {Object} appConfig.drivers - Express, HTTP server, and Socket.IO drivers
   * @param {Object} appConfig.childComps - Child component references (e.g., session client)
   *
   * @sideeffects
   * - Initializes rate limiters: LoginStartRateLimit, RecoveryStartRateLimit, RecoveryVerifyRateLimit,
   *   RecoveryResetRateLimit, VerificationStartRateLimit, VerificationVerifyRateLimit,
   *   applyCreateOutcomeRateLimit
   */
  constructor(appConfig) {
    super(appConfig)

    // Perform preflight checks before initialization
    this.preflightChecks()

    // Baseline abuse rate limiting is enforced per service at the reverse proxy.
    // See:
    // - proxy/nginx.conf.template.hybrid.relaxed
    // - proxy/nginx.conf.template.hybrid.strict
    //
    // The limiters wired below are route-specific application controls and
    // defense-in-depth layers, not the primary system-wide throttling mechanism.
    const RL = createCoreRateLimits(this.appConfig, rateLimit, normalizeSnowflakeId)
    this.LoginStartRateLimit               = RL.LoginStartRateLimit
    this.LoginStartGlobalIpRateLimit       = RL.LoginStartGlobalIpRateLimit
    this.applyLoginRateLimit               = RL.applyLoginRateLimit
    this.RecoveryStartRateLimit            = RL.RecoveryStartRateLimit
    this.RecoveryStartGlobalIpRateLimit    = RL.RecoveryStartGlobalIpRateLimit
    this.RecoveryVerifyRateLimit           = RL.RecoveryVerifyRateLimit
    this.RecoveryResetRateLimit            = RL.RecoveryResetRateLimit
    this.applyRecoveryRateLimit            = RL.applyRecoveryRateLimit

    this.VerificationStartRateLimit        = RL.VerificationStartRateLimit
    this.VerificationStartGlobalIpRateLimit= RL.VerificationStartGlobalIpRateLimit
    this.VerificationVerifyRateLimit       = RL.VerificationVerifyRateLimit
    this.applyVerificationRateLimit        = RL.applyVerificationRateLimit

    // Outcome-aware create rate limiter
    this.applyCreateOutcomeRateLimit       = RL.applyCreateOutcomeRateLimit
  }

  /**
   * Preflight checks for Core node environment variables
   *
   * Validates that critical environment variables are not set to development defaults
   * in production environments. Checks Core-specific secrets like hCaptcha keys.
   *
   * @override
   *
   * @returns {void}
   *
   * @throws {Error} If critical environment variables are set to development defaults in production
   *
   * @sideeffects
   * - Reads from: process.env.NODE_ENV, process.env.API_MS_SECURE_KEY, process.env.API_HCAPTCHA_SECRET
   * - May exit process if validation fails in release or release-candidate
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
      'API_HCAPTCHA_SECRET',
      'API_JWT_SECRET',
      'API_ENTRA_TENANT_ID',
      'API_ENTRA_CLIENT_ID',
      'API_ENTRA_CLIENT_SECRET',
      'API_MAIL_SENDER_SECURITY',
      'API_MAIL_SENDER_NOTIFICATIONS'
    ]

    for (const envVar of envVars) {
      const value = process.env[envVar]
      const trimmedValue = value?.trim() || ''

      // Check if value is empty (blocker for both release and release-candidate)
      if (!value || trimmedValue === '') {
        LogErr('Core', __filename, `CRITICAL: ${envVar} is not set. Application cannot start.`)
        process.exit(1)
      }

      // Check if value includes 'REPLACE' (blocker for both release and release-candidate)
      if (value.includes('REPLACE')) {
        LogErr('Core', __filename, `CRITICAL: ${envVar} contains prohibited value. Application cannot start.`)
        process.exit(1)
      }

      // Check for specific default values (exact match) - blocker for both release and release-candidate
      if (value === '0x0000000000000000000000000000000000000000' || value === '00000000-0000-0000-0000-000000000000') {
        LogErr('Core', __filename, `CRITICAL: ${envVar} is set to development default. Application cannot start.`)
        process.exit(1)
      }

      // Check for .dev@ domain - blocker for release only (release-candidate legitimately uses .dev domains)
      const isRelease = process.env.NODE_ENV === 'release'
      if (value.includes('.dev@')) {
        if (isRelease) {
          LogErr('Core', __filename, `CRITICAL: ${envVar} contains development domain. Application cannot start in release.`)
          process.exit(1)
        } else {
          LogWarn('Core', __filename, `WARNING: ${envVar} contains development domain. Allowed in release-candidate but must be changed for release.`)
        }
      }
    }
  }

  /**
   * Initializes the Core APIware instance
   *
   * Registers middleware (file upload limits), registers all HTTP endpoints, and calls parent initialization.
   * This method is called during application startup to set up the Express route handlers.
   *
   * @override
   *
   * @sideeffects
   * - Registers file upload middleware (10MB limit)
   * - Registers 12 HTTP endpoints
   * - Calls parent APIware_t initialization (registers healthcheck endpoint)
   */
  initialize()
  {
    this.register_Middleware()
    this.register_Endpoints()
    super.register_Endpoints()

    super.initialize()
  }

  /**
   * Registers Express middleware for the Core node
   *
   * Configures file upload middleware with a 10MB size limit. This applies to all endpoints
   * that accept file uploads (e.g., user avatar/banner, content icon/banner).
   *
   * @sideeffects
   * - Registers express-fileupload middleware with 10MB file size limit
   * - Calls parent register_Middleware() to register CORS, JSON parsing, etc.
   */
  register_Middleware()
  {
    super.register_Middleware()

    // Generate correlation ID for all requests (entrypoint node)
    this.express.use(this.middleware.generateCorrelationId.bind(this.middleware))

    // Log full request details with correlation ID for entrypoint endpoints
    this.express.use(this.middleware.logFullRequestWithCorrelationId.bind(this.middleware))

    // file upload limitations
    this.express.use(fileUpload({
      limits: { fileSize: 10 * MEGABYTE_OFFSET }
    }))
  }

  /**
   * Registers all HTTP endpoints for the Core node
   *
   * Registers 11 endpoints covering health checks, content creation, updates,
   * authentication (login, refresh, recovery, reset), email verification, and 2FA management.
   * Each endpoint has a specific middleware chain for security, validation, and processing.
   *
   * Endpoints registered:
   * - GET /api/v1/core/healthcheck/all - Health check for all nodes
   * - POST /api/v1/core/create - Create users or content
   * - POST /api/v1/core/update - Update user profiles
   * - POST /api/v1/core/access/login - User login with 2FA support
   * - POST /api/v1/core/access/refresh - Refresh access JWT
   * - POST /api/v1/core/access/recovery - Password recovery flow
   * - POST /api/v1/core/access/reset - Password reset (via old password or recovery code)
   * - POST /api/v1/core/verify/email - Email verification for account creation
   * - POST /api/v1/core/2fa/enroll - Enroll in 2FA (TOTP or email)
   * - POST /api/v1/core/2fa/remove - Remove 2FA from account
   * - POST /api/v1/core/2fa/login/email - Request email OTP for 2FA login
   *
   * @sideeffects
   * - Registers Express route handlers with middleware chains
   */
  register_Endpoints()
  {
    // Allow POST for healthcheck/all so callers can send JSON bodies
    // with optional flags (e.g., { flags: { isSystemHydratedCheck: true } }).
    this.express.get('/api/v1/core/healthcheck/all',
      /* Processing */
      this.healthCheckAllNodes.bind(this))

    this.express.post(`/api/v1/core/create`,
      /* Security */
      this.preventMalformedHCaptcha.bind(this),
      this.verifyHCaptchaToken.bind(this),
      /* Parsing */
      this.performURLParsing.bind(this),
      this.performConfigParsing.bind(this),
      this.performImagePathParsing.bind(this),
      this.performFileParsing.bind(this),
      /* Security/Prevention */
      this.preventMissingEmailCode.bind(this),
      this.preventInvalidEmailCode.bind(this),
      this.preventMissingAuthToken.bind(this),
      this.preventInvalidAuthToken.bind(this),
      this.preventIncorrectAuthTokenAJWT.bind(this),
      /* Outcome-aware Create Cooldown (success: 30m, failure: 2m)
       * Content creation must be keyed by authenticated UUID, so this runs after auth validation.
       * User creation still falls back to non-auth identifiers handled by the limiter. */
      this.applyCreateOutcomeRateLimit.bind(this),
      this.preventWithActiveSuspension.bind(this),
      this.checkCredentialCompliance.bind(this),
      this.preventInvalidInviteCode.bind(this),
      this.preventInvalidAccessLevelSelection.bind(this),
      this.preventInvalidContentFeatures.bind(this),
      this.preventLanguagePolicyViolation.bind(this),
      /* Processing */
      this.handleCreateContentIdViaCrypto.bind(this),
      this.handleCreateFilesViaCDNIN.bind(this),
      this.handleCreateSessionBatchDataViaSession.bind(this),
      this.handleCreateJWTsViaCrypto.bind(this),
      this.handleCreateDocViaMDBIN.bind(this),
      this.handleCreateLinksViaCDNIN.bind(this),
      this.handleCreateViaSession.bind(this),
      this.handleUpdateMDBINDocAICS.bind(this),
      this.handleUpdateStorageWithNewAICS.bind(this))

    this.express.post('/api/v1/core/update',
      /* Security/Prevention */
      this.preventMissingAuthToken.bind(this),
      this.preventInvalidAuthToken.bind(this),
      this.preventIncorrectAuthTokenAJWT.bind(this),
      this.preventWithActiveSuspension.bind(this),
      this.preventNonUserDocumentUpdating.bind(this),
      /* Parsing */
      this.performURLParsing.bind(this),
      this.performConfigParsing.bind(this),
      this.performImagePathParsing.bind(this),
      this.performFileParsing.bind(this),
      /* Processing */
      this.handleCreateFilesViaCDNIN.bind(this),
      this.handleCreateLinksViaCDNIN.bind(this),
      this.determineMDBINDocUploadPayload.bind(this),
      this.handleUpdateViaMDBIN.bind(this),
      this.handleUpdateViaSession.bind(this))

    this.express.post('/api/v1/core/access/login',
      /* Rate Limit */
      this.applyLoginRateLimit.bind(this),
      /* Security */
      this.preventRestrictedAccountLoginOutsideTrustedNetwork.bind(this),
      /* Processing */
      this.handleUserLoginCredentials.bind(this),
      this.check2FAStatusAfterCredentialsValidated.bind(this),
      this.handleUserLoginMFA.bind(this),
      this.handleSuccessfulLogin.bind(this))

    this.express.post('/api/v1/core/access/login/release-devices',
      /* Rate Limit */
      this.applyLoginRateLimit.bind(this),
      /* Processing */
      this.handleReleaseLoginDevices.bind(this))

    this.express.post('/api/v1/core/access/refresh',
      /* Security/Prevention */
      this.preventMissingAuthToken.bind(this),
      this.preventInvalidAuthToken.bind(this),
      this.preventIncorrectAuthTokenSJWT.bind(this),
      this.preventWithActiveSuspension.bind(this),
      /* Processing */
      this.handleAJWTRefresh.bind(this))

    this.express.post('/api/v1/core/access/logout',
      /* Security/Prevention */
      this.preventMissingAuthToken.bind(this),
      this.preventInvalidAuthToken.bind(this),
      this.preventIncorrectAuthTokenSJWT.bind(this),
      /* Processing */
      this.handleUserLogout.bind(this))

    this.express.post('/api/v1/core/access/recovery',
      /* Rate Limit */
      this.applyRecoveryRateLimit.bind(this),
      /* Processing */
      this.handleUserRecovery.bind(this))

    this.express.post('/api/v1/core/access/reset',
      /* Rate Limit */
      this.RecoveryResetRateLimit.bind(this),
      /* Security - only enforce auth for 'reset' context, not 'recovery' */
      (req, res, next) => req.headers.context === 'recovery' ? next() : this.preventMissingAuthToken(req, res, next),
      (req, res, next) => req.headers.context === 'recovery' ? next() : this.preventInvalidAuthToken(req, res, next),
      (req, res, next) => req.headers.context === 'recovery' ? next() : this.preventIncorrectAuthTokenAJWT(req, res, next),
      /* Processing */
      this.handleUserPasswordReset.bind(this))

    this.express.post('/api/v1/core/verify/email',
      /* Rate Limit */
      this.applyVerificationRateLimit.bind(this),
      /* Processing */
      this.handleEmailVerification.bind(this))

    // 2FA endpoint (unified enroll/confirm, header-driven action context)
    this.express.post('/api/v1/core/2fa/enroll',
      /* Security */
      this.preventMissingAuthToken.bind(this),
      this.preventInvalidAuthToken.bind(this),
      this.preventIncorrectAuthTokenAJWT.bind(this),
      this.preventWithActiveSuspension.bind(this),
      /* Doc Fetch */
      this.fetchUserDocFor2FA.bind(this),
      /* Prevention */
      this.preventInvalid2FAActionContext.bind(this),
      this.prevent2FAAlreadyEnrolled.bind(this),
      this.preventInvalid2FAMethodContext.bind(this),
      /* Processing */
      this.handle2FAEnrollViaContext.bind(this),
      this.handle2FAConfirmViaContext.bind(this))

    this.express.post('/api/v1/core/2fa/remove',
      /* Security */
      this.preventMissingAuthToken.bind(this),
      this.preventInvalidAuthToken.bind(this),
      this.preventIncorrectAuthTokenAJWT.bind(this),
      this.preventWithActiveSuspension.bind(this),
      /* Doc Fetch */
      this.fetchUserDocFor2FA.bind(this),
      /* Prevention */
      this.preventInvalid2FAMethodContext.bind(this),
      /* Processing */
      this.handle2FARemoval.bind(this))

    this.express.post('/api/v1/core/2fa/login/email',
      /* Security */
      this.preventNonPendingLogin.bind(this),
      this.preventIntentMismatch.bind(this),
      /* Processing */
      this.handle2FALoginEmailOTP.bind(this))
  }

  /**
   * Retrieves App Invite Code Sets from MDBIN and loads them into memory
   *
   * Called during application initialization to populate the AppInviteCodeSets storage array.
   * This enables invite code validation during user account creation when INVITE_ONLY_MODE is enabled.
   * The codes are stored in memory for fast lookup during account creation.
   *
   * @returns {Promise<void>} Resolves when codes are loaded or on error
   *
   * @sideeffects
   * - Reads from: MDBIN node /api/v1/mdbin/query (context: 'appinvitecodeset')
   * - Writes to: this.appConfig.storage.AppInviteCodeSets (appends all retrieved code sets)
   * - Makes HTTP requests to: MDBIN node
   *
   * @example
   * // Called during app startup
   * await apiware.RetrieveAppInviteTokensFromMDBIN()
   */
  // Initialization
  async RetrieveAppInviteTokensFromMDBIN() // perform bind on this method to ensure proper instance
  {
    const {
      API_PROTO,
      API_META_VERSION,
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/${API_META_VERSION}/mdbin/query/`
    const REQ_HDR = {
      headers: {
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        context:         'appinvitecodeset'
      }
    }
    const REQ_BODY = {
      findType:   'multi',
      queryDepth: 'unsecured',
      filterBy:   {}
    }

    LogInfo(
      this?.appConfig?.meta?.name,
      __filename,
      'Retrieving user app invite keys...',
      REQ_URI)

    // Retry logic: MDBIN needs to be ready and connected to MDB
    // Retry up to 50 times with 5-second intervals
    // Stops retrying once data is successfully received
    const maxRetries = 50
    const retryDelay = 5000 // 5 seconds

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Retrieve the codes from the database
        const response = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
        const { payload=undefined } = response.data['PubSub Response']

        // Store the documents into memory
        const isValidPayload = payload && Array.isArray(payload) && payload.length > 0
        if (isValidPayload) {
          this.appConfig.storage.AppInviteCodeSets.push(...payload)
          LogInfo(
            this?.appConfig?.meta?.name,
            __filename,
            `Successfully loaded ${payload.length} App Invite Code Set(s) with ${payload.reduce((sum, doc) => sum + (doc?.inviteCodes?.length || 0), 0)} total invite codes.`)
          return // Success - exit retry loop
        } else {
          // Startup path: no res object exists here; empty payload is not fatal.
          LogWarn(this?.appConfig?.meta?.name, __filename, `MDBIN responded with empty payload for invite codes (attempt ${attempt}/${maxRetries}).`)
          if (attempt < maxRetries) {
            LogInfo(this?.appConfig?.meta?.name, __filename, `Retrying in ${retryDelay/1000}s...`)
            await new Promise(resolve => setTimeout(resolve, retryDelay))
          }
        }
      } catch (err) {
        const errMsg = err.response?.data?.['PubSub Response']?.header?.message || err.message || 'Unknown error'

        if (attempt < maxRetries) {
          LogWarn(
            this?.appConfig?.meta?.name,
            __filename,
            `Failed to retrieve App Invite Code Set document from database (attempt ${attempt}/${maxRetries}). Reason: ${errMsg}. Retrying in ${retryDelay/1000}s...`)
          await new Promise(resolve => setTimeout(resolve, retryDelay))
        } else {
          // Final attempt failed
          LogErr(
            this?.appConfig?.meta?.name,
            __filename,
            `Failed to retrieve App Invite Code Set document from database after ${maxRetries} attempts. Reason: ${errMsg}. Core will start but invite code validation may fail.`)
        }
      }
    }
  }

  /* MIDDLEWARE */

  /**
   * Health check endpoint that verifies all microservice nodes are operational
   * and (optionally) that Core's in-memory storage is hydrated.
   *
   * Checks the health status of all dependent microservices (Stream, MDBIN, Crypto, PayIn, CDNIN, Session, Chat)
   * by making GET requests to each node's healthcheck endpoint. Returns an aggregate status indicating
   * whether all nodes are healthy (READY) or if any are unhealthy (DEGRADED).
   *
   * Additionally, Core verifies that its in-memory storage has been hydrated from MDB:
   *   - this.appConfig.storage.AppInviteCodeSets (invite code sets for invite-only mode)
   * If invite codes are not yet loaded, the endpoint returns payload.status = 'DEGRADED'
   * and payload.message explaining that the system is still hydrating.
   *
   * Endpoint: GET /api/v1/core/healthcheck/all
   *           POST /api/v1/core/healthcheck/all
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @returns {void} Sends HTTP response with aggregate health status
   *
   * @sideeffects
   * - Makes HTTP GET requests to: Stream, MDBIN, Crypto, PayIn, CDNIN, Session, Chat healthcheck endpoints
   * - Reads from: this.appConfig.storage (Users, AppInviteCodeSets) when hydration flag is enabled
   * - Logs health check results for each node and hydration status
   *
   * @example
   * GET /api/v1/core/healthcheck/all
   * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, payload: { status: "READY" | "DEGRADED", message: "..." } } }
   */
  async healthCheckAllNodes(req,res)
  {
    const {
      API_META_VERSION,
      API_STREAM_ADDR,   API_STREAM_PORT,
      API_MDBIN_ADDR,    API_MDBIN_PORT,
      API_CRYPTO_ADDR,   API_CRYPTO_PORT,
      API_PAYIN_ADDR,    API_PAYIN_PORT,
      API_CDNIN_ADDR,    API_CDNIN_PORT,
      API_SESSION_ADDR,  API_SESSION_PORT,
      API_CHAT_ADDR,     API_CHAT_PORT
    } = process.env

    let endpoints = {
      stream:   `http://${API_STREAM_ADDR}:${API_STREAM_PORT}/api/${API_META_VERSION}/stream/healthcheck/`,
      mdbin:    `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/${API_META_VERSION}/mdbin/healthcheck/`,
      crypto:   `http://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/${API_META_VERSION}/crypto/healthcheck/`,
      payin:    `http://${API_PAYIN_ADDR}:${API_PAYIN_PORT}/api/${API_META_VERSION}/payin/healthcheck/`,
      cdnin:    `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/${API_META_VERSION}/cdnin/healthcheck/`,
      session:  `http://${API_SESSION_ADDR}:${API_SESSION_PORT}/api/${API_META_VERSION}/session/healthcheck/`,
      chat:     `http://${API_CHAT_ADDR}:${API_CHAT_PORT}/api/${API_META_VERSION}/chat/healthcheck/`,
    }

    let reportingHealthy = [], reportingUnhealthy = []

    LogDebug(this?.appConfig?.meta?.name, __filename, 'Healthcheck all nodes called.', { 'x-request-id': res.locals.correlationId, endpoints })

    for (let endpoint in endpoints)
    {
      try
      {
        LogDebug(this.appConfig?.meta?.name, __filename, `Checking connection at: ${endpoints[endpoint]}`, { 'x-request-id': res.locals.correlationId })

        await axios.get(endpoints[endpoint], { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': res.locals.correlationId } })
          .then(result =>
          {
            const payload = result?.data?.['PubSub Response']?.payload || {}
            const nodeStatus = payload.status || 'UNKNOWN'

            if (nodeStatus === 'READY')
            {
              LogDebug(this?.appConfig?.meta?.name, __filename, `Healthy status reported from ${endpoint} node!`, { 'x-request-id': res.locals.correlationId, payload })
              reportingHealthy.push(endpoint)
            }
            else
            {
              LogWarn(this?.appConfig?.meta?.name, __filename, `Degraded or unknown status reported from ${endpoint} node!`, { 'x-request-id': res.locals.correlationId, payload })
              reportingUnhealthy.push(endpoint)
            }
          })
          .catch(err =>
          {
            LogWarn(this?.appConfig?.meta?.name, __filename, `Unhealthy status reported from ${endpoint} node!`, { 'x-request-id': res.locals.correlationId, error: err })
            reportingUnhealthy.push(endpoint)
          })
      } catch (err)
      {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Something went wrong attempting to communicate with node!', { 'x-request-id': res.locals.correlationId, error: err })
        reportingUnhealthy.push(endpoint)
      }
    }

    // Evaluate Core's own hydration as part of overall health
    const isCoreHydrated = this?.appConfig?.storage?.AppInviteCodeSets?.length > 0
    const inPlaywrightMode = process.env?.API_PLAYWRIGHT_MODE === 'true'
    if (inPlaywrightMode && !isCoreHydrated) { reportingUnhealthy.push('core') } else { reportingHealthy.push('core') }

    LogDebug(this?.appConfig?.meta?.name, __filename, 'Results below:', {
      reportingHealthy,
      reportingUnhealthy
    })

    const isReady = reportingUnhealthy.length === 0
    const code    = isReady ? 200 : 503
    const status  = isReady ? 'READY' : 'DEGRADED'
    const message = isReady ? 'System ready.' : 'Not all nodes are reporting in good condition!'

    !isReady && LogWarn(this?.appConfig?.meta?.name, __filename, 'System is not ready!', { 'x-request-id': res.locals.correlationId, reportingHealthy, reportingUnhealthy })

    return res.status(200).send({
      "PubSub Response": {
        header: {
          status:  'Success',
          code:    200,
          message: 'Core healthcheck executed successfully.',
          pid:     process.pid
        },
        payload: { code, status, message }
      }
    })
  }

  /**
   * Validates user credential compliance for account creation
   *
   * Enforces credential requirements for user account creation: email format, username length/format,
   * password complexity, and invite code format. Only applies to user creation context.
   *
   * Requirements:
   * - Email: Valid email format
   * - Username: 1-20 alphanumeric characters
   * - Password: Minimum 6 characters, at least 1 uppercase, 1 lowercase, 1 number, 1 special character
   * - Invite Code: Format "XXXXXXXX-XXXXXXXX" (8 alphanumeric chars, dash, 8 alphanumeric chars)
   * - Age Verification: is18Plus must be true (user confirms they are 18+)
   * - Terms of Service: tosAgreed must be true (user agrees to TOS)
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware to apply)
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.user.identifier.username - Username to validate
   * @param {string} res.locals.configObject.user.secured.credentials.email - Email to validate
   * @param {string} res.locals.configObject.user.secured.credentials.password - Password to validate
   * @param {string} res.locals.configObject.meta.inviteCode - Invite code to validate
   * @param {boolean} res.locals.configObject.meta.is18Plus - Age verification flag (must be true)
   * @param {boolean} res.locals.configObject.meta.tosAgreed - Terms of Service agreement flag (must be true)
   *
   * @returns {void} Calls next() if credentials are compliant, or sends 400 error response
   *
   * @throws {400} Bad Request - One or more credentials do not meet requirements
   *
   * @sideeffects
   * - Reads from: res.locals.configObject
   *
   * @example
   * // Valid credentials pass through
   * // Invalid credentials return 400 with complianceErrors array
   */
  checkCredentialCompliance(req,res,next)
  {
    const { context=undefined } = req.headers

    // Skip if not User creation
    if(context !== 'user')
      return next()

    const isInviteCodeRequired = process.env.INVITE_ONLY_MODE === 'true'

    /* Email Requirements
      > Just be a normal email?
    */
    /* Username Requirements
      > username is 1-20 characters
      > alphanumerics
    */
    /* Password Requirements
      > Min 6 characters
      > At least 1 uppercase
      > At least 1 lowercase
      > 1 number
      > 1 special character
    */
    const emailRegex      = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    const usernameRegex   = /^[a-zA-Z0-9]{1,20}$/
    const passwordRegex   = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/
    const inviteCodeRegex = /^[a-zA-Z0-9]{8}-[a-zA-Z0-9]{8}$/

    const { username }        = res.locals?.configObject?.user?.identifier
    const { email, password } = res.locals?.configObject?.user?.secured?.credentials
    const { inviteCode, is18Plus, tosAgreed } = res.locals?.configObject?.meta || {}

    let complianceErrors = []
    /* Execute the regular expression tests */
    const emailCompliant      = emailRegex.test(email)
    const usernameCompliant   = usernameRegex.test(username)
    const passwordCompliant   = passwordRegex.test(password)
    const inviteCodeCompliant = inviteCodeRegex.test(inviteCode)

    /* Legal Compliance Checks */
    const is18PlusCompliant   = is18Plus === true
    const tosAgreedCompliant  = tosAgreed === true

    if (!emailCompliant)      complianceErrors.push("Email is not compliant.")
    if (!usernameCompliant)   complianceErrors.push("Username is not compliant.")
    if (!passwordCompliant)   complianceErrors.push("Password is not compliant.")
    if (isInviteCodeRequired && !inviteCodeCompliant)
      complianceErrors.push("Invite-Code is not compliant.")
    if (!is18PlusCompliant)   complianceErrors.push("Age verification (18+) is required.")
    if (!tosAgreedCompliant)  complianceErrors.push("Terms of Service agreement is required.")

    // If compliance errors present, report it out
    if(complianceErrors.length > 0)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Data is not in compliance.',
        complianceErrors)
      return res.status(400).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    400,
            message: 'Data is not in compliance.',
            pid:     process.pid
          },
          err: complianceErrors
        }
      })
    }

    // Continue if all is good
    return next()
  }

  /**
   * Ensures an email verification creation code is present for user creation
   *
   * Validates that an emailCreationCode is provided in the request config for user account creation.
   * This code is obtained from the email verification flow (/api/v1/core/verify/email with context='verify').
   * Only enforced for user creation context; skips validation for other contexts.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware to apply)
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.meta.emailCreationCode - Email verification creation code
   *
   * @returns {void} Calls next() if code is present, or sends 400 error response
   *
   * @throws {400} Bad Request - Missing emailCreationCode in request
   *
   * @sideeffects
   * - Reads from: res.locals.configObject.meta.emailCreationCode
   * - Writes to: res.locals.emailCreationCode (stores code for next middleware)
   *
   * @example
   * // Valid: emailCreationCode present in configObject.meta
   * // Invalid: Missing emailCreationCode returns 400
   */
  preventMissingEmailCode(req,res,next)
  {
    const { context } = req.headers

    // Only enforce for user creation
    if (context !== 'user')
      return next()

    // Bypass if Playwright Mode
    if (process.env.API_PLAYWRIGHT_MODE === 'true') {
      LogInfo(this?.appConfig?.meta?.name, __filename, 'Playwright Mode: Bypassing Missing Email Code Check.', { 'x-request-id': res.locals.correlationId })
      return next()
    }

    const emailCreationCode = res?.locals?.configObject?.meta?.emailCreationCode

    if (!emailCreationCode)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Missing email creation verification code for user creation.')

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Email verification required before account creation.',
            pid:     process.pid
          }
        }
      })
    }

    res.locals.emailCreationCode = emailCreationCode
    return next()
  }

  /**
   * Validates the email creation code against the in-memory verification store
   *
   * Verifies that the provided emailCreationCode matches the code stored in the EmailVerificationRequests cache
   * for the given email address. Codes expire after 10 minutes. On successful validation, marks the user
   * as email-verified in the config object and consumes the verification entry to prevent reuse.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware to apply)
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.user.secured.credentials.email - Email address to verify
   * @param {string} res.locals.emailCreationCode - Email creation code from previous middleware
   *
   * @returns {void} Calls next() if code is valid, or sends 400 error response
   *
   * @throws {400} Bad Request - Invalid email, missing code, expired code, or code mismatch
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.EmailVerificationRequests[emailNorm]
   * - Writes to: res.locals.configObject.user.status.flags.isEmailVerified (sets to true with timestamp)
   * - Deletes from: this.appConfig.cache.EmailVerificationRequests[emailNorm] (consumes entry)
   *
   * @example
   * // Valid: Code matches and is not expired
   * // Invalid: Code expired, missing, or mismatch returns 400
   */
  preventInvalidEmailCode(req,res,next)
  {
    const { context } = req.headers

    // Only enforce for user creation
    if (context !== 'user')
      return next()

    // Bypass if Playwright Mode
    if (process.env.API_PLAYWRIGHT_MODE === 'true') {
      LogInfo(this?.appConfig?.meta?.name, __filename, 'Playwright Mode: Bypassing Invalid Email Code Check.', { 'x-request-id': res.locals.correlationId })
      // Manually set verification status
      try {
        const pubsubClock = new PubSubClock_t(this.appConfig)
        const verifiedFlag = {
          content:   true,
          dateEpoch: pubsubClock.getDateTimeAsEpoch(),
          suid:      null
        }

        const prevStatus = res?.locals?.configObject?.user?.status || {}
        const prevFlags  = prevStatus.flags || {}

        res.locals.configObject.user.status = {
          ...prevStatus,
          flags: {
            ...prevFlags,
            isEmailVerified: verifiedFlag
          }
        }
      } catch (err) {
        LogErr(
          this?.appConfig?.meta?.name,
          __filename,
          'Failed to stamp isEmailVerified flag on new user config (PW Mode).',
          err)
      }
      return next()
    }

    const email = res?.locals?.configObject?.user?.secured?.credentials?.email
    const creationCode = res?.locals?.emailCreationCode

    const normalizeEmail = (value) =>
      (value || '').toString().trim().toLowerCase()

    const emailNorm = normalizeEmail(email)

    if (!emailNorm || !creationCode)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Invalid email or missing creation code during user creation.',
        { email })

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Invalid email verification state.',
            pid:     process.pid
          }
        }
      })
    }

    const store = this.appConfig.cache.EmailVerificationRequests
    const entry = store[emailNorm]

    if (!entry || !entry.accountCreationCode)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'No email verification entry for provided email during user creation.',
        { email: emailNorm })

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Email verification code has expired or is invalid.',
            pid:     process.pid
          }
        }
      })
    }

    const expired = (Date.now() - (entry?.issuedAtEpoch || 0)) > (10 * 60 * 1000)
    if (expired)
    {
      delete store[emailNorm]
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Email creation code expired for email.',
        { email: emailNorm })

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Email verification expired. Please verify again.',
            pid:     process.pid
          }
        }
      })
    }

    if (entry.accountCreationCode !== creationCode)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Email creation code mismatch.',
        { email: emailNorm })

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Invalid email verification code.',
            pid:     process.pid
          }
        }
      })
    }

    // Mark email as verified on the config object for the new user doc
    try {
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const verifiedFlag = {
        content:   true,
        dateEpoch: pubsubClock.getDateTimeAsEpoch(),
        suid:      null
      }

      const prevStatus = res?.locals?.configObject?.user?.status || {}
      const prevFlags  = prevStatus.flags || {}

      res.locals.configObject.user.status = {
        ...prevStatus,
        flags: {
          ...prevFlags,
          isEmailVerified: verifiedFlag
        }
      }
    } catch (err) {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Failed to stamp isEmailVerified flag on new user config.',
        err)

      return res.status(500).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    500,
            message: 'Internal server error preparing user document.',
            pid:     process.pid
          }
        }
      })
    }

    // Consume the entry so it cannot be reused
    delete store[emailNorm]

    return next()
  }

  /**
   *
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  async handleLinkUpdateViaCDNIN(req,res,next)
  {
    // const { context } = req.headers
    // let xuid          = context === 'content' ? res.locals?.snowflakeID : res.locals?.authTokenContents?.ids?.uuid
    // const files       = res?.locals?.imageFiles

    // const requestTypeImgTypeTuple = context === 'content' ? ['icon', 'banner'] : ['avatar', 'banner']

    // // TODO: Formulate the request to CDNIN for image symbolic linking.
    // //       content: icon
    // //       user: avatar/banner

    // const { API_CDNIN_ADDR, API_CDNIN_PORT } = process.env
    // const REQ_URL = `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/v1/cdnin/create/link`
    // const REQ_HDR = {
    //   headers: {
    //     'ms-secure-key': API_MS_SECURE_KEY
    //   }
    // }
    // let REQ_BODY = {/* Defined below in file-loop */}

    // // Iterate over the set of image files
    // var idx = 0 // 0: primary, 1: secondary
    // for (const file of files) {
    //   REQ_BODY = {
    //     source:      res.locals.imagePATHs[idx],
    //     destination: `/${context}/${xuid}/${requestTypeImgTypeTuple[idx]}/latest.png`
    //   }
    //   const response = await axios.post(REQ_URL, REQ_BODY, REQ_HDR)
    // }

    return next()
  }

  /**
   *
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  /**
   * Validates user access level for content creation
   *
   * Ensures that the user's access level is sufficient to create a content with the requested
   * access level restriction. Queries the Session node to get the user's current access level,
   * checking for expiration. Only applies to content creation context.
   *
   * Access levels: -1 (guest), 0 (tier 1), 1 (tier 2), 2 (tier 3), 3 (tier 4), 4 (tier 5), 5 (tier 6)
   * Users can only create content with access levels equal to or lower than their own level.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'content' for this middleware)
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents
   * @param {string} res.locals.authTokenContents.ids.uuid - User UUID
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {number} res.locals.configObject.content.preferences.content.accessLevel - Requested content access level
   *
   * @returns {void} Calls next() if access level is sufficient, or sends error response
   *
   * @throws {400} Bad Request - User access level insufficient for requested content access level
   * @throws {500} Internal Server Error - Failed to query user from Session node
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.ids.uuid, res.locals.configObject.content.preferences.content.accessLevel
   * - Emits socket events: 'query#user' (queries Session node for user document)
   *
   * @example
   * // Valid: User has access level 2, requests content with access level 1
   * // Invalid: User has access level 0, requests content with access level 2 returns 400
   */
  /**
   * Validates that user has sufficient access level to create content with the requested access restriction
   *
   * Queries the Session node to retrieve the user's current access level and checks if it's sufficient
   * to create a content with the requested access level restriction. Also checks if the user's access
   * level has expired. Only applies to content creation context.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'content' for this middleware)
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents, including `ids.uuid`
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {number} res.locals.configObject.content.preferences.content.accessLevel - Requested content access level
   *
   * @returns {void} Calls next() if user has sufficient access level, or sends 400/500 error
   *
   * @throws {400} Bad Request - User's access level is insufficient for requested content access level
   * @throws {500} Internal Server Error - Failed to query user from Session node
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.ids.uuid, res.locals.configObject.content.preferences.content.accessLevel
   * - Emits socket events: 'query#user' (queries Session node for user document)
   *
   * @example
   * // Valid: User has access level >= requested content access level
   * // Invalid: User's access level is insufficient returns 400
   */
  preventInvalidAccessLevelSelection(req,res,next)
  {
    const { context } = req.headers

    // Skip - access level only checked for Content 'context' creation
    if (context !== 'content')
      return next()

    // Leverage the ID present in the authentication token
    const query = {
      query: { _id: res?.locals?.authTokenContents?.ids?.uuid },
      filter: {}
    }

    // Used to confirm access-level has not expired
    const isAccessExpiredCheck = (doc) => {
      // Retrieve PubSub time structure
      const pubsubClock = new PubSubClock_t(this.appConfig)

      // Retrieve necessary vars
      const accessEpoch = doc?.status?.access?.expirationEpoch
      const accessExp   = normalizeSnowflakeId(accessEpoch, 'number')
      const currentTime = pubsubClock.getDateTimeAsEpoch()

      // If expiration is -1, never systematically restore permissions &
      // do not have them be apart of permission restoration list
      if (accessExp === -1)
      { return false }

      // Take away current time from future time to determine if current time
      // has surpassed future time.
      const epochTimeRemaining = accessExp - currentTime
      const isExpired = epochTimeRemaining <= 0

      return isExpired
    }

    // Fetch user document given OD
    // Note: Is this necessary anymore as Core is now a client of Session?
    const sessionSocketRef = this.appConfig.childComps.session.client
    try {
      sessionSocketRef?.emit(`query#user`, query, doc => {
        // Fetching latest access level
        let userAccessLevel = doc?.status?.access?.level

        // Correct level upon expiration
        const isAccessExpired = isAccessExpiredCheck(doc)
        if (isAccessExpired) { userAccessLevel = -1 } // defaulting to guest upon expiration

        // Preventing unfound access level
        if (typeof userAccessLevel !== 'number')
        {
          LogErr('Core', 'Core_APIware_t.js', 'Failed to query user from session... Exiting', { 'x-request-id': res.locals.correlationId })
          return res.status(500).send({
            'PubSub Response': {
              header: {
                code: 500,
                status: 'Error',
                message: 'Failed to query user internally.'
              }
            }
          })
        }

        // Valid access level for creation?
        // Aka. Does the user possess an access level equal-to or higher-than that of what they selected?
        const reqContentAccessLevel   = res.locals.configObject?.content?.preferences?.content?.accessLevel
        const validContentAccessRestrictionLevel = userAccessLevel >= reqContentAccessLevel

        // Prevent invalid content-access restriction if user does not possess the proper access level
        if (!validContentAccessRestrictionLevel)
        {
          return res.status(400).send({
            'PubSub Response': {
              header: {
                code:    400,
                status:  'Error',
                message: 'Bad User/Content access-level provided for Content creation.',
                pid:     process.pid
              }
            }
          })
        }

        // If all is good, continue
        return next()
      })
    } catch (_err) {
      LogErr('Core', 'Core_APIware_t.js', 'Failed to communicate with internal services.', { 'x-request-id': res.locals.correlationId })
      res.status(500).send({
        'PubSub Response': {
          header: {
            code: 500,
            status: 'Error',
            message: 'Failed to communicate with internal services.'
          }
        }
      })
    }
  }

  /**
   * Enforces content feature restrictions based on user access level
   *
   * Validates and restricts content features based on the user's access level. Queries the Session
   * node to get the user's access level, then enforces feature restrictions:
   * - Tier 1 (0): Can create group/stream content, limited features
   * - Tier 2 (1)+: Visibility controls, chat settings
   * - Tier 3 (2)+: Monetization features (currently disabled)
   * - Tier 4 (3)+: Advanced safety features, follower age restrictions, VOD settings
   *
   * Modifies the content config object to enforce restrictions, defaulting restricted features
   * to safe values. Only applies to content creation context.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'content' for this middleware)
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents
   * @param {string} res.locals.authTokenContents.ids.uuid - User UUID
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {Object} res.locals.configObject.content.preferences.content - Content preferences (modified by this middleware)
   *
   * @returns {void} Calls next() if user has minimum access level, or sends 400 error
   *
   * @throws {400} Bad Request - User is guest (access level < 0), cannot create content
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.ids.uuid, res.locals.configObject.content.preferences.content
   * - Writes to: res.locals.configObject.content.preferences.content (enforces feature restrictions)
   * - Emits socket events: 'query#user' (queries Session node for user document)
   *
   * @example
   * // Valid: User has tier 1+ access, features restricted based on level
   * // Invalid: Guest user (access level < 0) returns 400
   */
  async preventInvalidContentFeatures(req,res,next)
  {
    const { context } = req.headers

    // Skip - access level only checked for Content 'context' creation
    if (context !== 'content')
      return next()

    // fetch doc
    const query = { query: { _id: res?.locals?.authTokenContents?.ids?.uuid }, filter: {} }
    const fetchUserSelfDoc = (query, { timeout = 5000 } = {}) =>
      new Promise((resolve, reject) => {
        const sessionSocketRef = this.appConfig.childComps.session.client
        sessionSocketRef.timeout(timeout).emit('query#user', query, (err, ...cbArgs) => {
          if (err) return reject(err) // includes timeout
          resolve(cbArgs.length <= 1 ? cbArgs[0] : cbArgs)
        })
      })

    const userDoc = await fetchUserSelfDoc(query)
    const selfAccessLevel = userDoc.status.access.level

    const contentRef = res?.locals?.configObject?.content?.preferences?.content

    // const GUEST_IDX = -1
    const TIER1_IDX = 0, TIER2_IDX = 1, TIER3_IDX = 2, TIER4_IDX = 3
    // TIER5_IDX = 4
    // TIER6_IDX = 5

    // features restricted to 0 (tier 1)+
    // -> duration
    // -> user limit (range diff)
    // -> language
    // -> nsfw toggle
    // -> sponsor toggle
    // -> content create (implied)
    if (selfAccessLevel < TIER1_IDX) { // min required to create content
      LogErr('Core', 'Core_APIware_t.js', 'Someone tried to create a Content as a guest... which is not possible via the UI... which means they tried to do it via API. Not cool...', { 'x-request-id': res.locals.correlationId })
      return res.status(400).send({
        'PubSub Response': {
          header: {
            code: 400,
            status: 'Error',
            message: 'Invalid access-level provided to create Content.'
          }
        }
      })
    }

    // content-type enforcement
    contentRef.type = ['group','stream'].includes(contentRef.type) ? contentRef.type : 'group'

    // features restricted to 1 (tier 2)+
    contentRef.visibility        = selfAccessLevel >= TIER2_IDX ? contentRef.visibility        : 'public'
    contentRef.capacity.overflow = 'block' // forcing blocked for now
    contentRef.capacity.max      = Math.max(2, Math.min(Number(contentRef.capacity.max) || 2, getCapacityMaxByAccessLevel(selfAccessLevel)))
    contentRef.chat.access       = selfAccessLevel >= TIER2_IDX ? contentRef.chat.access       : 'open'
    contentRef.chat.mode         = selfAccessLevel >= TIER2_IDX ? contentRef.chat.mode         : 'normal'
    contentRef.chat.slowSeconds  = selfAccessLevel >= TIER2_IDX ? contentRef.chat.slowSeconds  : 0

    // features restricted to 2 (tier 3)+
    // -> monitization + cost
    // -> bit tipping
    // -> sub gifting
    const defaultMonitization = {
      payPerView:    { enabled: false, cost: 150 },
      subscriptions: { enabled: false },
      tips:          { enabled: false }
    }
    contentRef.monetization = selfAccessLevel >= TIER3_IDX ? contentRef.monetization : {
      ...contentRef.monetization,
      ...defaultMonitization // overwrite with defaults
    }
    contentRef.monetization.subscriptions.enabled = false
    contentRef.monetization.tips.enabled = false

    // features restricted to 3 (tier 4)+
    contentRef.chat.followerAgeHours = selfAccessLevel >= TIER4_IDX ? contentRef.chat.followerAgeHours : 0
    contentRef.safety.automodLevel   = selfAccessLevel >= TIER4_IDX ? contentRef.safety.automodLevel   : 'minimum'
    contentRef.safety.linkPolicy     = selfAccessLevel >= TIER4_IDX ? contentRef.safety.linkPolicy     : 'all'
    contentRef.vod.who               = selfAccessLevel >= TIER4_IDX ? contentRef.vod.who               : 'none'

    // continue processing
    return next()
  }

  /**
   * Validates content against language policy and community standards
   *
   * Uses the detectAndSanitize utility to check usernames (for user creation) and content titles/descriptions
   * (for content creation) against community standards. Enforces maximum automod level and no-link policy
   * for user-generated content. Only applies to user and content creation contexts.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context ('user' or 'content')
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.user.identifier.username - Username to validate (for user context)
   * @param {string} res.locals.configObject.content.content.text.title - Content title to validate (for content context)
   * @param {string} res.locals.configObject.content.content.text.description - Content description to validate (for content context)
   *
   * @returns {void} Calls next() if content passes validation, or sends 400 error
   *
   * @throws {400} Bad Request - Content violates community standards
   *
   * @sideeffects
   * - Reads from: res.locals.configObject
   *
   * @example
   * // Valid: Username/title/description pass community standards check
   * // Invalid: Content violates standards returns 400 with errors array
   */
  /**
   * Validates content against language policy and community standards
   *
   * Uses the detectAndSanitize utility to check usernames (for user creation) and content titles/descriptions
   * (for content creation) against community standards. Enforces maximum automod level and no-link policy
   * for user-generated content. Only applies to user and content creation contexts.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' or 'content' for this middleware)
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.user.identifier.username - Username to validate (for user context)
   * @param {Object} res.locals.configObject.content.content.text - Content text content (for content context)
   * @param {string} res.locals.configObject.content.content.text.title - Content title to validate
   * @param {string} res.locals.configObject.content.content.text.description - Content description to validate
   *
   * @returns {void} Calls next() if content passes validation, or sends 400 error
   *
   * @throws {400} Bad Request - Content violates community standards, returns errors array
   *
   * @sideeffects
   * - Reads from: req.headers.context, res.locals.configObject
   *
   * @example
   * // Valid: Username/content title/description passes community standards check
   * // Invalid: Content violates standards returns 400 with errors array
   */
  preventLanguagePolicyViolation(req,res,next) {
    const { context } = req.headers

    const errs = []

    if (context === 'user') {
      const requestedUsername = res.locals.configObject.user.identifier.username
      let { action } = detectAndSanitize({ text: requestedUsername, maxLen: 100, automodLevel: 'max', linkPolicy: 'none', })
      if (action !== 'allow') errs.push('Username does not meet our community standards.')
    }

    if (context === 'content') {
      const { title = undefined, description = undefined } = res.locals.configObject.content.content.text

      let { action: action1 } = detectAndSanitize({ text: title, maxLen: 100, automodLevel: 'max', linkPolicy: 'none', })
      if (action1 !== 'allow') errs.push('Content title does not meet our community standards.')
      let { action: action2 } = detectAndSanitize({ text: description, maxLen: 100, automodLevel: 'max', linkPolicy: 'none', })
      if (action2 !== 'allow') errs.push('Content description does not meet our community standards.')
    }

    // if errs present, response and bail out
    if (errs?.length > 0) {
      return res.status(400).send({
        'PubSub Response': {
          header: {
            code: 400,
            status: 'Error',
            message: 'Community standards violated.'
          },
          errors: errs
        }
      })
    }

    // continue if all is well
    return next()
  }

  /**
   * Validates application invite code for user account creation
   *
   * Verifies that the provided invite code exists in the AppInviteCodeSets storage and has not
   * been consumed. Only enforced when INVITE_ONLY_MODE is enabled and for user creation context.
   * Hashes the invite code via Crypto node and searches memory storage for a match. Stores
   * validation data in res.locals for later consumption during user creation.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware)
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.meta.inviteCode - Invite code to validate
   *
   * @returns {void} Calls next() if code is valid, or sends 400 error
   *
   * @throws {400} Bad Request - Missing invite code, code already used, or invalid code
   *
   * @sideeffects
   * - Reads from: res.locals.configObject.meta.inviteCode, this.appConfig.storage.AppInviteCodeSets
   * - Writes to: res.locals.validAICSData (stores validation data for later consumption)
   * - Makes HTTP requests to: Crypto node /api/v1/crypto/encrypt (context: 'sha256')
   *
   * @example
   * // Valid: Invite code found in storage and not consumed
   * // Invalid: Missing code, already used, or not found returns 400
   */
  /**
   * Validates application invite code for user account creation
   *
   * Validates that the provided invite code exists in the in-memory AppInviteCodeSets storage,
   * has not been consumed, and matches the hashed code. Only applies when INVITE_ONLY_MODE is enabled
   * and for user creation context. On successful validation, stores the invite code data in
   * res.locals.validAICSData for subsequent use in user creation.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware)
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.meta.inviteCode - Invite code to validate
   *
   * @returns {void} Calls next() if invite code is valid, or sends 400 error
   *
   * @throws {400} Bad Request - Missing invite code, code already consumed, code not found, or communication failure
   *
   * @sideeffects
   * - Reads from: req.headers.context, res.locals.configObject.meta.inviteCode, this.appConfig.storage.AppInviteCodeSets, process.env (INVITE_ONLY_MODE, API_PROTO, API_META_VERSION, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MS_SECURE_KEY)
   * - Writes to: res.locals.validAICSData (stores docIdx, codeIdx, codeHashed for subsequent use)
   * - Makes HTTP requests to: Crypto node (hashes invite code for comparison)
   *
   * @example
   * // Valid: Invite code exists, not consumed, and matches
   * // Invalid: Missing code, code consumed, or code not found returns 400
   */
  async preventInvalidInviteCode(req,res,next)
  {
    const { context } = req.headers

    // Skipping if Invite Only Mode is disabled
    if (process.env.INVITE_ONLY_MODE === 'false')
      return next()

    // Skipping for non-user requests.
    if (context !== 'user')
      return next()

    // Determining token availability
    const inviteCodeFromReq = res.locals?.configObject?.meta?.inviteCode
    if (!inviteCodeFromReq)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'User account creation missing invite code.')
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'User account creation missing invite code.'
          }
        }
      })
    }

    let inviteCodeFromReqHashed
    // Perform encryption on token to be compared against storage
    const { API_PROTO, API_META_VERSION, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MS_SECURE_KEY } = process.env
    const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/${API_META_VERSION}/crypto/encrypt`
    const REQ_BODY = { array: [inviteCodeFromReq] }
    const REQ_HDR = {
      headers: {
        'ms-secure-key': API_MS_SECURE_KEY,
        context:         'sha256',
        'x-request-id': res.locals.correlationId
      }
    }

    // Perform the request to crypto
    try {
      const response              = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
      const { data=undefined }    = response
      const { payload=undefined } = data['PubSub Response']

      // Setting the hashed token
      inviteCodeFromReqHashed = payload[0]
    } catch (err) {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Failed to communicate with internal nodes. Need to reject for now!',
        { 'x-request-id': res.locals.correlationId, error: err.message })
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code:   400,
            message: 'Failed to communicate with internal nodes. Need to reject for now!'
          }
        }
      })
    }

    // Define indexes to be found in prep of tuple generation
    let docId
    let docIndex
    let inviteCodeIndex
    let isConsumed = false
    docIndex = this.appConfig.storage.AppInviteCodeSets.findIndex(doc => {
      // Determine Location
      const invCodeIndex      = doc?.inviteCodes?.findIndex(invCodeObj => invCodeObj.codeHashed === inviteCodeFromReqHashed)
      const invCodeIndexFound = invCodeIndex >= 0
      // If inv code located
      if (invCodeIndexFound)
      {
        // Update doc index
        inviteCodeIndex = invCodeIndex
        // Update doc ID
        docId = doc._id
        // Determine if already consumed
        isConsumed = doc?.inviteCodes[invCodeIndex]?.usedBy !== null
      }
      return invCodeIndexFound
    })

    // Checking if invite was already used
    if (isConsumed)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Application Invite Code already used! Rejecting request!')
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Application Invite Code already used!'
          }
        }
      })
    }

    // Either doc or token index could not be found
    if (docIndex < 0 || inviteCodeIndex < 0)
    {
      LogWarn(
        this?.appConfig?.meta?.name,
        __filename,
        'Could not locate provided App Invite Code Set (AICS) Invite Code within storage.')
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  'Error',
            code:    400,
            message: 'Invalid application invite code provided.'
          }
        }
      })
    }

    // If valid app invite code provided, store within locals for future reference
    // Upon user creation success, the user will be insert self
    // into the slot
    res.locals.validAICSData = {
      _id:        docId,
      docIdx:     docIndex,
      codeIdx:    inviteCodeIndex,
      codeHashed: inviteCodeFromReqHashed
    }

    // Continue processing if all is good.
    return next()
  }

  /**
   *
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  handleAccessUpdateViaCDN(req,res,next)
  {
    // | Condition                                      | Result   |
    // |------------------------------------------------|----------|
    // | - If the request context is user/content       | continue |
    // | - If the location of the update is suspensions | continue |
    // | - If user is of priviledged status             | continue |

    // Retrieving necessary variables
    const { context=undefined } = req?.headers
    const location        = res.locals?.configObject?.location
    const isValidLocation = location === 'status.suspensions'
    const isPriviledged   = res?.locals?.authTokenContents?.isPriviledged

    // CDN access restriction only viable for Users/Content
    if (context !== 'user' && context !== 'content')
      return next()

    // If not a suspension - ignore access updates
    if (!isValidLocation)
      return next()

    // Access restriction only takes place by priviledged users
    if (!isPriviledged)
      return next()

    // If all is good - the update is from a user and is allowed to be directed.
    // TODO: finish in the future

    return next()
  }

  /**
   * Determines and formats the MDBIN update payload based on update location
   *
   * Validates the update location and formats the update payload according to the location type.
   * Supports four update locations: preferences, media.colors, media.avatar, and media.banner.
   * Validates and sanitizes input values (e.g., hex colors, boolean flags, enum values).
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} res.locals.configObject - Parsed request config object
   * @param {string} res.locals.configObject.location - Update location ('preferences', 'media.colors', 'media.avatar', 'media.banner')
   * @param {Object} res.locals.configObject.update - Update data (varies by location)
   * @param {Array} res.locals.imagePATHs - CDN paths for images (for avatar/banner updates)
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents
   *
   * @returns {void} Calls next() if location is valid and payload formatted, or sends 400 error
   *
   * @throws {400} Bad Request - Invalid update location
   *
   * @sideeffects
   * - Reads from: res.locals.configObject, res.locals.imagePATHs, res.locals.authTokenContents
   * - Writes to: res.locals.determinedUpdateRequestBody (formatted update payload for MDBIN)
   *
   * @example
   * // Valid: Location is one of the four supported types, payload formatted accordingly
   * // Invalid: Unsupported location returns 400
   */
  determineMDBINDocUploadPayload(req,res,next)
  {
    const reqBody = res.locals?.configObject
    const docObjectLocation = reqBody?.location

    const validDocumentLocations = [
      'preferences',
      'media.colors',
      'media.avatar',
      'media.banner'
    ]

    const isValidLocation = validDocumentLocations.includes(docObjectLocation)

    // Prevent continue processing if the case
    if (!isValidLocation)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Invalid document update location provided. Rejecting.'
      )
      return res.status(400).send({
        'Pubsub Response': {
          headers: {
            code:    400,
            nessage: 'Invalid document update location provided. Rejecting.'
          }
        }
      })
    }

    const hexColorFiltered = (hex) => {
      const regex = /^#[0-9A-Fa-f]{6}$/
      return regex.test(hex) ? hex : '#000000'
    }

    // Normalized pulled ID
    let _id = normalizeSnowflakeId(res.locals?.authTokenContents?.ids?.uuid)

    // General structure of the request body
    let requestBody = {
      location: docObjectLocation,
      filter:   { _id },
      update:   undefined
    }
    // Determine the update object
    switch (docObjectLocation) {
    case 'preferences':
      requestBody.update = {
        "meta": { suid: res.locals?.authTokenContents?.ids?.suid },
        content: {
          AppConfig_Appearance_Theme:   reqBody?.update?.AppConfig_Appearance_Theme % 2, // only allow values of 0,1
          AppConfig_Appearance_Theater: !!reqBody?.update?.AppConfig_Appearance_Theater, // force true/false

          AppConfig_Accessability_AlwaysUnderlineLinks: !!reqBody?.update?.AppConfig_Accessability_AlwaysUnderlineLinks, // force true/false

          AppConfig_Modes_DeveloperMode:   !!reqBody?.update?.AppConfig_Modes_DeveloperMode,   // force true/false
          AppConfig_Modes_SuggestionsMode: !!reqBody?.update?.AppConfig_Modes_SuggestionsMode, // force true/false
          AppConfig_Modes_RsMode:          !!reqBody?.update?.AppConfig_Modes_RsMode,          // force true/false

          AppConfig_Language: ['en']
            ?.includes(reqBody?.update?.AppConfig_Language) ? reqBody?.update?.AppConfig_Language : 'en',

          AppConfig_Search_Bias: ['balanced','fresh','exploratory']
            ?.includes(reqBody?.update?.AppConfig_Search_Bias) ? reqBody?.update?.AppConfig_Search_Bias : 'balanced',
          AppConfig_Search_Type: ['all','group','stream']
            ?.includes(reqBody?.update?.AppConfig_Search_Type) ? reqBody?.update?.AppConfig_Search_Type : 'all',
          AppConfig_Search_NSFW: ['none','mixed','all']
            ?.includes(reqBody?.update?.AppConfig_Search_NSFW) ? reqBody?.update?.AppConfig_Search_NSFW : 'none',
          AppConfig_Search_Access: ['all','available']
            ?.includes(reqBody?.update?.AppConfig_Search_Access) ? reqBody?.update?.AppConfig_Search_Access : 'all',
          AppConfig_Search_PPV: ['none','mixed','all']
            ?.includes(reqBody?.update?.AppConfig_Search_PPV) ? reqBody?.update?.AppConfig_Search_PPV : 'none'
        }
      }
      break

    case 'media.colors':
      requestBody.update = {
        primaryColorHex:   hexColorFiltered(reqBody?.update?.primaryColorHex),   // enforces hex structure - defaults to #000000 otherwise
        secondaryColorHex: hexColorFiltered(reqBody?.update?.secondaryColorHex), // enforces hex structure - defaults to #000000 otherwise
        nameColorHex:      hexColorFiltered(reqBody?.update?.nameColorHex),      // enforces hex structure - defaults to #000000 otherwise
        suid:              res.locals?.authTokenContents?.ids?.suid
      }
      break

    case 'media.avatar':
      requestBody.update = {
        cdnPath: res.locals.imagePATHs[0],
        suid:    res.locals?.authTokenContents?.ids?.suid
      }
      break

    case 'media.banner':
      requestBody.update = {
        cdnPath: res.locals.imagePATHs[1],
        suid:    res.locals?.authTokenContents?.ids?.suid
      }
      break
    }

    // Update locals for further processing
    res.locals.determinedUpdateRequestBody = requestBody

    // Once the structure is determined - continue processing.
    return next()
  }

  /**
   *
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  determineMDBINDocCreatePayload(req,res)
  {
    const { context } = req.headers

    if (context === 'user')
      return {
        user: {
          ...res.locals.configObject.user,

          _id: res.locals.snowflakeID,

          media: {
            ...res.locals.configObject.user.media,
            avatar: { cdnPath: res.locals.imagePATHs.at(0) },
            banner: { cdnPath: res.locals.imagePATHs.at(1) }
          },

          secured: {
            ...res.locals.configObject.user.secured,
            session: {
              ...res.locals.configObject.user.secured.session,
              suid: res.locals?.sjwtObj?.ids?.suid,
              networkInfo: {
                ip:        req.ip,
                userAgent: req.get('user-agent') || ''
              }
            }
          }
        }
      }
    else if (context === 'content')
    {
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const dateEpoch = pubsubClock.getDateTimeAsEpoch()

      // Get duration from preferences (1-24 hours), validate and default to 24 if invalid
      const rawDuration = res?.locals?.configObject?.content?.preferences?.content?.duration
      const duration = (typeof rawDuration === 'number' && rawDuration >= 1 && rawDuration <= 24) ? rawDuration : 24
      const HOUR_IN_MILLISECONDS = 3600000
      const expirationEpoch = dateEpoch + (duration * HOUR_IN_MILLISECONDS)

      return {
        content: {
          ...res?.locals?.configObject?.content,

          _id: res?.locals?.snowflakeID,

          meta: {
            dateEpoch,
            expirationEpoch,
            region: res?.locals?.configObject?.content?.meta?.region,
            poster: {
              uuid: res.locals.authTokenContents.ids.uuid,
              suid: res.locals.authTokenContents.ids.suid
            }
          },

          content: {
            ...res?.locals?.configObject?.content?.content,
            media: {
              ...res?.locals?.configObject?.content?.content.media,
              icon: { cdnPath: res?.locals?.imagePATHs?.at(0) }
            }
          }
        }
      }
    }
  }

  /**
   * Creates user or content document in MongoDB via MDBIN node
   *
   * Sends the formatted document payload to MDBIN for database insertion. For user creation,
   * stores the app invite code set in res.locals for later storage update. Builds and sends
   * the appropriate response payload based on context (user or content).
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context ('user' or 'content')
   *
   * @param {Object} res.locals.configObject - Parsed config object
   * @param {string} res.locals.snowflakeID - Generated snowflake ID
   * @param {Array} res.locals.imagePATHs - CDN paths for uploaded images
   * @param {Object} res.locals.sjwtObj - Session JWT object (for user creation)
   * @param {Object} res.locals.ajwtObj - Access JWT object (for user creation)
   *
   * @returns {void} Calls next() if document created successfully, or sends 500 error
   *
   * @throws {500} Internal Server Error - Failed to communicate with MDBIN or create document
   *
   * @sideeffects
   * - Reads from: res.locals.configObject, res.locals.snowflakeID, res.locals.imagePATHs, res.locals.sjwtObj, res.locals.ajwtObj
   * - Writes to: res.locals.response (response payload), res.locals.appInviteCodeSetToStore (for user creation)
   * - Makes HTTP requests to: MDBIN node /api/v1/mdbin/create
   *
   * @example
   * // Valid: Document created in database, response payload built
   * // Invalid: MDBIN communication failure returns 500
   */
  async handleCreateDocViaMDBIN(req,res,next)
  {
    /* DATABASE PROCESSES */
    const { context } = req.headers
    const {
      API_PROTO,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_MS_SECURE_KEY,
      API_META_VERSION_INDICATOR
    } = process.env

    const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/create`
    const REQ_PAYLOAD = await this.determineMDBINDocCreatePayload(req,res)
    const REQ_CONFIG = {
      headers: {
        context: req.headers?.context,
        'ms-secure-key': API_MS_SECURE_KEY,
        'x-request-id': res.locals.correlationId
      }
    }

    try {
      const response = await axios.post(MDBIN_URI, REQ_PAYLOAD, REQ_CONFIG)
      const { data } = response
      const { payload } = data['PubSub Response']

      LogInfo(this?.appConfig?.meta?.name, __filename, 'Successfully communicated with DB node.', { 'x-request-id': res.locals.correlationId })

      if (context === 'user') {
        // Preserve app invite code set in memory for follow-up storage only (no longer returned to client)
        if (API_META_VERSION_INDICATOR !== 'beta')
        { res.locals.appInviteCodeSetToStore = payload?.appInviteCodeSet}

        res.locals.response = {
          'PubSub Response': {
            header: {
              code: 200,
              status: 'Success',
              message: 'User creation successful!',
              pid: process.pid
            },
            payload: {
              user: {
                identifier: res?.locals?.configObject?.user?.identifier, // Reporting back out identifying information.
                secured: {
                  sjwt: { ...res.locals.sjwtObj },
                  ajwt: { ...res.locals.ajwtObj }
                },
                media: {
                  avatar: { cdnPath: res?.locals?.imagePATHs[0] },
                  banner: { cdnPath: res?.locals?.imagePATHs[1] },
                  colors: res?.locals?.configObject?.user?.media?.colors
                }
              }
            }
          }
        }
      } else if (context === 'content') {
        res.locals.response = {
          'PubSub Response': {
            header: {
              code:    200,
              status:  'Success',
              message: 'Content creation successful'
            },
            payload: {
              content: {
                ...res?.locals?.configObject?.content,  // Reporting back out identifying information.

                media: {
                  icon:   { cdnPath: res?.locals?.imagePATHs[0] },
                  banner: { cdnPath: res?.locals?.imagePATHs[1] },
                  colors: res?.locals?.configObject?.content?.media?.colors
                },
                secured: { ...payload }
              }
            }
          }
        }
      }

      // Continue processing by emitting data to sockets
      return next()

    } catch(err) {
      // Log the actual MDBIN error response for debugging
      const mdbinError = err?.response?.data || err?.message || 'Unknown error'
      LogErr(this?.appConfig?.meta?.name, __filename, 'Internal server error. Unable to create document.', { 'x-request-id': res.locals.correlationId, mdbinError, fullError: err })

      const upstreamStatus = err?.response?.status || 500
      const isUserDuplicateCreate = context === 'user' && upstreamStatus === 400
      const responseStatus = isUserDuplicateCreate ? 400 : 500
      const responseMessage = isUserDuplicateCreate
        ? 'Unable to create account with the provided information.'
        : 'Internal server error. Unable to create document.'

      return res.status(responseStatus).send({
        'PubSub Response': {
          header: {
            code:  responseStatus,
            status: 'Error',
            message: responseMessage,
            pid:     process.pid,
          }
        }
      })
    }
  }

  /**
   * Description: Assigns the user to the Application Invite Code document effectivly consuming it.
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  /**
   * Updates MDBIN document to mark invite code as consumed and creates initial session
   *
   * Updates the AppInviteCodeSet document in MDBIN to mark the invite code as consumed by the new user.
   * Also creates an initial session object in the user document with encrypted network information.
   * Only applies to user creation context. This middleware runs after user document creation.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware)
   * @param {string} req.ip - Client IP address
   * @param {string} req.headers['user-agent'] - Client User-Agent string
   *
   * @param {string} res.locals.snowflakeID - Newly created user UUID
   * @param {Object} res.locals.sjwtObj - Generated SJWT object, including `ids.suid`
   * @param {Object} res.locals.validAICSData - Invite code data (from `preventInvalidInviteCode`)
   *
   * @returns {void} Calls next() if updates are successful, or sends 500 error
   *
   * @throws {500} Internal Server Error - Missing UUID/SUID, failed to create session, or failed to update invite code
   *
   * @sideeffects
   * - Reads from: req.headers.context, req.ip, req.headers['user-agent'], res.locals.snowflakeID, res.locals.sjwtObj, res.locals.validAICSData, process.env (API_PROTO, API_META_VERSION, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY, API_CRYPTO_ADDR, API_CRYPTO_PORT, INVITE_ONLY_MODE)
   * - Writes to: MDBIN node (updates AppInviteCodeSet document to mark code as consumed, creates initial session in user document)
   * - Makes HTTP requests to: Crypto node (encrypts/hashes network info), MDBIN node (updates documents)
   *
   * @example
   * // Valid: Invite code marked as consumed and initial session created
   * // Invalid: Missing UUID/SUID or update failure returns 500
   */
  async handleUpdateMDBINDocAICS(req,res,next)
  {
    const { context } = req.headers

    if (context !== 'user')
      return next()

    const {
      API_PROTO,
      API_META_VERSION,
      API_MDBIN_ADDR,
      API_MDBIN_PORT,
      API_MS_SECURE_KEY,
      API_CRYPTO_ADDR,
      API_CRYPTO_PORT
    } = process.env

    const uuid = normalizeSnowflakeId(res.locals?.snowflakeID)
    const suid = res.locals?.sjwtObj?.ids?.suid

    if (!uuid || !suid) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Missing uuid or suid when updating MDBIN docs for new user.', { 'x-request-id': res.locals.correlationId })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code:   500,
            message: 'Internal error while updating user metadata.',
            pid:     process.pid
          }
        }
      })
    }

    // Helper for encrypting network info for session object
    const encryptString = async ({str: strToEncrypt, encType='sha256'}) => {
      const REQ_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
      const REQ_BODY = { array: [strToEncrypt] }
      const REQ_HDR = {
        headers: {
          context: encType,
          'ms-secure-key': API_MS_SECURE_KEY,
          'x-request-id': res.locals.correlationId
        }
      }
      let resp = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
      const [encryptedResults] = resp?.data['PubSub Response']?.payload || []
      return encryptedResults
    }

    // Build session object based on login flow example
    let sessionUpdateError = null
    try {
      const ip = req.ip
      const userAgent = req.get('user-agent') || ''

      const ipEncrypted = await encryptString({ str: ip, encType: 'aes' })
      const userAgentEncrypted = await encryptString({ str: userAgent, encType: 'aes' })
      const ipHashed = await encryptString({ str: ip, encType: 'sha256' })
      const userAgentHashed = await encryptString({ str: userAgent, encType: 'sha256' })

      const sessionObject = {
        suid,
        active: true,
        dateEpoch: Date.now(),
        networkInfo: {
          ip: { encrypted: ipEncrypted, hashed: ipHashed },
          userAgent: { encrypted: userAgentEncrypted, hashed: userAgentHashed }
        }
      }

      const MDBIN_URI = `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const REQ_BODY = {
        filter: { _id: uuid },
        location: 'secured.sessions',
        update: sessionObject,
        action: '$push'
      }
      const REQ_HDRS = {
        headers: {
          'ms-secure-key': API_MS_SECURE_KEY,
          context: 'user',
          'x-request-id': res.locals.correlationId
        }
      }

      await axios.post(MDBIN_URI, REQ_BODY, REQ_HDRS)
    } catch (err) {
      sessionUpdateError = err
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Failed to push initial session object for new user.',
        err
      )
    }

    // Optionally update AICS document if invite-only mode is enabled
    const inviteOnlyEnabled = process.env.INVITE_ONLY_MODE !== 'false'
    const hasValidAICS = !!res.locals?.validAICSData?.codeHashed
    if (inviteOnlyEnabled && hasValidAICS) {
      const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/${API_META_VERSION}/mdbin/update`
      const REQ_BODY = {
        action:   '$set',
        filter:    { 'inviteCodes.codeHashed': res.locals?.validAICSData?.codeHashed },
        location: 'inviteCodes.$.usedBy',
        update:    uuid
      }
      const REQ_HDR = {
        headers: {
          'ms-secure-key': API_MS_SECURE_KEY,
          context:         'appinvitecodeset',
          'x-request-id': res.locals.correlationId
        }
      }

      try {
        const response              = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
        const { data=undefined }    = response
        const { payload=undefined } = data['PubSub Response']

        LogInfo(
          this?.appConfig?.meta?.name,
          __filename,
          'Successfully communicated with database node for AICS update!',
          payload)
      } catch (err) {
        LogErr(
          this?.appConfig?.meta?.name,
          __filename,
          'Internal server error. Unable to update AICS document.',
          err)
        return res.status(500).send({
          'PubSub Response': {
            header: {
              status: 'Error',
              code:   500,
              message: 'Something went wrong trying to update AICS doc...'
            },
            body: err
          }
        })
      }
    }

    if (sessionUpdateError) {
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code:   500,
            message: 'Something went wrong trying to update user session doc...'
          },
          body: sessionUpdateError
        }
      })
    }

    // Complete the request
    return next()
  }

  /**
   *
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  /**
   * Updates in-memory storage with newly generated App Invite Code Set (AICS)
   *
   * Final handler in the user creation flow. If the new user was created with an invite code and
   * the system generated a new AICS for them (for future invite distribution), this middleware
   * stores the new AICS in memory and marks the consumed invite code as used. Only applies when
   * INVITE_ONLY_MODE is enabled, not in beta mode, and for user creation context.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware)
   *
   * @param {Object} res.locals.response - Response object to send to client
   * @param {Object} res.locals.appInviteCodeSetToStore - Newly generated AICS to store (if applicable)
   * @param {Object} res.locals.sjwtObj - Generated SJWT object, including `ids.uuid`
   * @param {Object} res.locals.validAICSData - Invite code data (from `preventInvalidInviteCode`)
   *
   * @returns {void} Sends HTTP response (200) with user creation response
   *
   * @throws {200} Success - Returns user creation response
   *
   * @sideeffects
   * - Reads from: req.headers.context, res.locals.response, res.locals.appInviteCodeSetToStore, res.locals.sjwtObj, res.locals.validAICSData, process.env (INVITE_ONLY_MODE, API_META_VERSION_INDICATOR)
   * - Writes to: this.appConfig.storage.AppInviteCodeSets (appends new AICS, marks consumed code as used)
   *
   * @example
   * // Valid: New AICS stored in memory and consumed code marked as used
   * // Skips: INVITE_ONLY_MODE disabled, beta mode, or non-user context
   */
  handleUpdateStorageWithNewAICS(req,res)
  {
    const { context } = req.headers

    // Storage update unnecessary - returning status/response
    if (process.env.INVITE_ONLY_MODE === 'false')
      return res.status(200).send(res.locals.response)

    // Storage update unnecessary - returning status/response
    if (process.env.API_META_VERSION_INDICATOR === 'beta')
      return res.status(200).send(res.locals.response)

    // Storage update unnecessary - returning status/response
    if (context !== 'user')
      return res.status(200).send(res.locals.response)

    // Continue processing for storage update
    const pubsubClock = new PubSubClock_t(this.appConfig)
    // Defining the document to be pushed (mirroring AppInviteCodeSet MDB document)
    const docToPush = {
      _id:              Long.fromString(res.locals.appInviteCodeSetToStore._id),
      createdBy:        Long.fromString(res.locals.sjwtObj.ids.uuid),
      dateCreatedEpoch: pubsubClock.getDateTimeAsEpoch(),
      inviteCodes: [
        ...res.locals.appInviteCodeSetToStore.encrypted.map((codeEncrypted) => ({
          codeEncrypted,
          usedBy: null
        }))
      ]
    }
    // Push the newly generated App Invite Code Set (AICS), which belongs to new user, to Core storage
    delete res.locals.appInviteCodeSetToStore.clear // removing clear text tokens before storage
    this.appConfig.storage.AppInviteCodeSets.push(docToPush)

    // Self-assign user to used invite code to prevent re-use
    const { docIdx, codeIdx } = res.locals.validAICSData
    this.appConfig.storage.AppInviteCodeSets[docIdx].inviteCodes[codeIdx].usedBy = Long.fromString(res.locals.sjwtObj.ids.uuid)

    return res.status(200).send(res.locals.response)
  }

  /**
   * Generates a unique snowflake ID for new content via Crypto node
   *
   * Requests a new snowflake identifier from the Crypto node for user or content creation.
   * The generated ID is used as the document _id in the database. Only applies to
   * user and content creation contexts; skips for other contexts.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' or 'content' for this middleware)
   *
   * @returns {void} Calls next() if ID generated successfully, or sends 500 error
   *
   * @throws {500} Internal Server Error - Failed to communicate with Crypto node or generate ID
   *
   * @sideeffects
   * - Reads from: req.headers.context
   * - Writes to: res.locals.snowflakeID (generated unique identifier)
   * - Makes HTTP requests to: Crypto node /api/v1/crypto/generate (context: 'snowflake')
   *
   * @example
   * // Valid: Snowflake ID generated and stored in res.locals.snowflakeID
   * // Invalid: Crypto node communication failure returns 500
   */
  async handleCreateContentIdViaCrypto (req,res,next)
  {
    const { context } = req.headers

    // Only user/content create flows require a new content identifier
    if (context !== 'user' && context !== 'content')
      return next()

    const { API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
    const CRYPTO_URI = `http://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
    const REQ_OPTIONS = {
      headers: {
        context: 'snowflake',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res.locals.correlationId
      }
    }

    try {
      /* Request and parse snowflake identifier */
      const response = await axios.post(CRYPTO_URI, undefined, REQ_OPTIONS)
      const { data=undefined } = response
      const { payload } = data['PubSub Response']

      /* Store ID in locals for further processing */
      res.locals.snowflakeID = payload?.snowflake

      /* Inform the console of status */
      LogInfo(this?.appConfig?.meta?.name, __filename, `Crypto responded with snowflake ID: ${payload?.snowflake}`, { 'x-request-id': res.locals.correlationId })

      /* Continue processing the request */
      return next()
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Communication with Crypto node failed when generating content ID. Rejecting request.', { 'x-request-id': res.locals.correlationId, error: err })

      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Axios request to Crypto failed while generating content ID. Aborting...',
            pid:     process.pid
          }, err
        }
      })
    }
  }

  /**
   * Uploads image files to CDN via CDNIN node
   *
   * Processes and uploads image files (avatar/banner for users, icon/banner for content) to the CDN
   * through the CDNIN node. Creates symbolic links for easy access. Only processes files that
   * are present in res.locals.imageFiles. Skips files that are undefined.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context ('user' or 'content')
   *
   * @param {Array} res.locals.imageFiles - Array of image file objects (from performFileParsing)
   * @param {string} res.locals.snowflakeID - Generated snowflake ID (for content creation)
   * @param {Object} res.locals.authTokenContents - Decrypted JWT (for user UUID)
   *
   * @returns {void} Calls next() if uploads succeed, or sends 400 error
   *
   * @throws {400} Bad Request - CDNIN upload failures
   *
   * @sideeffects
   * - Reads from: res.locals.imageFiles, res.locals.snowflakeID, res.locals.authTokenContents
   * - Writes to: res.locals.imagePATHs (array of CDN paths for uploaded images)
   * - Makes HTTP requests to: CDNIN node /api/v1/cdnin/create, /api/v1/cdnin/create/link
   *
   * @example
   * // Valid: Images uploaded successfully, paths stored in res.locals.imagePATHs
   * // Invalid: Upload failures return 400 with error details
   */
  async handleCreateFilesViaCDNIN (req,res,next)
  {
    // Set for errors
    var errors = []

    const { context } = req.headers
    const files       = res?.locals?.imageFiles // [undefined, undefined] by default - only if files are provided will it be populated

    const { API_CDNIN_ADDR, API_CDNIN_PORT } = process.env
    const CDNIN_URI = `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/v1/cdnin/create`

    let _id = context === 'content' ? res.locals?.snowflakeID : res.locals?.authTokenContents?.ids?.uuid
    _id = normalizeSnowflakeId(_id)

    const requestTypeImgTypeTuple = context === 'content' ? ['icon', 'banner'] : ['avatar', 'banner']
    const REQ_CONFIG = {
      maxBodyLength: Infinity,
      headers: {
        context,
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res.locals.correlationId
      }
    }

    // TODO: Revise this for content to ONLY reference primary as... well... content only have one image.
    // Iterate over the set of image files
    var idx = 0
    for (const file of files) {
      // Check if the imagePATHs locals was already populated for primary/secondary
      // - Skip processing file if path was provided - paths have higher order
      // const pathAlreadyProvided = res.locals?.imagePATHs && res.locals?.imagePATHs[idx] && res.locals?.imagePATHs[idx]?.length > 0
      // if (pathAlreadyProvided)
      //   continue

      const REQ_PAYLOAD = {
        buffer:    file?.data?.toString('base64'), // Convert Buffer to base64 string
        filename:  file?.filename,
        extension: file?.extension,
        type:      requestTypeImgTypeTuple[idx],
        xuid:      _id,
      }

      const validityChecks = [
        REQ_PAYLOAD.buffer    !== undefined,
        REQ_PAYLOAD.filename  !== undefined,
        REQ_PAYLOAD.extension !== undefined,
        REQ_PAYLOAD.type      !== undefined,
        REQ_PAYLOAD.xuid      !== undefined
      ]

      // Skip missing/invalid files
      if (validityChecks.includes(false)) {
        idx++
        continue
      }

      try {
        /* Send Upload Request & Parse Response */
        let response
        response = await axios.post(CDNIN_URI, REQ_PAYLOAD, REQ_CONFIG)
        const { data } = response
        const { payload } = data['PubSub Response']
        const imagePATH = payload?.imagePATHs?.at(-1)

        LogInfo(this?.appConfig?.meta?.name, __filename, 'Stored image within CDN.', { 'x-request-id': res.locals.correlationId, payload, imagePATH })

        // Update imagePATHs within locals
        // Overrides in the array whichever is provided - even over paths already provided
        res.locals.imagePATHs[idx] = imagePATH

        /* Sending Symbolic Link Update Request */
        const REQ_URL = `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/v1/cdnin/create/link`
        const REQ_BDY = {
          source:      imagePATH,
          destination: `/${context}/${_id}/${requestTypeImgTypeTuple[idx]}/latest.png`
        }
        response = await axios.post(REQ_URL, REQ_BDY, REQ_CONFIG)

        // Next iteration
        idx++
      } catch (err) {
        // Log file data
        LogErr(this?.appConfig?.meta?.name, __filename, 'Error detected when attempting to process CDNIN request.', { 'x-request-id': res.locals.correlationId, error: err })
        /* Storing errors for future checks */
        err.response?.data['PubSub Response']?.header?.message ? errors.push(err.response?.data['PubSub Response']?.header?.message) : errors.push(err?.message)
        /* Prevent further requests from processing */
        break
      }
    }

    // Log file data
    LogInfo(this?.appConfig?.meta?.name, __filename, 'File(s) have been processed.', { 'x-request-id': res.locals.correlationId })

    // Checking if errors are present with the CDN request
    if (errors.map(err => err !== undefined).includes(true)) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Errors are present when communicating with CDNIN.', { 'x-request-id': res.locals.correlationId, errors })

      return res.status(400).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    400,
            message: 'Errors are present when communicating with CDNIN.',
            worker:  process.pid
          },
          errors
        }
      })
    }

    return next()
  }

  /**
   * Creates symbolic links for uploaded images via CDNIN node
   *
   * Creates symbolic links pointing from the uploaded image paths to standardized latest.png paths
   * for easy access. Only processes paths that are present in res.locals.imagePATHs. Skips
   * undefined paths. Used after image uploads to create user-friendly access paths.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context ('user' or 'content')
   *
   * @param {Array} res.locals.imagePATHs - Array of CDN paths (from handleCreateFilesViaCDNIN or performImagePathParsing)
   * @param {string} res.locals.snowflakeID - Generated snowflake ID (for content creation)
   * @param {Object} res.locals.ajwtObj - Access JWT object (for user creation)
   * @param {Object} res.locals.authTokenContents - Decrypted JWT (for user updates)
   *
   * @returns {void} Calls next() if links created successfully, or sends 400 error
   *
   * @throws {400} Bad Request - CDNIN link creation failures
   *
   * @sideeffects
   * - Reads from: res.locals.imagePATHs, res.locals.snowflakeID, res.locals.ajwtObj, res.locals.authTokenContents
   * - Makes HTTP requests to: CDNIN node /api/v1/cdnin/create/link
   *
   * @example
   * // Valid: Symbolic links created successfully
   * // Invalid: Link creation failures return 400 with error details
   */
  /**
   * Creates symbolic links for uploaded images via CDNIN node
   *
   * Creates symbolic links in the CDN for uploaded images (avatar/banner for users, icon/banner for content).
   * Links are created from the uploaded file paths to standardized paths like `/{context}/{_id}/{imageType}/latest.png`.
   * Only processes if image paths are present in res.locals.imagePATHs. Skips undefined paths.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (e.g., 'user', 'content')
   *
   * @param {Array<string|undefined>} res.locals.imagePATHs - Array of CDN paths for uploaded images
   * @param {string} res.locals.snowflakeID - Content ID (for content) or user UUID (for users)
   * @param {Object} [res.locals.ajwtObj] - AJWT object (for user updates)
   * @param {Object} [res.locals.authTokenContents] - Decrypted JWT contents (for user updates)
   *
   * @returns {void} Calls next() if all links are created successfully, or sends 400 error
   *
   * @throws {400} Bad Request - Errors occurred during link creation with CDNIN
   *
   * @sideeffects
   * - Reads from: req.headers.context, res.locals.imagePATHs, res.locals.snowflakeID, res.locals.ajwtObj, res.locals.authTokenContents, process.env (API_CDNIN_ADDR, API_CDNIN_PORT, API_MS_SECURE_KEY)
   * - Makes HTTP requests to: CDNIN node /api/v1/cdnin/create/link (creates symbolic links)
   *
   * @example
   * // Valid: All symbolic links created successfully
   * // Invalid: CDNIN communication error returns 400
   */
  async handleCreateLinksViaCDNIN (req,res,next)
  {
    // Set for errors
    var errors = []

    const { context } = req.headers

    const { API_CDNIN_ADDR, API_CDNIN_PORT } = process.env

    const userUUID = res.locals?.ajwtObj?.ids?.uuid || res.locals?.authTokenContents?.ids?.uuid  // New User Creation Object or retrieves ID from JWT
    let _id = context === 'content' ? res.locals?.snowflakeID : userUUID
    _id = normalizeSnowflakeId(_id)

    const requestTypeImgTypeTuple = context === 'content' ? ['icon', 'banner'] : ['avatar', 'banner']
    const REQ_CONFIG = {
      maxBodyLength: Infinity,
      headers: {
        context,
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    }

    // Iterate over the set of image files
    var idx = 0
    for (const path of res.locals.imagePATHs) {
      // Skip over undefined paths
      if (path === undefined) {
        idx++
        continue
      }

      try {
        /* Sending Symbolic Link Update Request */
        const REQ_URL = `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/v1/cdnin/create/link`
        const REQ_BDY = {
          source:      path,
          destination: `/${context}/${_id}/${requestTypeImgTypeTuple[idx]}/latest.png`
        }
        await axios.post(REQ_URL, REQ_BDY, REQ_CONFIG)

        // Next iteration
        idx++
      } catch (err) {
        // Log file data
        LogErr(this?.appConfig?.meta?.name, __filename, 'Error detected when attempting to process CDNIN request.', { 'x-request-id': res.locals.correlationId, error: err })
        /* Storing errors for future checks */
        errors.push(err)
        /* Prevent further requests from processing */
        break;
      }
    }

    // Log file data
    LogInfo(this?.appConfig?.meta?.name, __filename, 'Symbolic links have been established.', { 'x-request-id': res.locals.correlationId })

    // Checking if errors are present with the CDN request
    if (errors.map(err => err !== undefined).includes(true)) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Errors are present when communicating with CDNIN.', { 'x-request-id': res.locals.correlationId, errors })

      return res.status(400).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    400,
            message: 'Errors are present when communicating with CDNIN.',
            worker:  process.pid
          },
          errors
        }
      })
    }

    return next()
  }

  /**
   * Validates that an authorization token is present in the request headers
   *
   * Extracts the JWT token from the Authorization header (Bearer token format). Skips validation
   * if hCaptcha verification was successful (for account creation flows). Stores the token in
   * res.locals.authToken for subsequent middleware to validate.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.authorization - Bearer token in format "Bearer <token>"
   *
   * @param {boolean} res.locals.hCaptchaSuccess - If true, skips auth token requirement
   *
   * @returns {void} Calls next() if token is present or hCaptcha succeeded, or sends 403 error
   *
   * @throws {403} Fbitidden - Missing authorization header
   *
   * @sideeffects
   * - Reads from: req.headers.authorization, res.locals.hCaptchaSuccess
   * - Writes to: res.locals.authToken (extracted JWT token without "Bearer " prefix)
   *
   * @example
   * // Valid: Authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
   * // Invalid: Missing Authorization header returns 403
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
    LogErr(this?.appConfig?.meta?.name, __filename, 'Missing request authorization credentials.', { 'x-request-id': res.locals.correlationId })
    res.status(403).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    403,
          message: `Missing request authorization credentials.`,
          worker:  process.pid
        }
      }
    })
  }

  /**
   * Validates JWT token by decrypting and verifying session batch hash
   *
   * Sends the JWT token to the Crypto node for decryption. Validates that the token is properly
   * formatted and not expired. Additionally validates that the session batch hash in the JWT
   * matches the current session batch hash stored in cache (prevents use of revoked tokens).
   * Skips validation if hCaptcha verification succeeded.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} res.locals.authToken - JWT token from previous middleware
   * @param {boolean} res.locals.hCaptchaSuccess - If true, skips token validation
   *
   * @returns {void} Calls next() if token is valid, or sends error response
   *
   * @throws {400} Bad Request - Invalid token format or Crypto node communication failure
   * @throws {401} Unauthorized - Expired token or invalid session batch hash
   *
   * @sideeffects
   * - Reads from: res.locals.authToken, this.appConfig.cache.SessionBatchData[uuid]
   * - Writes to: res.locals.authTokenContents (decrypted JWT payload)
   * - Makes HTTP requests to: Crypto node /api/v1/crypto/decrypt
   *
   * @example
   * // Valid: Token decrypts successfully and session batch hash matches
   * // Invalid: Expired token, invalid format, or session batch mismatch returns 401/400
   */
  async preventInvalidAuthToken(req,res,next)
  {
    // Ignoring if hCaptcha request
    if(res.locals.hCaptchaSuccess)
      return next()

    const { API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env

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

      LogInfo(this?.appConfig?.meta?.name, __filename, 'Communicated with the Crypto node.', { 'x-request-id': res.locals.correlationId })

      // Double checking success on parse
      const isAuthTokenParsed = !!response.data['PubSub Response'].payload[0].type
      if (isAuthTokenParsed) {
        LogInfo(this?.appConfig?.meta?.name, __filename, 'Successfully parsed a token.', { 'x-request-id': res.locals.correlationId })
      } else {
        LogWarn(this?.appConfig?.meta?.name, __filename, 'Failed to parse token', { 'x-request-id': res.locals.correlationId })
        return res.status(401).send({
          "PubSub Response": {
            header: {
              status:  'Error',
              code:    401,
              message: 'Auth token provided is expired. Rejecting...',
              worker:  process.pid
            },
            data: { isExpired: true }
          }
        })
      }
    } catch(_err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Invalid auth token provided.', { 'x-request-id': res.locals.correlationId })

      return res.status(400).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    403,
            message: `Invalid or expired auth token provided.`,
            worker:  process.pid
          }
        }
      })
    }

    // Assumed good - assign state and move on
    const contents = response.data['PubSub Response']?.payload[0]
    res.locals.authTokenContents = contents

    // Session-batch validation using Core storage populated from Session periodic
    const sbhInJWT = contents?.sessionBatchHash
    const uuid     = normalizeSnowflakeId(contents?.ids?.uuid)
    const expected = this.appConfig?.cache?.SessionBatchData?.[uuid]?.hash
    const isSessionPartOfValidBatch = !!sbhInJWT && sbhInJWT === expected // moot first-half check... I know. but safety first.
    if (!isSessionPartOfValidBatch) {
      return res.status(401).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 401,
            message: 'Invalid session batch.'
          },
          data: { isInvalidSessionBatch: true }
        }
      })
    }

    return next()
  }

  /**
   * Checks if the authenticated user has an active suspension
   *
   * Queries the Session node to verify if the user associated with the JWT token has an active
   * suspension. Skips check for trusted sources (internal microservice requests) and for user
   * creation context (new accounts cannot be suspended). Suspended users are blocked from
   * performing most operations.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (skips check if 'user')
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents (from preventInvalidAuthToken)
   * @param {string} res.locals.authTokenContents.ids.uuid - User UUID to check
   * @param {boolean} res.locals.isTrusted - If true, skips suspension check
   *
   * @returns {void} Calls next() if user is not suspended, or sends 401 error
   *
   * @throws {401} Unauthorized - User has active suspension
   * @throws {500} Internal Server Error - Failed to communicate with Session node
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.ids.uuid
   * - Makes HTTP requests to: Session node /api/v1/session/query (context: 'suspension')
   *
   * @example
   * // Valid: User not suspended, request continues
   * // Invalid: User suspended returns 401 with isActivelySuspended: true
   */
  async preventWithActiveSuspension (req, res, next)
  {
    const { context } = req.headers

    // If trusted resource - ignore suspension checks
    if (res.locals.isTrusted)
      return next()

    // If account creation, skip User Session check
    if (context === 'user')
      return next()

    // Requirements:
    // - Check with session for cached suspension
    // - It is assumed that if an account is suspended - its latest AJWT will contain a suspension flag
    //   which means a token refresh is impossible. Expired JWT prevention logic is leveraged before
    //   request processing. Therefore, only cache check is required via Session node.
    //   Notably, session is responsible for storing/requesting suspension status from the DB in a
    //   periodic nature therefore the suspension state should be persisted in database and in memory.

    // #1: Check with Session for immediate suspension via UUID. (session)

    // 1.) Leveraging Session Node to Verify Immediate Suspension via using UUID
    // Note: Session emits session batch data once per second (1hz), so we retry if the query fails
    // to handle timing issues where a user just logged in/created account and Session hasn't emitted data yet
    const { API_MS_SECURE_KEY, API_PROTO, API_SESSION_ADDR, API_SESSION_PORT } = process.env
    const SESSION_NODE_URI = `${API_PROTO}://${API_SESSION_ADDR}:${API_SESSION_PORT}/api/v1/session/query`
    const uuid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.uuid)
    const REQ_BODY = { uuid }
    const HEADERS = {
      headers: {
        context:         'suspension',
        'ms-secure-key': API_MS_SECURE_KEY
      }
    }

    // Retry logic: Session emits data once per second, so retry up to 3 times with 500ms delay
    // This gives Session up to 1.5 seconds to emit the data (well within the 1-second emission cycle)
    const maxRetries = 3
    const retryDelay = 500 // 500ms between retries
    let result
    let lastError

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        result = await axios.post(SESSION_NODE_URI, REQ_BODY, HEADERS)

        // Success - break out of retry loop
        break
      } catch (err) {
        lastError = err

        // If this is the last attempt, break and handle error
        if (attempt === maxRetries) {
          break
        }

        // Wait before retrying (Session emits data once per second)
        await new Promise(resolve => setTimeout(resolve, retryDelay))
      }
    }

    // If all retries failed, return error
    if (!result) {
      LogErr(this.appConfig.meta.name, __filename, 'Failed to confirm suspension status after retries.', { 'x-request-id': res.locals.correlationId, error: `Session: ${lastError?.response?.data['PubSub Response']?.header?.response || lastError?.message}` })

      return res.status(500).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    500,
            message: 'Failed to confirm suspension status.'
          }
        }
      })
    }

    // Determine if suspended in memory.
    const isActivelySuspended = result.data["PubSub Response"].data?.isActivelySuspended || false

    // if suspended, let the user know the request was rejected
    if (isActivelySuspended)
      return res.status(401).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    401,
            message: 'User is currently suspended. Rejecting refresh request...',
            worker:  process.pid
          },
          data: { isActivelySuspended }
        }
      })

    // Otherwise, continue processing...
    return next()
  }

  applyRecoveryRateLimit(req,res,next)
  {
    const { context } = req.headers
    const limiter = context === 'start' ? this.RecoveryStartRateLimit
      : context === 'verify' ? this.RecoveryVerifyRateLimit
        : this.RecoveryResetRateLimit
    if (context === 'start') {
      return this.RecoveryStartGlobalIpRateLimit(req, res, () => limiter(req, res, next))
    }
    return limiter(req,res,next)
  }

  applyVerificationRateLimit(req,res,next)
  {
    const { context } = req.headers
    const limiter = context === 'start' ? this.VerificationStartRateLimit : this.VerificationVerifyRateLimit
    if (context === 'start') {
      return this.VerificationStartGlobalIpRateLimit(req, res, () => limiter(req, res, next))
    }
    return limiter(req,res,next)
  }

  /**
   * Handles password recovery flow (start, verify, reset)
   *
   * Endpoint: POST /api/v1/core/access/recovery
   *
   * Manages the password recovery process in three stages:
   * - 'start': Generates and sends recovery code via email (if account exists and not suspended)
   * - 'verify': Validates the recovery code provided by user
   * - 'reset': Delegates to handleUserPasswordReset with recovery context
   *
   * Uses timing-safe comparison for code verification. Implements anti-enumeration by returning
   * uniform success messages regardless of whether account exists. Codes expire after 5 minutes.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - Recovery context ('start', 'verify', or 'reset')
   * @param {Object} req.body - Request body
   * @param {string} req.body.recovery.email - Email address (or req.body.data.email, req.body.email)
   * @param {string} req.body.recovery.code - Recovery code (or req.body.data.code, req.body.code)
   * @param {string} req.body.resolve.newPassword - New password (or req.body.data.newPassword, req.body.newPassword)
   *
   * @returns {void} Sends HTTP response based on context and operation result
   *
   * @throws {200} Success - Recovery code sent/verified (uniform response for anti-enumeration)
   * @throws {400} Bad Request - Invalid code, expired code, or invalid context
   * @throws {500} Internal Server Error - Server-side processing error
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.RecoveryRequests[email]
   * - Writes to: this.appConfig.cache.RecoveryRequests[email] (stores code hash, timestamps, attempt count)
   * - Deletes from: this.appConfig.cache.RecoveryRequests[email] (on expiration or max attempts)
   * - Makes HTTP requests to: Crypto node (email hashing), MDBIN node (user lookup), Email service
   *
   * @example
   * // Start: POST /api/v1/core/access/recovery, context: 'start', body: { recovery: { email: 'user@example.com' } }
   * // Verify: POST /api/v1/core/access/recovery, context: 'verify', body: { recovery: { email: '...', code: 'ABC123' } }
   * // Reset: POST /api/v1/core/access/recovery, context: 'reset', body: { recovery: { email: '...', code: '...' }, resolve: { newPassword: '...' } }
   */
  async handleUserRecovery(req,res)
  {
    try {
      const { context } = req.headers
      // Support both old format (data.email) and new format (recovery.email)
      const rawEmail = req?.body?.recovery?.email || req?.body?.data?.email || req?.body?.email
      const providedCode = req?.body?.recovery?.code || req?.body?.data?.code || req?.body?.code

      const email = (rawEmail || '').toString().trim().toLowerCase()

      // Only validate email early for 'start' context - for 'reset' context, let handleUserPasswordReset handle validation
      if (context === 'start' && (!email || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email))) {
        return res.status(200).send({ // uniform response to avoid enumeration
          'PubSub Response': { header: { status: 'Success', code: 200, message: 'If the account exists, an email was sent.' } }
        })
      }

      const fetchUserByEmail = async (emailNorm) => {
        const { API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env
        // hash email using sha256 (as done in MDBIN create flow)
        const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
        const CRYPTO_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256', 'x-request-id': res.locals.correlationId } }
        let emailHashed
        try {
          const enc = await axios.post(CRYPTO_URI, { array: [ emailNorm ] }, CRYPTO_HDR)
          emailHashed = enc?.data?.['PubSub Response']?.payload?.[0]
        } catch { return undefined }

        // query MDBIN by hashed email field path
        const REQ_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
        const REQ_BODY = { findType: 'one', queryDepth: 'secured', filterBy: { 'secured.credentials.email.content.hashed': emailHashed } }
        const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
        try {
          const response = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
          return response?.data?.['PubSub Response']?.payload
        } catch (_err) {
          return undefined
        }
      }

      const hashCode = (code) => crypto.createHash('sha256').update(code).digest('hex')
      const timingSafeEqualHex = (aHex, bHex) => {
        try {
          const a = Buffer.from(aHex, 'hex')
          const b = Buffer.from(bHex, 'hex')
          if (a.length !== b.length) return false
          return crypto.timingSafeEqual(a, b)
        } catch { return false }
      }

      const store = this.appConfig.cache.RecoveryRequests

      switch (context) {
      case 'start': {
        const userDoc = await fetchUserByEmail(email)
        const isSuspended = !!(userDoc?.status?.suspensions?.isActive || userDoc?.status?.suspensions?.active || (Array.isArray(userDoc?.status?.suspensions) && userDoc?.status?.suspensions?.some(s => s?.active || s?.isActive)))

        if (userDoc && !isSuspended) {
          const code = generateBase35Code(crypto.randomBytes(4))
          const codeHashed = hashCode(code)
          store[email] = { codeHashed, issuedAtEpoch: Date.now(), attemptCount: 0 }
          try { await sendRecoveryEmail(email, code) } catch (_err) {}
        }

        return res.status(200).send({
          'PubSub Response': { header: { status: 'Success', code: 200, message: 'If the account exists, an email was sent.' } }
        })
      }
      case 'verify': {
        const entry = store[email]
        const expired = !entry || (Date.now() - (entry?.issuedAtEpoch||0)) > (5*60*1000)
        if (expired) { delete store[email] }
        const providedHashed = providedCode ? hashCode(providedCode.toString().trim().toUpperCase()) : ''

        const ok = !!entry && !expired && timingSafeEqualHex(entry.codeHashed, providedHashed)
        if (ok) {
          return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Code verified.' }, payload: { verified: true } } })
        }
        if (entry && !expired) {
          entry.attemptCount = (entry.attemptCount || 0) + 1
          if (entry.attemptCount >= 5) { delete store[email] }
        }
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid code.' } } })
      }
      case 'reset': {
        req.headers.context = 'recovery'
        return this.handleUserPasswordReset(req,res)
      }
      default:
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid context.' } } })
      }
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Recovery flow failed.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Internal server error.' } } })
    }
  }

  /**
   * Handles email verification for account creation (send, verify)
   *
   * Endpoint: POST /api/v1/core/verify/email
   *
   * Manages email verification in two stages:
   * - 'send': Generates and sends verification code via email (with anti-enumeration)
   * - 'verify': Validates the verification code and issues account creation code
   *
   * Implements anti-enumeration by checking if email already exists but returning uniform success
   * messages. Codes expire after 5 minutes. On successful verification, issues an accountCreationCode
   * (hashed email) that must be used during account creation.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - Verification context ('send' or 'verify')
   * @param {Object} req.body - Request body
   * @param {string} req.body.email - Email address to verify
   * @param {string} req.body.code - Verification code (for 'verify' context)
   *
   * @returns {void} Sends HTTP response based on context and operation result
   *
   * @throws {200} Success - Code sent/verified (uniform response for anti-enumeration)
   * @throws {400} Bad Request - Invalid email, invalid/expired code, or code mismatch
   * @throws {500} Internal Server Error - Server-side processing error
   *
   * @sideeffects
   * - Reads from: this.appConfig.cache.EmailVerificationRequests[email]
   * - Writes to: this.appConfig.cache.EmailVerificationRequests[email] (stores code hash, accountCreationCode, timestamps)
   * - Deletes from: this.appConfig.cache.EmailVerificationRequests[email] (on expiration or max attempts)
   * - Makes HTTP requests to: Crypto node (email hashing), MDBIN node (email uniqueness check), Email service
   *
   * @example
   * // Send: POST /api/v1/core/verify/email, context: 'send', body: { email: 'user@example.com' }
   * // Verify: POST /api/v1/core/verify/email, context: 'verify', body: { email: '...', code: 'ABC123' }
   * // Response includes accountCreationCode for use in /create endpoint
   */
  async handleEmailVerification(req,res)
  {
    const { context } = req.headers
    const { email, code } = req?.body || {}

    const normalizeEmail = (value) =>
      (value || '').toString().trim().toLowerCase()

    const normalizeVerificationCode = (value) =>
      (value ?? '')
        .toString()
        .trim()
        .replace(/[\s-]+/g, '')
        .toUpperCase()

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    const hashCode = (value) => crypto.createHash('sha256').update(value).digest('hex')
    const timingSafeEqualHex = (aHex, bHex) => {
      try {
        const a = Buffer.from(aHex, 'hex')
        const b = Buffer.from(bHex, 'hex')
        if (a.length !== b.length) return false
        return crypto.timingSafeEqual(a, b)
      } catch { return false }
    }

    const store = this.appConfig.cache.EmailVerificationRequests

    switch (context)
    {
    case 'send':
    {
      const emailNorm = normalizeEmail(email)
      if (!emailNorm || !emailRegex.test(emailNorm))
      {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: invalid email for send.', { 'x-request-id': res.locals.correlationId })
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'Invalid email.' }
          }
        })
      }

      // -------------------------------------------------
      // Anti-enumeration: if email already exists, do not
      // send a verification email, but still return a
      // generic success message to the client.
      // -------------------------------------------------
      const {
        API_PROTO,
        API_MDBIN_ADDR,
        API_MDBIN_PORT,
        API_CRYPTO_ADDR,
        API_CRYPTO_PORT,
        API_MS_SECURE_KEY
      } = process.env

      const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
      const CRYPTO_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256', 'x-request-id': res.locals.correlationId } }

      let emailHashed
      try {
        const enc = await axios.post(CRYPTO_URI, { array: [ emailNorm ] }, CRYPTO_HDR)
        emailHashed = enc?.data?.['PubSub Response']?.payload?.[0]
      } catch (err) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: failed to hash email for uniqueness check.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
      }

      if (!emailHashed) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: missing hashed email for uniqueness check.', { 'x-request-id': res.locals.correlationId })
        return res.status(500).send({
          'PubSub Response': {
            header: {
              status:  'Error',
              code:    500,
              message: 'Internal server error.'
            }
          }
        })
      }

      const REQ_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const REQ_BODY = { findType: 'one', queryDepth: 'secured', filterBy: { 'secured.credentials.email.content.hashed': emailHashed } }
      const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }

      try {
        const response = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
        const payload  = response?.data?.['PubSub Response']?.payload
        const exists   = payload?.length > 0

        if (exists) {
          LogInfo(this?.appConfig?.meta?.name, __filename, 'Email verification: email already in use; skipping send.', { 'x-request-id': res.locals.correlationId })
          return res.status(200).send({
            'PubSub Response': {
              header: { status: 'Success', code: 200, message: 'If the email is valid, a verification code was sent.' }
            }
          })
        }
      } catch (err) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: email uniqueness check failed.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
        return res.status(500).send({
          'PubSub Response': {
            header: {
              status:  'Error',
              code:    500,
              message: 'Internal server error.'
            }
          }
        })
      }

      // Generate verification code
      const codePlain = normalizeVerificationCode(generateBase35Code(crypto.randomBytes(4)))
      const codeHashed = hashCode(codePlain)

      store[emailNorm] = { codeHashed, issuedAtEpoch: Date.now(), attemptCount: 0 }

      // Attempt Send Verification Email
      try {
        await sendVerificationEmail(emailNorm, codePlain)
        LogInfo(this?.appConfig?.meta?.name, __filename, 'Email verification: code issued and email attempted (signup).', { 'x-request-id': res.locals.correlationId })
      } catch (err) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: send mail failed (signup).', err)
      }

      // Return good status regardless of email send success/failure
      return res.status(200).send({
        'PubSub Response': {
          header: { status: 'Success', code: 200, message: 'If the email is valid, a verification code was sent.' }
        }
      })
    }

    case 'verify':
    {
      const emailNorm = normalizeEmail(email)
      const codeNorm = normalizeVerificationCode(code)

      if (!emailNorm || !emailRegex.test(emailNorm) || !codeNorm)
      {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: missing email or code for verify.', { 'x-request-id': res.locals.correlationId })
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'Invalid request.' }
          }
        })
      }

      const entry = store[emailNorm]
      if (!entry || !entry.codeHashed)
      {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: no pending entry for email.', { 'x-request-id': res.locals.correlationId })
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'Invalid or expired code.' }
          }
        })
      }

      const expired = (Date.now() - (entry?.issuedAtEpoch || 0)) > (5 * 60 * 1000)
      if (expired)
      {
        delete store[emailNorm]
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: code expired for email.', { 'x-request-id': res.locals.correlationId })
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'Code expired.' }
          }
        })
      }

      const providedHashed = hashCode(codeNorm)
      const ok = timingSafeEqualHex(entry.codeHashed, providedHashed)
      if (!ok)
      {
        entry.attemptCount = (entry.attemptCount || 0) + 1
        if (entry.attemptCount >= 5) { delete store[emailNorm] }
        LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: code mismatch for email.', { 'x-request-id': res.locals.correlationId })
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'Invalid code.' }
          }
        })
      }

      // At this point, email ownership has been proven for this flow.
      // Issue an AccountCreationCode (hashed email) and store it for use during /create.
      const accountCreationCode = hashCode(emailNorm)
      store[emailNorm] = {
        accountCreationCode,
        issuedAtEpoch: Date.now()
      }

      LogInfo(this?.appConfig?.meta?.name, __filename, 'Email verification: verified for signup and creation code issued.', { 'x-request-id': res.locals.correlationId })

      return res.status(200).send({
        'PubSub Response': {
          header: { status: 'Success', code: 200, message: 'Email verified.' },
          payload: { accountCreationCode }
        }
      })
    }

    default:
      LogErr(this?.appConfig?.meta?.name, __filename, 'Email verification: invalid context for signup flow.', { 'x-request-id': res.locals.correlationId, context })
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, message: 'Invalid context.' }
        }
      })
    }
  }

  /**
   * Handles password reset via old password or recovery code
   *
   * Endpoint: POST /api/v1/core/access/reset
   *
   * Allows users to reset their password using either:
   * - 'reset' context: Requires old password verification (authenticated users)
   * - 'recovery' context: Requires recovery code verification (from password recovery flow)
   *
   * After successful password update, optionally invalidates all user sessions and rotates
   * the session batch hash to prevent use of old tokens. Updates password history in database.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - Reset context ('reset' or 'recovery')
   * @param {Object} req.body - Request body
   * @param {Object} req.body.reset - Reset via old password
   * @param {string} req.body.reset.oldPassword - Current password (for 'reset' context)
   * @param {Object} req.body.recovery - Reset via recovery code
   * @param {string} req.body.recovery.email - Email address (for 'recovery' context)
   * @param {string} req.body.recovery.code - Recovery code (for 'recovery' context)
   * @param {Object} req.body.resolve - New password
   * @param {string} req.body.resolve.newPassword - New password (must meet complexity requirements)
   * @param {Object} req.body.opts - Options
   * @param {boolean} req.body.opts.invalidateSessions - If true, invalidates all user sessions
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT (for 'reset' context, from preventInvalidAuthToken)
   *
   * @returns {void} Sends HTTP response with operation result
   *
   * @throws {200} Success - Password updated successfully
   * @throws {400} Bad Request - Invalid password format, missing fields, or invalid recovery code
   * @throws {401} Unauthorized - Invalid old password or recovery code
   * @throws {500} Internal Server Error - Failed to update password in database
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents (for 'reset'), this.appConfig.cache.RecoveryRequests (for 'recovery')
   * - Writes to: MDBIN node (password history update)
   * - Deletes from: this.appConfig.cache.RecoveryRequests[email] (consumes recovery code)
   * - Makes HTTP requests to: Crypto node (password hashing/verification), MDBIN node (password update), Session node (session rotation/invalidation)
   * - Emits socket events: 'sync#user' (user sync), 'invalidate#user' (if invalidateSessions is true)
   *
   * @example
   * // Reset via old password: POST /api/v1/core/access/reset, context: 'reset', body: { reset: { oldPassword: '...' }, resolve: { newPassword: '...' }, opts: { invalidateSessions: true } }
   * // Reset via recovery: POST /api/v1/core/access/reset, context: 'recovery', body: { recovery: { email: '...', code: '...' }, resolve: { newPassword: '...' } }
   */
  async handleUserPasswordReset(req,res)
  {
    const { API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MDBIN_ADDR, API_MDBIN_PORT, API_MS_SECURE_KEY } = process.env

    const { context = 'reset' } = req.headers

    const {
      opts = {},
      reset = {},
      recovery = {},
      resolve = {}
    } = req.body || {}

    const { invalidateSessions } = opts
    const { oldPassword } = reset
    const { email, code } = recovery
    const { newPassword } = resolve

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/
    if (!newPassword || !passwordRegex.test(newPassword)) {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Password does not meet complexity requirements.' } } })
    }

    const resetViaOldPassword = async () => {
      const uuidRaw = res?.locals?.authTokenContents?.ids?.uuid
      const uuid = normalizeSnowflakeId(uuidRaw)
      if (!oldPassword || !uuid) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid request.' } } })
      }
      let latestHash
      try {
        const MDBIN_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
        const MDBIN_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
        const MDBIN_BODY = { findType: 'one', queryDepth: 'secured', filterBy: { _id: uuid } }
        const response = await axios.post(MDBIN_URI, MDBIN_BODY, MDBIN_HDRS)
        const pwArray = response?.data?.['PubSub Response']?.payload?.at(0)?.secured?.credentials?.password
        latestHash = Array.isArray(pwArray) ? pwArray[pwArray.length-1]?.content?.hashed : undefined
      } catch (_err) {}
      if (!latestHash) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Internal error.' } } })
      }
      try {
        const CRYPTO_URI  = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
        const CRYPTO_HDR  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'bcrypt', 'x-request-id': res.locals.correlationId } }
        const CRYPTO_BODY = { array: [ oldPassword, latestHash ] }
        const verifiedRes = await axios.post(CRYPTO_URI, CRYPTO_BODY, CRYPTO_HDR)
        const [verified] = verifiedRes?.data?.['PubSub Response']?.payload || []
        if (!verified) {
          return res.status(401).send({ 'PubSub Response': { header: { status: 'Error', code: 401, message: 'Invalid credentials provided.' } } })
        }
      } catch {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Internal error.' } } })
      }
      let bcryptEncrypted
      try {
        const ENC_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
        const ENC_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'bcrypt', 'x-request-id': res.locals.correlationId } }
        const enc = await axios.post(ENC_URI, { array: [newPassword] }, ENC_HDR)
        bcryptEncrypted = enc?.data?.['PubSub Response']?.payload?.[0]
      } catch {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Internal error.' } } })
      }
      const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const passwordEntry = { content: { hashed: bcryptEncrypted }, dateEpoch: pubsubClock.getDateTimeAsEpoch(), suid: null, reason: 'user-change' }
      const REQ_BODY  = { action: '$push', filter: { _id: uuid }, location: 'secured.credentials.password', update: passwordEntry }
      const REQ_HDRS  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      try {
        await axios.post(MDBIN_URI, REQ_BODY, REQ_HDRS)
        try { this.appConfig?.childComps?.session?.client?.emit('sync#user', { _id: uuid }) } catch {}
        try {
          const SESSION_URI = `${API_PROTO}://${process.env.API_SESSION_ADDR}:${process.env.API_SESSION_PORT}/api/v1/session/rotate`
          const ROTATE_HDRS = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': res.locals.correlationId } }
          await axios.post(SESSION_URI, { uuid }, ROTATE_HDRS)
        } catch {}
        const shouldInvalidate = !!invalidateSessions
        if (shouldInvalidate) { try { this.appConfig?.childComps?.session?.client?.emit('invalidate#user', { _id: uuid }) } catch {} }
        return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Password updated.' } } })
      } catch {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to update password.' } } })
      }
    }

    const resetViaRecovery = async () => {
      const emailNorm = (email || '').toString().trim().toLowerCase()
      if (!emailNorm) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid request.' } } })
      }
      const hashCode = (code) => crypto.createHash('sha256').update(code).digest('hex')
      const timingSafeEqualHex = (aHex, bHex) => {
        try {
          const a = Buffer.from(aHex, 'hex')
          const b = Buffer.from(bHex, 'hex')
          if (a.length !== b.length) return false
          return crypto.timingSafeEqual(a, b)
        } catch { return false }
      }
      const fetchUserByEmail = async (emailNorm) => {
        const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
        const CRYPTO_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256', 'x-request-id': res.locals.correlationId } }
        let emailHashed
        try {
          const enc = await axios.post(CRYPTO_URI, { array: [ emailNorm ] }, CRYPTO_HDR)
          emailHashed = enc?.data?.['PubSub Response']?.payload?.[0]
        } catch { return undefined }
        const REQ_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
        const REQ_BODY = { findType: 'one', queryDepth: 'secured', filterBy: { 'secured.credentials.email.content.hashed': emailHashed } }
        const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
        try { const response = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS); return response?.data?.['PubSub Response']?.payload?.[0] } catch { return undefined }
      }
      const store = this.appConfig.cache.RecoveryRequests
      const entry = store[emailNorm]
      const expired = !entry || (Date.now() - (entry?.issuedAtEpoch||0)) > (5*60*1000)
      if (expired) { delete store[emailNorm] }
      const providedHashed = code ? hashCode(code.toString().trim().toUpperCase()) : ''
      const verified = !!entry && !expired && timingSafeEqualHex(entry.codeHashed, providedHashed)
      if (!verified) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid request.' } } })
      }
      let bcryptEncrypted
      try {
        const ENC_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
        const ENC_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'bcrypt' } }
        const enc = await axios.post(ENC_URI, { array: [newPassword] }, ENC_HDR)
        bcryptEncrypted = enc?.data?.['PubSub Response']?.payload?.[0]
      } catch {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Internal error.' } } })
      }
      const userDoc = await fetchUserByEmail(emailNorm)
      const isSuspended = !!(userDoc?.status?.suspensions?.isActive || userDoc?.status?.suspensions?.active || (Array.isArray(userDoc?.status?.suspensions) && userDoc?.status?.suspensions?.some(s => s?.active || s?.isActive)))
      if (!userDoc || isSuspended) {
        delete store[emailNorm]
        return res.status(401).send({ 'PubSub Response': { header: { status: 'Error', code: 401, message: 'Not permitted.' } } })
      }
      const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const passwordEntry = { content: { hashed: bcryptEncrypted }, dateEpoch: pubsubClock.getDateTimeAsEpoch(), suid: null, reason: 'recovery' }
      const REQ_BODY  = { action: '$push', filter: { _id: normalizeSnowflakeId(userDoc?._id) }, location: 'secured.credentials.password', update: passwordEntry }
      const REQ_HDRS  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      try {
        await axios.post(MDBIN_URI, REQ_BODY, REQ_HDRS)
        try { const uuidNorm = normalizeSnowflakeId(userDoc?._id); this.appConfig?.childComps?.session?.client?.emit('sync#user', { _id: uuidNorm }) } catch {}
        try {
          const SESSION_URI = `${API_PROTO}://${process.env.API_SESSION_ADDR}:${process.env.API_SESSION_PORT}/api/v1/session/rotate`
          const ROTATE_HDRS = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': res.locals.correlationId } }
          await axios.post(SESSION_URI, { uuid: normalizeSnowflakeId(userDoc?._id) }, ROTATE_HDRS)
        } catch {}
        const shouldInvalidate = !!invalidateSessions
        if (shouldInvalidate) { try { const uuidNorm = normalizeSnowflakeId(userDoc?._id); this.appConfig?.childComps?.session?.client?.emit('invalidate#user', { _id: uuidNorm }) } catch {} }
        delete store[emailNorm]
        return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Password reset successful.' } } })
      } catch (_err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to update password.' } } })
      }
    }

    switch (context) {
    case 'reset':    return await resetViaOldPassword()
    case 'recovery': return await resetViaRecovery()
    default:         return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid context.' } } })
    }
  }

  /**
   * Validates that the authentication token is an Access JWT (AJWT) not a Session JWT (SJWT)
   *
   * Ensures that endpoints requiring access-level authentication receive an AJWT token, not an SJWT.
   * AJWT tokens are used for authenticated API operations, while SJWT tokens are used for session
   * refresh operations. Skips validation if hCaptcha verification succeeded.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents (from preventInvalidAuthToken)
   * @param {string} res.locals.authTokenContents.type - Token type ('ajwt' or 'sjwt')
   * @param {boolean} res.locals.hCaptchaSuccess - If true, skips token type validation
   *
   * @returns {void} Calls next() if token is AJWT or hCaptcha succeeded, or sends 400 error
   *
   * @throws {400} Bad Request - Token is SJWT when AJWT is required
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.type, res.locals.hCaptchaSuccess
   *
   * @example
   * // Valid: Token type is 'ajwt' or hCaptcha succeeded
   * // Invalid: Token type is 'sjwt' returns 400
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

    LogErr(this?.appConfig?.meta?.name, __filename, 'Incorrect auth token provided... Why (•ิ_•ิ)? Expected AJWT and recieved SJWT. Suspicious.', { 'x-request-id': res.locals.correlationId })

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    403,
          message: `Incorrect auth token provided... Why (•ิ_•ิ)?`,
          worker:  process.pid
        }
      }
    })
  }

  /**
   * Validates that the authentication token is a Session JWT (SJWT) not an Access JWT (AJWT)
   *
   * Ensures that endpoints requiring session-level authentication (e.g., token refresh) receive
   * an SJWT token, not an AJWT. SJWT tokens are used for session management operations, while
   * AJWT tokens are used for general API access.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents (from preventInvalidAuthToken)
   * @param {string} res.locals.authTokenContents.type - Token type ('ajwt' or 'sjwt')
   *
   * @returns {void} Calls next() if token is SJWT, or sends 400 error
   *
   * @throws {400} Bad Request - Token is AJWT when SJWT is required
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.type
   *
   * @example
   * // Valid: Token type is 'sjwt'
   * // Invalid: Token type is 'ajwt' returns 400
   */
  preventIncorrectAuthTokenSJWT(req, res, next)
  {
    const {type} = res.locals.authTokenContents

    // Requesting token is not a valid AJWT - Ignore
    if(type === 'sjwt')
      return next()

    LogErr(this?.appConfig?.meta?.name, __filename, 'Incorrect auth token provided... Why (•ิ_•ิ)? Expected SJWT and recieved AJWT. Suspicious.', { 'x-request-id': res.locals.correlationId })

    res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    403,
          message: `Incorrect auth token provided... Why (•ิ_•ิ)? Expected SJWT and recieved AJWT. Suspicious`,
          worker:  process.pid
        }
      }
    })
  }

  /**
   * Extracts hCaptcha credentials from request headers
   *
   * Parses hCaptcha site key and response token from request headers. If not provided, the middleware
   * skips validation (allowing the request to proceed without hCaptcha). If provided, stores the
   * credentials in res.locals for subsequent hCaptcha verification.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers['hcaptcha-site-key'] - hCaptcha site key
   * @param {string} req.headers['hcaptcha-response'] - hCaptcha response token from client
   *
   * @returns {void} Always calls next() (validation happens in verifyHCaptchaToken)
   *
   * @sideeffects
   * - Reads from: req.headers['hcaptcha-site-key'], req.headers['hcaptcha-response']
   * - Writes to: res.locals.hcSiteKey, res.locals.hcResponse (if headers present)
   *
   * @example
   * // Headers present: Stores credentials for verification
   * // Headers absent: Skips hCaptcha (request continues)
   */
  preventMalformedHCaptcha(req,res,next)
  {
    /* TODO: Double check getting headers doesnt break node */
    /* Pull hCaptcha Credentials from Headers */
    const hcSiteKey = req.headers['hcaptcha-site-key']
    const hcResponse = req.headers['hcaptcha-response']

    /* If not provided - Ignore */
    if(hcSiteKey === undefined || hcResponse === undefined)
      return next()

    /* Store Credentials in Locals */
    res.locals.hcSiteKey = hcSiteKey
    res.locals.hcResponse = hcResponse

    /* Continue processing the request */
    return next()
  }

  /**
   * Verifies hCaptcha token with hCaptcha service
   *
   * Sends the hCaptcha response token to hCaptcha's verification API to confirm the user
   * completed the challenge. If verification succeeds, sets hCaptchaSuccess flag which allows
   * the request to bypass some authentication requirements (e.g., for account creation).
   * Skips verification if credentials were not provided in headers.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} res.locals.hcSiteKey - hCaptcha site key (from preventMalformedHCaptcha)
   * @param {string} res.locals.hcResponse - hCaptcha response token (from preventMalformedHCaptcha)
   *
   * @returns {void} Calls next() if verification succeeds or credentials absent, or sends error
   *
   * @throws {400} Bad Request - hCaptcha verification failed
   * @throws {500} Internal Server Error - Failed to communicate with hCaptcha service
   *
   * @sideeffects
   * - Reads from: res.locals.hcSiteKey, res.locals.hcResponse, process.env.API_HCAPTCHA_SECRET
   * - Writes to: res.locals.hCaptchaSuccess (set to true on successful verification)
   * - Makes HTTP requests to: https://hcaptcha.com/siteverify
   *
   * @example
   * // Valid: hCaptcha verification succeeds, sets hCaptchaSuccess = true
   * // Invalid: Verification fails or service error returns 400/500
   */
  async verifyHCaptchaToken(req,res,next)
  {
    /* If locals does not have hCaptcha credentials - Skip */
    if(res.locals.hcSiteKey === undefined || res.locals.hcResponse === undefined)
      return next()

    // Bypass if Playwright Mode
    if (process.env.API_PLAYWRIGHT_MODE === 'true') {
      LogInfo(this?.appConfig?.meta?.name, __filename, 'Playwright Mode: Bypassing hCaptcha Verification.', { 'x-request-id': res.locals.correlationId })
      res.locals.hCaptchaSuccess = true
      return next()
    }

    /* Parse & Define needed variables and endpoints */
    const verifyURL = 'https://hcaptcha.com/siteverify'
    const { hcSiteKey, hcResponse } = res.locals
    const { API_HCAPTCHA_SECRET } = process.env

    /* Append Parameters */
    const params = new URLSearchParams()
    params.append('response', hcResponse)
    params.append('secret',   API_HCAPTCHA_SECRET)
    params.append('siteKey',  hcSiteKey)

    try {
      /* Parse Axios Request */
      const response = await axios.post(verifyURL, params)
      const { data } = response
      const success = data?.success

      /* TODO: Reimplement Err Codes in the Future */

      /* Set Locals Upon Success & Continue */
      if (success) {
        res.locals.hCaptchaSuccess = true
        return next()
      }

      LogErr(this?.appConfig?.meta?.name, __filename, 'hCaptcha validation failed.', { 'x-request-id': res.locals.correlationId })

      return res.status(400).send({
        "PubSub Response": {
          header: {
            status: 'Error',
            code:   400,
            message: 'hCaptcha validation failed.',
            process: process.pid
          }
        }
      })

    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'hCaptcha responded with a request error', { 'x-request-id': res.locals.correlationId, error: err })

      return res.status(500).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    500,
            message: 'Axios failed to complete hCaptcha request.',
            pid:     process.pid
          },
          err: err
        }
      })
    }
  }

  /**
   * Updates user document in MongoDB via MDBIN node
   *
   * Sends the formatted update payload to MDBIN for database update. The update payload is
   * determined by determineMDBINDocUploadPayload middleware. Supports updates to preferences,
   * media colors, avatar, and banner.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for updates)
   *
   * @param {Object} res.locals.determinedUpdateRequestBody - Formatted update request body (from determineMDBINDocUploadPayload)
   *
   * @returns {void} Calls next() if update succeeds, or sends 500 error
   *
   * @throws {500} Internal Server Error - Failed to communicate with MDBIN or update document
   *
   * @sideeffects
   * - Reads from: res.locals.determinedUpdateRequestBody
   * - Makes HTTP requests to: MDBIN node /api/v1/mdbin/update
   *
   * @example
   * // Valid: Document updated successfully in database
   * // Invalid: MDBIN communication failure returns 500
   */
  async handleUpdateViaMDBIN(req, res, next)
  {
    // Requirements:
    // - Core must satisfy MDBIN's update requirements { location: String, filter: Object, update: Object } and is for single updates only.
    // - Core must be able to handle multiple updates given the client determining what should be updated (profile media, preferences, etc.).
    // - Endpoint must be generalized for all possible types of updates while protecting documents.
    const { API_MDBIN_ADDR, API_MDBIN_PORT } = process.env

    // Parse the config for proper request body construction
    const REQ_URI  = `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
    const REQ_BODY = res.locals?.determinedUpdateRequestBody
    const REQ_HDRS = {
      headers: {
        context:         req.headers?.context,
        'ms-secure-key': process.env.API_MS_SECURE_KEY
      }
    }

    try {
      await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
      LogInfo(
        this?.appConfig?.meta?.name,
        __filename,
        'Document update was a success.')
      return next()
    } catch (err) {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Document update failed when communicating with MDBIN.',
        err)
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:     500,
            message: 'Document update failed when communicating with MDBIN.'
          }
        }
      })
    }
  }

  /**
   * Parses URL path into tokens for route determination
   *
   * Splits the request URL into an array of path segments (tokens), filtering out empty strings.
   * Used by subsequent middleware to determine the operation type (create vs update) from the URL.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.url - Request URL path (e.g., '/api/v1/core/create')
   *
   * @returns {void} Always calls next()
   *
   * @sideeffects
   * - Reads from: req.url
   * - Writes to: res.locals.urlTokens (array of path segments, e.g., ['api', 'v1', 'core', 'create'])
   *
   * @example
   * // URL: '/api/v1/core/create' → urlTokens: ['api', 'v1', 'core', 'create']
   */
  performURLParsing(req,res,next)
  {
    // Retrieving URL endpoint paths as tokens and removing empty tokens
    res.locals.urlTokens = req.url.split('/').filter(token => token.length > 0)
    return next()
  }

  /**
   * Ensures document updates are only allowed for user context
   *
   * Validates that the update endpoint is only used for user document updates. Content documents
   * and other content types are immutable and cannot be updated through this endpoint.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for updates)
   *
   * @returns {void} Calls next() if context is 'user', or sends 400 error
   *
   * @throws {400} Bad Request - Non-user context provided for update operation
   *
   * @sideeffects
   * - Reads from: req.headers.context
   *
   * @example
   * // Valid: context === 'user'
   * // Invalid: context === 'content' returns 400
   */
  preventNonUserDocumentUpdating(req,res,next)
  {
    const { context } = req.headers

    // Only User document updates exist (for now) - all other forms of data is immutable.
    if (context !== 'user')
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'Document update requested with non-user context.'
      )
      return res.status(400).send({
        'PubSub Response': {
          headers: {
            code:    400,
            message: 'Document update requested with non-user context.'
          }
        }
      })
    }

    // Assuming all is good - continue
    return next()
  }

  /**
   * Parses the config file from multipart form data
   *
   * Extracts and parses the JSON config file from the request's multipart form data (req.files.config).
   * The config file contains the structured data for user/content creation or updates. Initializes
   * the imagePATHs array in res.locals for subsequent image processing middleware.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} req.files - Uploaded files from express-fileupload
   * @param {Object} req.files.config - Config file object
   * @param {Buffer} req.files.config.data - Config file buffer (JSON string)
   *
   * @returns {void} Calls next() if config parses successfully, or sends error response
   *
   * @throws {400} Bad Request - Missing config file
   * @throws {500} Internal Server Error - Failed to parse config JSON
   *
   * @sideeffects
   * - Reads from: req.files.config.data
   * - Writes to: res.locals.configObject (parsed JSON object), res.locals.imagePATHs (initialized as empty array)
   *
   * @example
   * // Valid: Config file present and valid JSON
   * // Invalid: Missing config or invalid JSON returns 400/500
   */
  performConfigParsing(req,res,next)
  {
    // Retrieve config buffer
    const configBuffer = req.files?.config?.data

    // Defining imagePATHs for further middleware processing
    res.locals.imagePATHs = []

    // Cannot complete request without request body...
    if (configBuffer === undefined)
    {
      LogErr(this?.appConfig?.meta?.name, __filename, 'No config file provided.', { 'x-request-id': res.locals.correlationId })

      return res.status(400).send({
        "PubSub Response": {
          header: {
            status:  'Error',
            code:    400,
            message: 'No config file provided.',
            pid:     process.pid
          }
        }
      })
    }

    // Parse the config and convert to JS object
    try {
      // Attempt to parse, assign to locals if success
      res.locals.configObject = JSON.parse(configBuffer.toString())

      // Inform Console
      LogInfo(this?.appConfig?.meta?.name, __filename, 'Config file parsed successfully. Continuing...', { 'x-request-id': res.locals.correlationId })

      // Continue middleware processing
      return next()
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to parse config file. Aborting...', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })

      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Failed to parse config file. Aborting...',
            pid:     process.pid
          },
          payload: err
        }
      })
    }

  }

  /**
   * Parses uploaded image files from multipart form data
   *
   * Extracts and validates uploaded image files (primaryImage, secondaryImage) from the request.
   * Only processes files for content creation (create endpoint) or user media updates (update endpoint
   * with location 'media.avatar' or 'media.banner'). Validates file extensions from MIME types and
   * extracts filenames. Content require at least a primary image.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context ('user' or 'content')
   * @param {Object} req.files - Uploaded files from express-fileupload
   * @param {Object} req.files.primaryImage - Primary image file (required for content)
   * @param {Object} req.files.secondaryImage - Secondary image file (optional)
   *
   * @param {Array} res.locals.urlTokens - URL path segments (from performURLParsing)
   * @param {Object} res.locals.configObject - Parsed config object (from performConfigParsing)
   *
   * @returns {void} Calls next() if files are valid or not required, or sends 400 error
   *
   * @throws {400} Bad Request - Missing required primary image for content, or invalid file format
   *
   * @sideeffects
   * - Reads from: req.files, res.locals.urlTokens, res.locals.configObject.location
   * - Writes to: res.locals.imageFiles (array of file objects with filename and extension)
   *
   * @example
   * // Valid: Files present and valid MIME types (image/jpeg, image/png, image/gif, image/webp)
   * // Invalid: Missing primary image for content creation returns 400
   */
  performFileParsing(req, res, next)
  {
    // Determining create/update status
    const reqType = res.locals?.urlTokens[3]

    // Request context
    const { context } = req.headers

    // Define imageFiles empty-set to be referenced in future middleware
    res.locals.imageFiles = [undefined, undefined]

    // Determining file processing skip condition
    let isSkipConditionMet = false
    switch (reqType) {
    case 'create':
      // Only allow files to be parsed for Content on document CREATE
      isSkipConditionMet = context !== 'content'
      break
    case 'update':
      // Only allow files to be parsed for Users on document UPDATE
      const isRelevantContext = context === 'user'
      const isRelevantUpdate = res.locals.configObject.location === 'media.banner' || res.locals.configObject.location === 'media.avatar'
      isSkipConditionMet = !(isRelevantContext && isRelevantUpdate)
      break
    }
    // Performing the check
    if (isSkipConditionMet)
      return next()

    // Primary image is at least required for content
    if (context === 'content' && !req?.files?.primaryImage) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Required primary image not provided. Rejecting request...', { 'x-request-id': res.locals.correlationId })

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  400,
            message: 'Required primary image not provided. Rejecting request...',
            pid:     process.pid
          }
        }
      })
    }

    // Retrieve files
    var files = [
      req?.files?.primaryImage,
      req?.files?.secondaryImage
    ]

    // Defining essential file name regex checks
    let filenameRegex = /([^\\]*)\./

    // Iterate over files and perform checks on the file data
    let idx = 0
    for (const file of files) {
      // Skipping invalid files
      if (file === undefined)
      {
        idx++
        continue
      }

      let filename  = filenameRegex.exec(file?.name)[1]

      const getExtensionFromMime = (mime) => {
        const map = {
          'image/jpeg': 'jpg',
          'image/png':  'png',
          'image/gif':  'gif',
          'image/webp': 'webp',
        }
        return map[mime] || null
      }
      let extension = getExtensionFromMime(file?.mimetype)

      // Checking if the regular expression check was nominal
      if(filename !== null || extension !== null)
      {
        LogInfo(this?.appConfig?.meta?.name, __filename, 'Successfully parsed the image filename and extension.', { 'x-request-id': res.locals.correlationId })

        // Replace undefines with image objects
        res.locals.imageFiles[idx++] = {
          ...file,
          filename,
          extension
        }
      }
    }

    // If the image files array was not populated - something went wrong.
    if (!!res.locals.imageFiles[0] && !!res.locals.imageFiles[1])
    {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to parse the image filename or extension.', { 'x-request-id': res.locals.correlationId })

      return res.status(400).send({
        'PubSub Response': {
          header: {
            status:  400,
            message: 'Failed to parse the image filename(s) or extension(s).',
            pid:     process.pid
          }
        }
      })
    }

    // Continue processing
    return next()
  }

  /**
   * Validates and processes CDN image paths for user media
   *
   * Validates that provided CDN paths for avatar/banner are either default profile images or
   * user-owned paths. Only applies to user context. For updates, only processes if location
   * is 'media.avatar' or 'media.banner'. Strips size modifiers from paths. If invalid paths
   * are provided, requires that corresponding image files be uploaded as an alternative.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware)
   * @param {Object} req.files - Uploaded files (checked as alternative if paths invalid)
   *
   * @param {Array} res.locals.urlTokens - URL path segments (from performURLParsing)
   * @param {Object} res.locals.configObject - Parsed config object
   * @param {string} res.locals.configObject.user.media.avatarCdnPath - Avatar CDN path (for create)
   * @param {string} res.locals.configObject.user.media.bannerCdnPath - Banner CDN path (for create)
   * @param {string} res.locals.configObject.update.avatarCdnPath - Avatar CDN path (for update)
   * @param {string} res.locals.configObject.update.bannerCdnPath - Banner CDN path (for update)
   * @param {string} res.locals.configObject.location - Update location (for update)
   * @param {Object} res.locals.authTokenContents - Decrypted JWT (for user ID validation)
   *
   * @returns {void} Calls next() if paths are valid or files provided, or sends 400 error
   *
   * @throws {400} Bad Request - Invalid CDN paths with no file alternative
   *
   * @sideeffects
   * - Reads from: res.locals.configObject, res.locals.authTokenContents.ids.uuid, req.files
   * - Writes to: res.locals.imagePATHs (array with validated paths or undefined)
   *
   * @example
   * // Valid: Default path (/profile_defaults/primary/astronaught.png) or user-owned path (/user/{uuid}/avatar/...)
   * // Valid: Invalid path but file uploaded as alternative
   * // Invalid: Invalid path with no file alternative returns 400
   */
  performImagePathParsing(req,res,next) {
    // Determining create/update status
    const reqType = res.locals?.urlTokens[3]

    // Retrieving header context
    const { context } = req.headers

    // Image Path Processing is EXCLUSIVE to User Context
    if (context !== 'user')
      return next()

    // Skip Image Path Processing for Non-Media User Updates
    const location = res.locals.configObject?.location
    if (reqType === 'update' && !(location === 'media.avatar' || location === 'media.banner'))
      return next()

    // Additional user processing checks required for file paths
    // Note: This implementation is ugly.
    let avatarCdnPath, bannerCdnPath
    if (reqType === 'create') {
      avatarCdnPath = res.locals.configObject?.user?.media?.avatarCdnPath
      bannerCdnPath = res.locals.configObject?.user?.media?.bannerCdnPath
    } else if (reqType === 'update') {
      avatarCdnPath = res.locals.configObject?.update?.avatarCdnPath
      bannerCdnPath = res.locals.configObject?.update?.bannerCdnPath
    }

    // Omit size modifiers in the string
    avatarCdnPath = avatarCdnPath?.replace(/\d*\.?\d+x@/g, '')
    bannerCdnPath = bannerCdnPath?.replace(/\d*\.?\d+x@/g, '')

    // Determine if the provided path is valid default or user uploaded path
    let _id = res?.locals?.authTokenContents?.ids?.uuid
    if (typeof _id === 'object')
      _id = new Long(_id?.low, _id?.high, _id?.unsigned).toString()

    const isPrimaryPathValid   = AVAIL_PRIMARY_CDN_PATHS?.includes(avatarCdnPath) || avatarCdnPath?.startsWith(`/user/${_id}/avatar`)
    const isSecondaryPathValid = AVAIL_SECONDARY_CDN_PATHS?.includes(bannerCdnPath) || bannerCdnPath?.startsWith(`/user/${_id}/banner`)

    const isAvatarFileProvidedInPlace = !!(!isPrimaryPathValid && req.files.primaryImage)
    const isBannerFileProvidedInPlace = !!(!isSecondaryPathValid && req.files.secondaryImage)
    const isAlternativeProvided = isAvatarFileProvidedInPlace || isBannerFileProvidedInPlace

    // If a CDN paths provided exist and are valid - continue
    const validCDNPathsProvided = (!!avatarCdnPath && isPrimaryPathValid) || (!!bannerCdnPath && isSecondaryPathValid)
    if (!validCDNPathsProvided && !isAlternativeProvided)
    {
      LogErr(
        this?.appConfig?.meta?.name,
        __filename,
        'User request provided invalid primary/secondary CDN paths with no file alternative provided.'
      )
      return res.status(400).send({
        'PubSub Response': {
          header: {
            code: 400,
            message: 'User request provided invalid primary/secondary CDN paths with no file alternative provided.'
          }
        }
      })
    }

    // Reference by MDBIN/CDN upload middleware
    res.locals.imagePATHs = [
      isPrimaryPathValid ? avatarCdnPath : undefined,
      isSecondaryPathValid ? bannerCdnPath : undefined
    ]

    // Continue processing
    return next()
  }

  /**
   * Syncs updated user document with Session node
   *
   * Emits a sync event to the Session node to propagate user document updates to connected
   * clients and other nodes. Only applies to user context updates. This ensures that all
   * nodes have the latest user data after an update.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this handler)
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents
   * @param {string} res.locals.authTokenContents.ids.uuid - User UUID to sync
   *
   * @returns {void} Sends HTTP 200 response with success message
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents.ids.uuid
   * - Emits socket events: 'sync#user' (syncs user document with Session node)
   *
   * @example
   * // Valid: User document synced with Session node, returns 200
   */
  async handleUpdateViaSession(req,res)
  {
    // Repurposing middleware
    const { context } = req.headers

    // TODO: Add support for content updates for permissions and what not via moderation.
    let _id = context === 'user' && normalizeSnowflakeId(res.locals?.authTokenContents?.ids?.uuid)

    // Update if valid id provided
    if (_id) { this.appConfig.childComps.session.client.emit(`sync#${context}`, { _id }) }

    // Return status
    return res.status(200).send({
      'PubSub Response': {
        header: {
          status:   'Success',
          code:     200,
          message: 'Document update was a success.'
        }
      }
    })
  }

  /**
   * Waits for Session to sync a newly created document into local storage.
   *
   * Emits `sync#<context>` to Session and resolves only after Session acknowledges that
   * the newly created user/content document was fetched from MDBIN and stored locally.
   *
   * @param {string} context - Request context (`user` or `content`)
   * @param {string|number|Object} _id - Created document id to sync
   *
   * @returns {Promise<Object>} Resolves with Session sync acknowledgement
   *
   * @throws {Error} If Session times out or returns an unsuccessful acknowledgement
   *
   * @sideeffects
   * - Emits socket event: `sync#<context>` to `this.appConfig.childComps.session.client`
   */
  syncCreatedDocViaSession(context, _id)
  {
    return new Promise((resolve, reject) => {
      this.appConfig.childComps.session.client
        .timeout(5000)
        .emit(`sync#${context}`, { _id }, (err, ack) => {
          if (err) return reject(err)
          return ack?.success ? resolve(ack) : reject(new Error(`Session ${context} sync failed.`))
        })
    })
  }

  /**
   * Syncs newly created user/content documents with Session before continuing.
   *
   * Runs after MDBIN creates the document. The response is not sent until Session confirms
   * its in-memory storage includes the new document, preventing immediate socket connection
   * races for newly created accounts and keeping content creation fanout consistent.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (`user` or `content`)
   *
   * @param {string} res.locals.snowflakeID - Generated snowflake ID for content creation
   * @param {Object} res.locals.ajwtObj - Generated AJWT object for user creation
   *
   * @returns {void} Calls next() after successful Session sync, or sends 500 response
   *
   * @throws {500} Internal Server Error - Session sync fails or times out
   *
   * @sideeffects
   * - Reads from: req.headers.context, res.locals.snowflakeID, res.locals.ajwtObj
   * - Emits socket event: `sync#user` or `sync#content` to Session
   */
  async handleCreateViaSession(req,res,next)
  {
    const { context } = req.headers
    const _id = context === 'content' ? res.locals?.snowflakeID : res.locals?.ajwtObj?.ids?.uuid

    try {
      await this.syncCreatedDocViaSession(context, _id)
      return next()
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to sync created document with Session node.', { 'x-request-id': res.locals.correlationId, context, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Failed to sync created document.',
            pid:     process.pid
          }
        }
      })
    }
  }

  /**
   * Initializes session batch data for new user via Session node
   *
   * Creates a new session batch hash for a newly created user account. The session batch hash
   * is used to invalidate all user tokens when needed (e.g., password change, security breach).
   * Only applies to user creation context. The batch hash is stored in cache and included in
   * the user's initial JWTs.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'user' for this middleware)
   *
   * @param {string} res.locals.snowflakeID - Generated snowflake ID (user UUID)
   *
   * @returns {void} Calls next() if batch created successfully, or sends 500 error
   *
   * @throws {500} Internal Server Error - Failed to communicate with Session node or create batch
   *
   * @sideeffects
   * - Reads from: res.locals.snowflakeID
   * - Writes to: res.locals.sessionBatchHash (generated batch hash)
   * - Makes HTTP requests to: Session node /api/v1/session/rotate (context: 'sessionbatch')
   *
   * @example
   * // Valid: Session batch hash generated and stored in res.locals.sessionBatchHash
   * // Invalid: Session node communication failure returns 500
   */
  async handleCreateSessionBatchDataViaSession(req,res,next)
  {
    const { context } = req.headers

    // Only applicable to user creation flow
    if (context !== 'user')
      return next()

    const {
      API_SESSION_ADDR,
      API_SESSION_PORT,
      API_MS_SECURE_KEY
    } = process.env

    const uuid = normalizeSnowflakeId(res.locals?.snowflakeID)

    if (!uuid) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Missing or invalid snowflakeID when creating session batch data.', { 'x-request-id': res.locals.correlationId })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Internal error while initializing session batch.',
            pid:     process.pid
          }
        }
      })
    }

    const SESSION_URI = `http://${API_SESSION_ADDR}:${API_SESSION_PORT}/api/v1/session/rotate`
    const BODY = { uuid }
    const HEADERS = {
      headers: {
        'ms-secure-key': API_MS_SECURE_KEY,
        context: 'sessionbatch'
      }
    }

    try {
      const response = await axios.post(SESSION_URI, BODY, HEADERS)
      const batch = response?.data?.['PubSub Response']?.payload?.batch

      if (batch)
        res.locals.sessionBatchHash = batch

      LogInfo(this?.appConfig?.meta?.name, __filename, 'Successfully initialized session batch for new user.', { 'x-request-id': res.locals.correlationId, uuid, batch })

      return next()
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to initialize session batch for new user.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Failed to initialize session batch data.',
            pid:     process.pid
          }
        }
      })
    }
  }

  /**
   *
   * @param {*} req
   * @param {*} res
   * @param {*} next
   */
  async handleCreateJWTsViaCrypto(req,res,next)
  {
    const { context } = req.headers

    // Only applicable to user creation flow
    if (context !== 'user')
      return next()

    const { API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT, API_MS_SECURE_KEY } = process.env

    const uuid = normalizeSnowflakeId(res.locals?.snowflakeID)
    const sessionBatchHash = res.locals?.sessionBatchHash

    if (!uuid) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Missing or invalid snowflakeID when generating JWTs for new user.', { 'x-request-id': res.locals.correlationId })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Internal error while generating credentials.',
            pid:     process.pid
          }
        }
      })
    }

    const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
    const HEADERS = {
      headers: {
        context: 'jwts',
        'ms-secure-key': API_MS_SECURE_KEY
      }
    }
    const BODY = {
      ids: { uuid },
      typesRequested: { sjwt: true, ajwt: true },
      ...(sessionBatchHash ? { sessionBatchHash } : {})
    }

    try {
      const response = await axios.post(CRYPTO_URI, BODY, HEADERS)
      const payload = response?.data?.['PubSub Response']?.payload || []
      const [sjwtObj, ajwtObj] = payload

      if (!sjwtObj || !ajwtObj) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Crypto did not return expected JWT payload for user creation.', { 'x-request-id': res.locals.correlationId })
        return res.status(500).send({
          'PubSub Response': {
            header: {
              code:    500,
              status:  'Error',
              message: 'Crypto node failed to generate credentials.',
              pid:     process.pid
            }
          }
        })
      }

      res.locals.sjwtObj = sjwtObj
      res.locals.ajwtObj = ajwtObj

      const suid = normalizeSnowflakeId(sjwtObj?.ids?.suid)
      const { deviceClass, deviceName } = this.parseLoginDeviceUserAgent(req?.headers?.['user-agent'])
      const deviceRegistration = await this.registerSessionDevice(uuid, suid, {
        suid,
        deviceClass,
        deviceName,
        userAgent: req?.headers?.['user-agent'] || '',
        connectedAt: Date.now()
      }, res.locals.correlationId)
      if (!deviceRegistration.success) {
        return res.status(500).send({
          'PubSub Response': {
            header: {
              code:    500,
              status:  'Error',
              message: 'Session node failed to register initial device.',
              pid:     process.pid
            }
          }
        })
      }

      LogInfo(this?.appConfig?.meta?.name, __filename, 'Successfully generated JWTs for new user via Crypto.', { 'x-request-id': res.locals.correlationId })

      return next()
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Communication with Crypto node failed when generating JWTs for new user.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code:    500,
            status:  'Error',
            message: 'Axios request to Crypto failed while generating credentials. Aborting...',
            pid:     process.pid
          }
        }
      })
    }
  }

  /**
   * Validates user login credentials via MDBIN node
   *
   * Sends credentials to MDBIN for verification. Skips validation if mfaAuth is present
   * (user is providing 2FA code after credentials were already validated). Stores the
   * verification result in res.locals.mdbinResult for subsequent middleware.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} req.body - Request body
   * @param {Object} req.body.data - Login credentials (email/username and password)
   * @param {Object} req.body.mfaAuth - MFA authentication data (if present, skips credential validation)
   * @param {Object} req.body.network - Network information (optional, defaults to req.ip and user-agent)
   *
   * @returns {void} Calls next() if credentials valid or MFA auth present, or sends error response
   *
   * @throws {401} Unauthorized - Invalid credentials
   * @throws {500} Internal Server Error - Failed to communicate with MDBIN node
   *
   * @sideeffects
   * - Reads from: req.body.data, req.body.mfaAuth, req.ip, req.headers['user-agent']
   * - Writes to: res.locals.mdbinResult (stores verification result: { userId, permissions })
   * - Makes HTTP requests to: MDBIN node /api/v1/mdbin/access (context: 'login')
   *
   * @example
   * // Valid: Credentials verified, result stored in res.locals.mdbinResult
   * // Valid: MFA auth present, skips credential validation
   * // Invalid: Invalid credentials returns 401
   */
  async handleUserLoginCredentials(req,res,next)
  {
    const { mfaAuth } = req.body

    // Skip credential validation if MFA auth is present
    if (mfaAuth && mfaAuth.challengeId) return next()

    const { data } = req.body

    const {
      API_MDBIN_ADDR,
      API_MDBIN_PORT
    } = process.env

    const form = {
      data,
      network: {
        ip:        req?.ip,
        userAgent: req?.headers['user-agent']
      }
    }

    const connection_uri = `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/access`
    await axios.post(connection_uri, form, {
      headers: {
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        context: 'login',
        'x-request-id': res.locals.correlationId
      }
    })
      .then(result => {
        const { payload } = result.data['PubSub Response']
        res.locals.mdbinResult = payload // Store result for next middleware
        return next()
      })
      .catch(err => {
        LogErr(
          this?.appConfig?.meta?.name,
          __filename,
          'Failed to verify credentials via MdbIn.',
          { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) }
        )
        const upstreamStatus = err?.response?.status || 500
        const isCredentialFailure = upstreamStatus === 400 || upstreamStatus === 401
        const responseStatus = isCredentialFailure ? 400 : 500
        const responseMessage = isCredentialFailure
          ? 'Incorrect sign-in information provided.'
          : 'Something went wrong... Please try again later.'
        return res
          .status(responseStatus)
          .send({
            "PubSub Response": {
              header: {
                code: responseStatus,
                status: 'Error',
                message: responseMessage,
                pid: process.pid
              }
            }
          })
      })
  }

  /**
   * Blocks seeded high-privilege accounts from logging in outside trusted networks.
   *
   * For credential requests, the submitted email is checked directly. For MFA follow-up
   * requests, the pending login cache is consulted so the same network restriction applies
   * after the password phase has already succeeded.
   */
  preventRestrictedAccountLoginOutsideTrustedNetwork(req, res, next)
  {
    const email = normalizeEmail(req?.body?.data?.email)
    const mfaChallengeId = String(req?.body?.mfaAuth?.challengeId || '').trim()
    const pendingState = mfaChallengeId ? this.appConfig.cache.UserLoginPendingMFA[mfaChallengeId] : undefined
    const protectedLoginEmail = pendingState?.protectedLoginEmail || email
    const requiresTrustedNetworkForLogin =
      pendingState?.requiresTrustedNetworkForLogin === true ||
      DEFAULT_RESTRICTED_LOGIN_EMAILS.has(protectedLoginEmail)

    res.locals.requiresTrustedNetworkForLogin = requiresTrustedNetworkForLogin
    res.locals.protectedLoginEmail = protectedLoginEmail

    if (!requiresTrustedNetworkForLogin) {
      return next()
    }

    const requestIp = normalizeNetworkIp(req?.ip)
    if (isTrustedNetworkIp(requestIp)) {
      return next()
    }

    LogWarn(
      this?.appConfig?.meta?.name,
      __filename,
      'Blocked protected account login attempt from outside trusted network.',
      {
        'x-request-id': res.locals.correlationId,
        email: protectedLoginEmail,
        ip: requestIp,
        userAgent: req?.headers?.['user-agent'],
        mode: mfaChallengeId ? 'mfa' : 'credentials',
        securityFlag: 'restricted-account-out-of-network-login-attempt'
      }
    )

    const isCredentialPhase = !mfaChallengeId
    const responseStatus = isCredentialPhase ? 400 : 403
    const responseMessage = isCredentialPhase
      ? 'Incorrect sign-in information provided.'
      : 'This account may only sign in from a trusted network.'

    return res.status(responseStatus).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: responseStatus,
          message: responseMessage,
          pid: process.pid
        }
      }
    })
  }

  /**
   * Checks if user has 2FA enabled after successful credential verification
   *
   * Queries the user document to check if 2FA (email or TOTP) is enabled. If enabled, stores
   * pending login state in cache and returns 202 with available 2FA methods. This allows the
   * client to prompt the user to select their 2FA method. Skips check if mfaAuth is present
   * (user is already providing 2FA code).
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} req.body.mfaAuth - MFA authentication data (if present, skips 2FA check)
   *
   * @param {Object} res.locals.mdbinResult - Credential verification result (from handleUserLoginCredentials)
   * @param {string} res.locals.mdbinResult.userId - User ID from credential verification
   *
   * @returns {void} Calls next() if 2FA not enabled or MFA auth present, or sends 202 with 2FA methods
   *
   * @throws {202} Accepted - 2FA required, returns available methods (email, totp)
   *
   * @sideeffects
   * - Reads from: res.locals.mdbinResult.userId
   * - Writes to: this.appConfig.cache.UserLoginPendingMFA[challengeId] (stores pending login state)
   * - Makes HTTP requests to: MDBIN node /api/v1/mdbin/query (to check 2FA status)
   *
   * @example
   * // Valid: 2FA not enabled, continues to handleSuccessfulLogin
   * // Valid: 2FA enabled, returns 202 with availableMethods: ['email', 'totp']
   */
  async check2FAStatusAfterCredentialsValidated(req, res, next) {
    const { mfaAuth } = req.body

    // Skip if MFA auth is present (user is providing MFA code)
    if (mfaAuth && mfaAuth.challengeId) return next()

    const { userId } = res.locals.mdbinResult
    if (userId === undefined || userId === null) return next()

    try {
      const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT } = process.env
      const Q_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const Q_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      const Q_BDY = { findType: 'id', queryDepth: 'secured', filterBy: { _id: userId } }

      const response = await axios.post(Q_URI, Q_BDY, Q_HDRS)
      const userDoc = response?.data?.['PubSub Response']?.payload?.[0]

      if (!userDoc) {
        LogWarn(this?.appConfig?.meta?.name, __filename, 'User document not found during 2FA check.', { 'x-request-id': res.locals.correlationId })
        return res.status(500).send({
          'PubSub Response': {
            header: {
              status: 'Error',
              code: 500,
              message: 'Something went wrong... Please try again later.',
              pid: process.pid
            }
          }
        })
      }

      const email2FAEnabled = !!userDoc?.secured?.multiFactorAuthentication?.email?.enabled
      const totp2FAEnabled = !!userDoc?.secured?.multiFactorAuthentication?.timeBasedOneTimePassword?.enabled
      const has2FA = email2FAEnabled || totp2FAEnabled

      if (has2FA) {
        const availableMethods = []
        if (email2FAEnabled) availableMethods.push('email')
        if (totp2FAEnabled) availableMethods.push('totp')
        // Backup codes not supported initially
        // availableMethods.push('backup')

        // Store pending MFA state in cache under an opaque challenge ID rather than a user UUID.
        const challengeId = crypto.randomBytes(18).toString('hex')
        const uuid = normalizeSnowflakeId(userId)
        const network = req.body.network || {
          ip: req?.ip,
          userAgent: req?.headers['user-agent']
        }
        this.appConfig.cache.UserLoginPendingMFA[challengeId] = {
          challengeId,
          userId: uuid,
          network,
          issuedAtEpoch: Date.now(),
          availableMethods,
          requiresTrustedNetworkForLogin: res.locals.requiresTrustedNetworkForLogin === true,
          protectedLoginEmail: res.locals.protectedLoginEmail
        }

        LogInfo(this?.appConfig?.meta?.name, __filename, '2FA required for login.', { 'x-request-id': res.locals.correlationId, userId, availableMethods })

        return res.status(202).send({
          'PubSub Response': {
            header: {
              status: 'Accepted',
              code: 202,
              message: '2FA verification required',
              pid: process.pid
            },
            payload: {
              requires2FA: true,
              availableMethods: availableMethods,
              challengeId
            }
          }
        })
      }

      return next()
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to check 2FA status during login.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 500,
            message: 'Something went wrong... Please try again later.',
            pid: process.pid
          }
        }
      })
    }
  }

  /**
   * Validates that an email MFA OTP request is tied to a cached pending login challenge.
   *
   * Expired challenges are expected to be evicted by `cleanupExpiredMfaCache()`.
   * Once evicted, this middleware intentionally treats them the same as any other
   * missing pending login and returns the generic "login again" response.
   */
  preventNonPendingLogin(req, res, next)
  {
    const challengeId = String(req?.body?.challengeId || '').trim()
    if (!challengeId) {
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, message: 'No pending 2FA login found. Please login again.' }
        }
      })
    }

    const pendingState = this.appConfig.cache.UserLoginPendingMFA[challengeId]
    if (!pendingState) {
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, message: 'No pending 2FA login found. Please login again.' }
        }
      })
    }

    return next()
  }

  /**
   * Prevents a pending MFA challenge from being used with a route whose intent
   * does not match the MFA methods allowed for that challenge.
   */
  preventIntentMismatch(req, res, next)
  {
    const challengeId = String(req?.body?.challengeId || '').trim()
    const pendingState = this.appConfig.cache.UserLoginPendingMFA[challengeId]

    if (!pendingState?.availableMethods?.includes('email')) {
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, message: 'Email 2FA is not available for this login.' }
        }
      })
    }

    return next()
  }

  /**
   * Verifies MFA code for login authentication
   *
   * Validates the 2FA code provided by the user (TOTP or email OTP). Restores the pending
   * login state from cache (created by check2FAStatusAfterCredentialsValidated) and continues
   * to handleSuccessfulLogin. Only processes if mfaAuth is present in request body.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {Object} req.body.mfaAuth - MFA authentication data
   * @param {string} req.body.mfaAuth.challengeId - Pending MFA login challenge ID
   * @param {string} req.body.mfaAuth.code - 2FA code (TOTP or email OTP)
   * @param {string} req.body.mfaAuth.type - 2FA method ('totp' or 'email')
   *
   * @returns {void} Calls next() if no MFA auth present or code valid, or sends error response
   *
   * @throws {400} Bad Request - Invalid MFA data, no pending login, expired session, or invalid code
   * @throws {500} Internal Server Error - Failed to verify TOTP or load user document
   *
   * @sideeffects
   * - Reads from: req.body.mfaAuth, this.appConfig.cache.UserLoginPendingMFA[challengeId], this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId]
   * - Writes to: res.locals.mdbinResult (restores pending state), req.body.network (restores network info)
   * - Deletes from: this.appConfig.cache.UserLoginPendingMFA[challengeId] (consumes pending state), this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId] (consumes email OTP)
   * - Makes HTTP requests to: MDBIN node (to load TOTP secret), Crypto node (to decrypt TOTP secret)
   *
   * @example
   * // Valid: TOTP or email OTP verified, continues to handleSuccessfulLogin
   * // Invalid: Invalid code, expired session, or no pending login returns 400
   */
  async handleUserLoginMFA(req, res, next) {
    const { mfaAuth } = req.body

    // Skip if no MFA auth present (user doesn't have 2FA or already passed)
    if (!mfaAuth || !mfaAuth.challengeId) {
      return next()
    }

    const challengeId = String(mfaAuth.challengeId || '').trim()
    const { code, type } = mfaAuth

    if (!challengeId || !code || !type) {
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, message: 'Invalid MFA authentication data.' }
        }
      })
    }

    // Check if user has pending MFA login
    const pendingState = this.appConfig.cache.UserLoginPendingMFA[challengeId]
    if (!pendingState) {
      return res.status(400).send({
        'PubSub Response': {
          header: { status: 'Error', code: 400, message: 'No pending MFA login found. Please login again.' }
        }
      })
    }

    const uuid = normalizeSnowflakeId(pendingState.userId)

    // Verify MFA code based on type
    const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env

    if (type === 'totp') {
      // Verify TOTP
      const Q_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const Q_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      const Q_BDY = { findType: 'id', queryDepth: 'secured', filterBy: { _id: uuid } }
      let doc
      try {
        const qres = await axios.post(Q_URI, Q_BDY, Q_HDR)
        doc = qres?.data?.['PubSub Response']?.payload?.[0]
      } catch (_err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to load TOTP secret.' } } })
      }
      const enc = doc?.secured?.multiFactorAuthentication?.timeBasedOneTimePassword?.secret?.encrypted
      if (!enc) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'TOTP not enrolled.' } } })
      const D_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
      const D_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes', 'x-request-id': res.locals.correlationId } }
      let secretB32
      try {
        const dres = await axios.post(D_URI, { array: [enc] }, D_HDR)
        ;[secretB32] = dres?.data?.['PubSub Response']?.payload || []
      } catch (_err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to decrypt TOTP secret.' } } })
      }
      const ok = await this.#totpVerify({ secretB32, code })
      if (!ok) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid TOTP code.' } } })
    } else if (type === 'email') {
      // Verify email OTP from cache
      const entry = this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId]
      if (!entry) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Email OTP not found. Please request a new code.' } } })
      const now = Math.floor(Date.now()/1000)
      if (entry.expiresAt < now) {
        delete this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId]
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Email OTP expired.' } } })
      }
      let codeHash
      try { [codeHash] = await this.#hashSHAArray([String(code||'')], res.locals.correlationId) }
      catch (_err) { return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to hash email code.' } } }) }
      if (codeHash !== entry.codeHashed) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid email OTP.' } } })
      // Clean up cache after successful verification
      delete this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId]
    } else if (type === 'backup') {
      // Backup codes not supported initially
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Backup codes are not supported.' } } })
      /*
      // Verify backup code
      const Q_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const Q_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user' } }
      const Q_BDY = { findType: 'id', queryDepth: 'secured', filterBy: { _id: uuid } }
      let doc
      try {
        const qres = await axios.post(Q_URI, Q_BDY, Q_HDR)
        doc = qres?.data?.['PubSub Response']?.payload?.[0]
      } catch (err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to load backup codes.' } } })
      }
      const sets = doc?.secured?.recovery?.codes || []
      const hashes = sets?.at(-1)?.codeSet?.hashes || []
      const D_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
      const D_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'bcrypt' } }
      let ok = false
      try {
        for (const h of hashes) {
          const r = await axios.post(D_URI, { array: [String(code||''), h] }, D_HDR)
          if (r?.data?.['PubSub Response']?.payload?.[0] === true) { ok = true; break }
        }
      } catch (err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to verify backup code.' } } })
      }
      if (!ok) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid backup code.' } } })
      */
    } else {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid MFA type.' } } })
    }

    // MFA verified - restore pending state and continue to handleSuccessfulLogin
    res.locals.mdbinResult = { userId: pendingState.userId }
    req.body.network = pendingState.network

    // Clean up pending state
    delete this.appConfig.cache.UserLoginPendingMFA[challengeId]

    LogInfo(this?.appConfig?.meta?.name, __filename, 'MFA verified for login.', { 'x-request-id': res.locals.correlationId, challengeId, uuid, type })

    return next()
  }

  /**
   * Completes successful user login and returns JWT tokens
   *
   * Endpoint: POST /api/v1/core/access/login
   *
   * Final handler in the login flow. Manages session batch hashes (for token revocation),
   * enforces device limits (max 3 devices per user), generates SJWT and AJWT tokens, stores
   * session information in database, and returns tokens to the client.
   *
   * Device Management:
   * - Queries current session batch data to check device count
   * - If device limit (3) reached, rejects login with 409 Conflict
   * - If no session batch exists, creates new one
   * - If within limit, increments device count and uses existing batch hash
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function (not used, always sends response)
   *
   * @param {Object} res.locals.mdbinResult - Credential verification result (from handleUserLoginCredentials or handleUserLoginMFA)
   * @param {string} res.locals.mdbinResult.userId - User ID from credential verification
   *
   * @returns {void} Sends HTTP response with JWT tokens or error
   *
   * @throws {200} Success - Returns SJWT and AJWT tokens
   * @throws {409} Conflict - Maximum device limit (3) reached (too many concurrent device sessions)
   * @throws {500} Internal Server Error - Failed to generate tokens, store session, or communicate with nodes
   *
   * @sideeffects
   * - Reads from: res.locals.mdbinResult.userId, req.body.network
   * - Writes to: MDBIN node (stores session object in user document)
   * - Makes HTTP requests to: Session node (query/rotate/increment session batch), Crypto node (generate JWTs, encrypt network info), MDBIN node (store session)
   *
   * @example
   * POST /api/v1/core/access/login
   * Body: { data: { email: '...', password: '...' } }
   * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, payload: [sjwtContents, ajwtContents] } }
   */
  async querySessionBatchData(uuid, correlationId) {
    try {
      const sessionReqUri = `${process.env.API_PROTO}://${process.env.API_SESSION_ADDR}:${process.env.API_SESSION_PORT}/api/v1/session/query`
      const sessionReqHeaders = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': correlationId } }
      const response = await axios.post(sessionReqUri, { uuid }, sessionReqHeaders)
      return {
        success: true,
        data: response?.data?.['PubSub Response']?.payload?.batch,
        deviceCount: response?.data?.['PubSub Response']?.payload?.deviceCount || 0,
        devices: response?.data?.['PubSub Response']?.payload?.devices || []
      }
    } catch (error) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to query session batch data.', { 'x-request-id': correlationId })
      LogDebug(this?.appConfig?.meta?.name, __filename, 'Session batch query upstream error.', { 'x-request-id': correlationId, upstreamError: error })
      return { success: false, error: error.message }
    }
  }

  async rotateSessionBatchData(uuid, correlationId) {
    try {
      const sessionReqUri = `${process.env.API_PROTO}://${process.env.API_SESSION_ADDR}:${process.env.API_SESSION_PORT}/api/v1/session/rotate`
      const sessionReqHeaders = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': correlationId } }
      const response = await axios.post(sessionReqUri, { uuid }, sessionReqHeaders)
      return {
        success: true,
        data: response?.data?.['PubSub Response']?.payload?.batch,
        deviceCount: response?.data?.['PubSub Response']?.payload?.deviceCount || 0,
        devices: response?.data?.['PubSub Response']?.payload?.devices || []
      }
    } catch (error) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to rotate session batch data.', { 'x-request-id': correlationId })
      LogDebug(this?.appConfig?.meta?.name, __filename, 'Session batch rotate upstream error.', { 'x-request-id': correlationId, upstreamError: error })
      return { success: false, error: error.message }
    }
  }

  async registerSessionDevice(uuid, suid, device, correlationId) {
    try {
      const sessionReqUri = `${process.env.API_PROTO}://${process.env.API_SESSION_ADDR}:${process.env.API_SESSION_PORT}/api/v1/session/increment`
      const sessionReqHeaders = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': correlationId } }
      await axios.post(sessionReqUri, { uuid, suid, device }, sessionReqHeaders)
      return { success: true }
    } catch (error) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to register session device.', { 'x-request-id': correlationId })
      LogDebug(this?.appConfig?.meta?.name, __filename, 'Session batch device registration upstream error.', { 'x-request-id': correlationId, upstreamError: error })
      return { success: false, error: error.message }
    }
  }

  parseLoginDeviceUserAgent(userAgent) {
    const ua = String(userAgent || '')
    const browser = (() => {
      if (/Edg\//.test(ua)) return 'Edge'
      if (/FxiOS|Firefox\//.test(ua)) return 'Firefox'
      if (/CriOS|Chrome\//.test(ua)) return 'Chrome'
      if (/Version\/.*Safari\//.test(ua)) return 'Safari'
      return 'Browser'
    })()
    const os = (() => {
      if (/iPhone/.test(ua)) return 'iPhone'
      if (/iPad/.test(ua)) return 'iPad'
      if (/Android/.test(ua)) return 'Android'
      if (/Windows/.test(ua)) return 'Windows'
      if (/Mac OS X|Macintosh/.test(ua)) return 'macOS'
      if (/Linux/.test(ua)) return 'Linux'
      return 'Unknown device'
    })()
    const deviceClass = /iPad|Tablet/.test(ua) ? 'tablet' : (/Mobile|iPhone|Android/.test(ua) ? 'mobile' : 'desktop')
    return { deviceClass, deviceName: os === 'Unknown device' ? 'Unknown device' : `${browser} on ${os}` }
  }

  async cryptoArray(array, context, correlationId, path = 'encrypt') {
    const uri = `${process.env.API_PROTO}://${process.env.API_CRYPTO_ADDR}:${process.env.API_CRYPTO_PORT}/api/v1/crypto/${path}`
    const headers = { headers: { context, 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': correlationId } }
    const response = await axios.post(uri, { array }, headers)
    return response?.data?.['PubSub Response']?.payload || []
  }

  async fetchUserDeviceList(userId, { deviceCount = LOGIN_MAX_DEVICES, correlationId } = {}) {
    const queryResult = await this.querySessionBatchData(userId, correlationId)
    if (queryResult.success && Array.isArray(queryResult.devices) && queryResult.devices.length > 0) {
      return queryResult.devices
        .map(device => ({ ...device, suid: normalizeSnowflakeId(device?.suid), dateEpoch: Number(device?.connectedAt || device?.dateEpoch || device?.lastSeenAt) || 0 }))
        .filter(device => !!device.suid)
        .sort((a, b) => b.dateEpoch - a.dateEpoch)
    }

    const uri = `${process.env.API_PROTO}://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}/api/v1/mdbin/query`
    const headers = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'user', 'x-request-id': correlationId } }
    const body = { findType: 'id', queryDepth: 'secured', filterBy: { _id: userId } }
    const response = await axios.post(uri, body, headers)
    const userDoc = response?.data?.['PubSub Response']?.payload?.[0]
    const sessions = Array.isArray(userDoc?.secured?.sessions) ? userDoc.secured.sessions : []
    const limit = Math.max(LOGIN_MAX_DEVICES, Number(deviceCount) || LOGIN_MAX_DEVICES)
    const recentSessions = sessions
      .map(session => ({
        ...session,
        suid: normalizeSnowflakeId(session?.suid),
        dateEpoch: Number(normalizeSnowflakeId(session?.dateEpoch)) || 0
      }))
      .filter(session => !!session.suid)
      .sort((a, b) => b.dateEpoch - a.dateEpoch)
      .slice(0, limit)

    return Promise.all(recentSessions.map(async session => {
      const encryptedUserAgent = session?.networkInfo?.userAgent?.encrypted
      let userAgent = ''
      try {
        ;[userAgent] = encryptedUserAgent ? await this.cryptoArray([encryptedUserAgent], 'aes', correlationId, 'decrypt') : ['']
      } catch (_err) {
        userAgent = ''
      }
      const { deviceClass, deviceName } = this.parseLoginDeviceUserAgent(userAgent)
      return { suid: session.suid, deviceClass, deviceName, connectedAt: session.dateEpoch, dateEpoch: session.dateEpoch }
    }))
  }

  async markUserSessionsInactive(userId, suids, correlationId) {
    const dedupedSuids = [...new Set((suids || []).map(suid => normalizeSnowflakeId(suid)).filter(Boolean))]
    if (dedupedSuids.length === 0) return { success: true }

    const uri = `${process.env.API_PROTO}://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}/api/v1/mdbin/update-bulk`
    const headers = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': correlationId } }
    const ops = dedupedSuids.map(suid => ({
      model: 'User',
      op: 'updateOne',
      filter: { _id: userId },
      update: { $set: { 'secured.sessions.$[session].active': false } },
      options: { arrayFilters: [{ 'session.suid': suid }] }
    }))
    await axios.post(uri, { ops }, headers)
    return { success: true }
  }

  async releaseUserDevices(userId, suids, correlationId) {
    const dedupedSuids = [...new Set((suids || []).map(suid => normalizeSnowflakeId(suid)).filter(Boolean))]
    if (dedupedSuids.length === 0) return { success: false, message: 'No devices selected.' }

    const uri = `${process.env.API_PROTO}://${process.env.API_SESSION_ADDR}:${process.env.API_SESSION_PORT}/api/v1/session/disconnect-devices`
    const headers = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': correlationId } }
    await axios.post(uri, { uuid: userId, suids: dedupedSuids }, headers)
    await this.markUserSessionsInactive(userId, dedupedSuids, correlationId)
    try { this.appConfig?.childComps?.session?.client?.emit('sync#user', { _id: userId }) } catch {}
    return { success: true, suids: dedupedSuids }
  }

  async withUserLoginLock(userId, callback) {
    const normalizedUserId = normalizeSnowflakeId(userId)
    if (!normalizedUserId) return callback()

    const locks = this.appConfig.cache.UserLoginLocks || (this.appConfig.cache.UserLoginLocks = {})
    const previous = locks[normalizedUserId] || Promise.resolve()
    let releaseCurrentLock = () => {}
    const current = new Promise(resolve => { releaseCurrentLock = resolve })
    const entryPromise = previous.catch(() => {}).then(() => current)

    locks[normalizedUserId] = entryPromise
    await previous.catch(() => {})

    try {
      return await callback()
    } finally {
      releaseCurrentLock()
      if (locks[normalizedUserId] === entryPromise) {
        delete locks[normalizedUserId]
      }
    }
  }

  isDeviceLimitChallengeRequest(req, pending) {
    return (
      pending?.ipHash === sha256Hex(normalizeNetworkIp(req?.ip)) &&
      pending?.userAgentHash === sha256Hex(req?.headers?.['user-agent'])
    )
  }

  createDeviceLimitChallenge(req, res, userId) {
    const challengeId = crypto.randomBytes(18).toString('hex')
    const network = req.body.network || { ip: req?.ip, userAgent: req?.headers['user-agent'] }
    this.appConfig.cache.UserLoginPendingDeviceLimit[challengeId] = {
      challengeId,
      userId: normalizeSnowflakeId(userId),
      network,
      issuedAtEpoch: Date.now(),
      ipHash: sha256Hex(normalizeNetworkIp(req?.ip)),
      userAgentHash: sha256Hex(req?.headers?.['user-agent']),
      requiresTrustedNetworkForLogin: res.locals.requiresTrustedNetworkForLogin === true,
      protectedLoginEmail: res.locals.protectedLoginEmail,
      inProgress: false
    }
    return challengeId
  }

  async completeLoginForUser(req, res, userId, { enforceDeviceLimit = true } = {}) {
    let sessionBatchHash = null
    const queryResult = await this.querySessionBatchData(userId, res.locals.correlationId)

    if (!queryResult.success || !queryResult.data) {
      const rotateResult = await this.rotateSessionBatchData(userId, res.locals.correlationId)
      if (rotateResult.success) sessionBatchHash = rotateResult.data
    } else if (queryResult.deviceCount >= LOGIN_MAX_DEVICES && enforceDeviceLimit && process.env.API_PLAYWRIGHT_MODE !== 'true') {
      return { deviceLimitReached: true, deviceCount: queryResult.deviceCount }
    } else {
      if (queryResult.deviceCount >= LOGIN_MAX_DEVICES && process.env.API_PLAYWRIGHT_MODE === 'true') {
        LogInfo(this?.appConfig?.meta?.name, __filename, 'Playwright Mode: Bypassing device limit check.', { 'x-request-id': res.locals.correlationId })
      }
      sessionBatchHash = queryResult.data
    }

    const cryptoUri = `${process.env.API_PROTO}://${process.env.API_CRYPTO_ADDR}:${process.env.API_CRYPTO_PORT}/api/v1/crypto/generate`
    const cryptoBody = {
      ids: { uuid: userId },
      typesRequested: { sjwt: true, ajwt: true },
      ...(sessionBatchHash && { sessionBatchHash })
    }
    const cryptoHeaders = { headers: { context: 'jwts', 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': res.locals.correlationId } }
    const genTokensResults = await axios.post(cryptoUri, cryptoBody, cryptoHeaders)
    const [sjwtContents, ajwtContents] = genTokensResults?.data['PubSub Response']?.payload

    const resSuid = sjwtContents.ids.suid
    const network = { ip: req?.ip, userAgent: req?.headers['user-agent'] }
    const [ipEncrypted] = await this.cryptoArray([network?.ip], 'aes', res.locals.correlationId)
    const [userAgentEncrypted] = await this.cryptoArray([network?.userAgent], 'aes', res.locals.correlationId)
    const [ipHashed] = await this.cryptoArray([network?.ip], 'sha256', res.locals.correlationId)
    const [userAgentHashed] = await this.cryptoArray([network?.userAgent], 'sha256', res.locals.correlationId)

    const sessionObject = {
      suid: resSuid,
      active: true,
      dateEpoch: Date.now(),
      networkInfo: {
        ip: { encrypted: ipEncrypted, hashed: ipHashed },
        userAgent: { encrypted: userAgentEncrypted, hashed: userAgentHashed }
      }
    }

    const mdbinUri = `${process.env.API_PROTO}://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}/api/v1/mdbin/update`
    const mdbinBody = { filter: { _id: userId }, location: 'secured.sessions', update: sessionObject, action: '$push' }
    const mdbinHeaders = { headers: { 'ms-secure-key': process.env.API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
    await axios.post(mdbinUri, mdbinBody, mdbinHeaders)

    const { deviceClass, deviceName } = this.parseLoginDeviceUserAgent(network?.userAgent)
    const deviceRegistration = await this.registerSessionDevice(userId, resSuid, {
      suid: resSuid,
      deviceClass,
      deviceName,
      userAgent: network?.userAgent,
      connectedAt: sessionObject.dateEpoch
    }, res.locals.correlationId)
    if (!deviceRegistration.success) {
      throw new Error('Failed to register session device.')
    }

    return { success: true, payload: [sjwtContents, ajwtContents] }
  }

  sendLoginSuccess(res, payload) {
    return res.status(200).send({
      "PubSub Response": {
        header: { status: 'Success', code: 200, message: 'User logged in.', process: process.pid },
        payload
      }
    })
  }

  async handleSuccessfulLogin(req, res) {
    const { userId } = res.locals.mdbinResult

    return this.withUserLoginLock(userId, async () => {
      try {
        const loginResult = await this.completeLoginForUser(req, res, userId, { enforceDeviceLimit: true })
        if (loginResult.deviceLimitReached) {
          const deviceLimitChallengeId = this.createDeviceLimitChallenge(req, res, userId)
          const devices = await this.fetchUserDeviceList(userId, { deviceCount: loginResult.deviceCount, correlationId: res.locals.correlationId })
          return res.status(409).send({
            "PubSub Response": {
              header: {
                status: 'Error',
                code: 409,
                message: `Maximum device limit reached (${LOGIN_MAX_DEVICES}). Select devices to disconnect before logging in.`,
                process: process.pid
              },
              payload: {
                requiresDeviceDisconnect: true,
                deviceLimitChallengeId,
                maxDevices: LOGIN_MAX_DEVICES,
                deviceCount: loginResult.deviceCount,
                devices
              }
            }
          })
        }

        return this.sendLoginSuccess(res, loginResult.payload)
      } catch (error) {
        LogErr(this?.appConfig?.meta?.name, __filename, 'Login processing error.', { 'x-request-id': res.locals.correlationId })
        LogDebug(this?.appConfig?.meta?.name, __filename, 'Login processing upstream error.', { 'x-request-id': res.locals.correlationId, upstreamError: error })
        return res.status(500).send({
          "PubSub Response": {
            header: { status: 'Error', code: 500, message: 'Login processing failed.', process: process.pid },
            error: error.message
          }
        })
      }
    })
  }

  async handleReleaseLoginDevices(req, res) {
    const { deviceLimitChallengeId, suids=[] } = req.body || {}
    const challengeId = String(deviceLimitChallengeId || '').trim()
    const pending = this.appConfig.cache.UserLoginPendingDeviceLimit?.[challengeId]
    const dedupedSuids = [...new Set((Array.isArray(suids) ? suids : []).map(suid => normalizeSnowflakeId(suid)).filter(Boolean))]

    if (!pending || (Date.now() - (pending?.issuedAtEpoch || 0)) > LOGIN_DEVICE_LIMIT_TTL_MS) {
      if (challengeId) delete this.appConfig.cache.UserLoginPendingDeviceLimit[challengeId]
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Device release expired. Please login again.' } } })
    }
    if (!this.isDeviceLimitChallengeRequest(req, pending)) {
      return res.status(403).send({ 'PubSub Response': { header: { status: 'Error', code: 403, message: 'Invalid device release request. Please login again.' } } })
    }
    if (pending.inProgress) {
      return res.status(409).send({ 'PubSub Response': { header: { status: 'Error', code: 409, message: 'Device release already in progress.' } } })
    }
    if (dedupedSuids.length === 0) {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Select at least one device to disconnect.' } } })
    }
    if (pending.requiresTrustedNetworkForLogin === true && !isTrustedNetworkIp(req?.ip)) {
      return res.status(401).send({ 'PubSub Response': { header: { status: 'Error', code: 401, message: 'Not permitted from this network.' } } })
    }

    pending.inProgress = true
    const userId = normalizeSnowflakeId(pending.userId)

    return this.withUserLoginLock(userId, async () => {
      try {
        const queryResult = await this.querySessionBatchData(userId, res.locals.correlationId)
        const devices = await this.fetchUserDeviceList(userId, { deviceCount: queryResult.deviceCount || LOGIN_MAX_DEVICES, correlationId: res.locals.correlationId })
        const ownedSuids = new Set(devices.map(device => normalizeSnowflakeId(device.suid)))
        const hasInvalidSuid = dedupedSuids.some(suid => !ownedSuids.has(suid))
        if (!queryResult.success || !queryResult.data) {
          pending.inProgress = false
          return res.status(409).send({ 'PubSub Response': { header: { status: 'Error', code: 409, message: 'Device state changed. Please login again.' } } })
        }
        if (hasInvalidSuid) {
          pending.inProgress = false
          return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid device selection.' } } })
        }

        await this.releaseUserDevices(userId, dedupedSuids, res.locals.correlationId)
        const loginResult = await this.completeLoginForUser(req, res, userId, { enforceDeviceLimit: true })
        if (loginResult.deviceLimitReached) {
          pending.inProgress = false
          const updatedDevices = await this.fetchUserDeviceList(userId, { deviceCount: loginResult.deviceCount, correlationId: res.locals.correlationId })
          return res.status(409).send({
            'PubSub Response': {
              header: { status: 'Error', code: 409, message: 'Device limit still reached. Select additional devices to disconnect.', process: process.pid },
              payload: { requiresDeviceDisconnect: true, deviceLimitChallengeId: challengeId, maxDevices: LOGIN_MAX_DEVICES, deviceCount: loginResult.deviceCount, devices: updatedDevices }
            }
          })
        }

        delete this.appConfig.cache.UserLoginPendingDeviceLimit[challengeId]
        return this.sendLoginSuccess(res, loginResult.payload)
      } catch (error) {
        pending.inProgress = false
        LogErr(this?.appConfig?.meta?.name, __filename, 'Device release login processing error.', { 'x-request-id': res.locals.correlationId, error: error?.message || String(error) })
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to release selected devices.' } } })
      }
    })
  }

  /**
   * Refreshes an Access JWT (AJWT) token
   *
   * Endpoint: POST /api/v1/core/access/refresh
   *
   * Generates a new AJWT token using the UUID and SUID from the current SJWT token. Validates
   * that session batch hash exists in cache (prevents refresh with revoked sessions). Only
   * processes if context is 'refresh'; otherwise passes through to next middleware.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'refresh' for this handler)
   *
   * @param {Object} res.locals.authTokenContents - Decrypted SJWT contents (from preventInvalidAuthToken)
   * @param {string} res.locals.authTokenContents.ids.uuid - User UUID
   * @param {string} res.locals.authTokenContents.ids.suid - Session UUID
   *
   * @returns {void} Calls next() if context is not 'refresh', or sends response with new AJWT
   *
   * @throws {200} Success - Returns new AJWT token
   * @throws {426} Upgrade Required - Session batch hash not found (token upgrade required)
   * @throws {500} Internal Server Error - Failed to communicate with Crypto node
   *
   * @sideeffects
   * - Reads from: res.locals.authTokenContents, this.appConfig.cache.SessionBatchData[uuid]
   * - Makes HTTP requests to: Crypto node /api/v1/crypto/generate (context: 'jwts')
   *
   * @example
   * POST /api/v1/core/access/refresh
   * Headers: { context: 'refresh', authorization: 'Bearer <sjwt>' }
   * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, payload: <ajwt> } }
   */
  async handleAJWTRefresh(req,res,next)
  {
    const { context=undefined } = req.headers

    if (context !== 'refresh')
    { return next() }

    try {
      const { API_MS_SECURE_KEY, API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env

      const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
      const HEADERS = {
        headers: {
          context: 'jwts',
          'ms-secure-key': API_MS_SECURE_KEY
        }
      }
      const uuid = normalizeSnowflakeId(res.locals.authTokenContents.ids.uuid)
      const suid = normalizeSnowflakeId(res.locals.authTokenContents.ids.suid)
      const sbd  = this.appConfig?.cache?.SessionBatchData?.[uuid]?.hash
      if (!sbd) {
        return res.status(426).send({ 'PubSub Response': { header: { status: 'Error', code: 426, message: 'Token upgrade required.' } } })
      }

      const { deviceClass, deviceName } = this.parseLoginDeviceUserAgent(req?.headers?.['user-agent'])
      const deviceRegistration = await this.registerSessionDevice(uuid, suid, {
        suid,
        deviceClass,
        deviceName,
        userAgent: req?.headers?.['user-agent'] || '',
        connectedAt: Date.now()
      }, res.locals.correlationId)
      if (!deviceRegistration.success) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to refresh access token.' } } })
      }

      const BODY = {
        typesRequested: { ajwt: true },
        ids: {
          uuid,
          suid
        },
        ...(sbd ? { sessionBatchHash: sbd } : {})
      }

      const result = await axios.post(CRYPTO_URI, BODY, HEADERS)

      const payload = result.data["PubSub Response"].payload[0]

      if (payload)
        res.status(200).send({
          "PubSub Response": {
            header: {
              code:    200,
              status:  'Success',
              message: 'Successfully generated a new access token.',
              pid:     process.pid
            },
            payload
          }
        })

    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'Something went wrong trying to communicate to Crypto', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })

      return res.status(500).send({
        "PubSub Response": {
          header: {
            todo: "fill this out"
          }
        }
      })
    }
  }

  /**
   * Logs out a user session (client-initiated)
   *
   * Endpoint: POST /api/v1/core/access/logout
   *
   * Decrements the Session node deviceCount for this user so the "max devices" limit
   * reflects explicit logouts. Client is still responsible for clearing cookies locally.
   *
   * Requires a valid SJWT (Authorization: Bearer <sjwt>).
   */
  async handleUserLogout(req, res)
  {
    const uuid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.uuid)
    const suid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.suid)
    if (!uuid) {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid token.' } } })
    }

    const { API_MS_SECURE_KEY, API_PROTO, API_SESSION_ADDR, API_SESSION_PORT } = process.env
    const uri = `${API_PROTO}://${API_SESSION_ADDR}:${API_SESSION_PORT}/api/v1/session/decrement`
    const headers = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sessionbatch', 'x-request-id': res.locals.correlationId } }
    const body = { uuid, suid }

    try {
      await axios.post(uri, body, headers)
    } catch (err) {
      // Don't fail logout UX just because Session didn't decrement.
      LogErr(this?.appConfig?.meta?.name, __filename, 'Logout: failed to decrement device count.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
    }

    return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Logged out.' } } })
  }

  /* ===================== 2FA Helpers & Handlers ===================== */


  preventInvalid2FAActionContext(req, res, next) {
    const { context } = req.headers
    const allowed = new Set(['enroll','confirm'])
    if (!allowed.has(context)) {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid 2FA action context. Must be "enroll" or "confirm".' } } })
    }
    return next()
  }

  preventInvalid2FAMethodContext(req, res, next) {
    const { method } = req.body || {}
    const { context } = req.headers
    const allowed = new Set(['email','totp'])
    const value = method || context
    if (!allowed.has(value)) {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid 2FA method. Must be "email" or "totp".' } } })
    }
    return next()
  }

  async fetchUserDocFor2FA(req, res, next) {
    const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT } = process.env
    const uuid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.uuid)
    if (!uuid) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Missing ids.uuid' } } })
    const Q_URI  = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
    const Q_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
    const Q_BDY  = { findType: 'id', queryDepth: 'secured', filterBy: { _id: uuid } }
    try {
      const qres = await axios.post(Q_URI, Q_BDY, Q_HDRS)
      res.locals.userDocRef = qres?.data?.['PubSub Response']?.payload?.[0]
      return next()
    } catch (_err) {
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to load user.' } } })
    }
  }

  prevent2FAAlreadyEnrolled(req, res, next) {
    const { context } = req.headers
    // Only check for 'enroll' action
    if (context !== 'enroll') return next()

    const { method } = req.body || {}
    const doc = res?.locals?.userDocRef
    if (!doc) return next()
    if (method === 'email') {
      const isEnabled = !!doc?.secured?.multiFactorAuthentication?.email?.enabled
      if (isEnabled) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Email 2FA already enrolled.' } } })
      }
    }
    if (method === 'totp') {
      const isEnabled = !!doc?.secured?.multiFactorAuthentication?.timeBasedOneTimePassword?.enabled
      if (isEnabled) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Authenticator 2FA already enrolled.' } } })
      }
    }
    return next()
  }

  /**
   * Decodes a base32-encoded string to a Buffer (RFC 4648, upper-case A-Z2-7, no padding required)
   *
   * @private
   * @param {string} b32 - Base32-encoded string
   * @returns {Buffer} Decoded buffer
   */
  #base32DecodeToBuffer(b32) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    let bits = ''
    const s = String(b32 || '').replace(/=+$/,'').toUpperCase()
    for (let i = 0; i < s.length; i++) {
      const val = alphabet.indexOf(s[i])
      if (val < 0) continue
      bits += val.toString(2).padStart(5,'0')
    }
    const bytes = []
    for (let i = 0; i + 8 <= bits.length; i += 8) {
      bytes.push(parseInt(bits.slice(i, i+8), 2))
    }
    return Buffer.from(bytes)
  }

  /**
   * Verifies a TOTP code against a base32-encoded secret (SHA1, 30s window, 6 digits)
   *
   * @private
   * @param {Object} params - TOTP verification parameters
   * @param {string} params.secretB32 - Base32-encoded TOTP secret
   * @param {string} params.code - TOTP code to verify
   * @param {number} [params.window=1] - Time window tolerance (default: 1 step)
   * @param {number} [params.step=30] - Time step in seconds (default: 30)
   * @returns {Promise<boolean>} True if code is valid, false otherwise
   */
  async #totpVerify({ secretB32, code, window = 1, step = 30 }) {
    const key = this.#base32DecodeToBuffer(secretB32)
    const now = Math.floor(Date.now() / 1000)
    const counter = Math.floor(now / step)
    const genAt = (ctr) => {
      const buf = Buffer.alloc(8)
      buf.writeBigUInt64BE(BigInt(ctr))
      const hmac = crypto.createHmac('sha1', key).update(buf).digest()
      const offset = hmac[hmac.length - 1] & 0x0f
      const bin = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset+1] & 0xff) << 16) | ((hmac[offset+2] & 0xff) << 8) | (hmac[offset+3] & 0xff)
      const otp = (bin % 1_000_000).toString().padStart(6,'0')
      return otp
    }
    const provided = String(code || '').trim()
    for (let w = -window; w <= window; w++) {
      if (genAt(counter + w) === provided) return true
    }
    return false
  }

  /**
   * Encrypts an array of strings using AES via the Crypto node
   *
   * @private
   * @param {Array<string>} arr - Array of strings to encrypt
   * @returns {Promise<Array<string>>} Array of encrypted strings
   */
  async #encryptAESArray(arr, correlationId = null) {
    const { API_MS_SECURE_KEY, API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
    const uri = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
    const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes', ...(correlationId ? { 'x-request-id': correlationId } : {}) } }
    const body = { array: arr }
    const res = await axios.post(uri, body, hdr)
    return res?.data?.['PubSub Response']?.payload || []
  }

  /**
   * Hashes an array of strings using SHA-256 via the Crypto node
   *
   * @private
   * @param {Array<string>} arr - Array of strings to hash
   * @returns {Promise<Array<string>>} Array of SHA-256 hashes
   */
  async #hashSHAArray(arr) {
    const { API_MS_SECURE_KEY, API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
    const uri = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
    const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'sha256' } }
    const body = { array: arr }
    const res = await axios.post(uri, body, hdr)
    return res?.data?.['PubSub Response']?.payload || []
  }

  /**
   * Hashes an array of strings using bcrypt via the Crypto node
   *
   * @private
   * @param {Array<string>} arr - Array of strings to hash
   * @returns {Promise<Array<string>>} Array of bcrypt hashes
   */
  async #hashBcryptArray(arr, correlationId = null) {
    const { API_MS_SECURE_KEY, API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
    const uri = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/encrypt`
    const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'bcrypt', ...(correlationId ? { 'x-request-id': correlationId } : {}) } }
    const body = { array: arr }
    const res = await axios.post(uri, body, hdr)
    return res?.data?.['PubSub Response']?.payload || []
  }

  /**
   * Generates a TOTP secret (base32-encoded, 20 bytes) via the Crypto node
   *
   * @private
   * @returns {Promise<string|null>} Base32-encoded TOTP secret, or null on failure
   */
  async #generateTotpSecretViaCrypto(correlationId = null) {
    const { API_MS_SECURE_KEY, API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
    const uri = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/generate`
    const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'secret', ...(correlationId ? { 'x-request-id': correlationId } : {}) } }
    const body = { amount: 1, bytes: 20, format: 'base32' }
    const res = await axios.post(uri, body, hdr)
    const [secretB32] = res?.data?.['PubSub Response']?.payload || []
    return secretB32 || null
  }

  /**
   * Handles 2FA enrollment initiation based on method (email or TOTP)
   *
   * Endpoint: POST /api/v1/core/2fa/enroll
   *
   * Initiates the 2FA enrollment process for the authenticated user. For TOTP, generates
   * a secret and returns an otpauth URL. For email, generates an OTP and sends it via email.
   * Only processes if context is 'enroll'; otherwise passes through to next middleware.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next middleware function
   *
   * @param {string} req.headers.context - Request context (must be 'enroll' for this handler)
   * @param {string} req.body.method - 2FA method ('email' or 'totp')
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents, including `ids.uuid` and `ids.suid`
   * @param {Object} res.locals.userDocRef - Fetched user document (from `fetchUserDocFor2FA`)
   *
   * @returns {void} Calls next() if context is not 'enroll', or sends response with enrollment data
   *
   * @throws {200} Success - Returns otpauth URL (TOTP) or success message (email)
   * @throws {400} Bad Request - Invalid 2FA method
   * @throws {500} Internal Server Error - Failed to generate secret/OTP, persist data, or send email
   *
   * @sideeffects
   * - Reads from: req.headers.context, req.body.method, res.locals.authTokenContents, res.locals.userDocRef, process.env (API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT)
   * - Writes to: this.appConfig.cache.TwoFactorEmailEnrollRequests[uuid] (for email method), MDBIN node (stores TOTP secret and registration info)
   * - Makes HTTP requests to: Crypto node (generate TOTP secret, encrypt/hash data), MDBIN node (store TOTP enrollment), external email service (via `sendEnableEmail2FAEmail`)
   *
   * @example
   * // Enroll TOTP: POST /api/v1/core/2fa/enroll, Headers: { context: 'enroll' }, Body: { method: 'totp' }
   * // Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, payload: { otpauthUrl: "otpauth://totp/..." } } }
   * // Enroll Email: POST /api/v1/core/2fa/enroll, Headers: { context: 'enroll' }, Body: { method: 'email' }
   * // Response (200): { "PubSub Response": { header: { status: "Success", code: 200, message: "Email OTP sent." } } }
   */
  async handle2FAEnrollViaContext(req, res, next) {
    const { context } = req.headers
    // Only process 'enroll' action
    if (context !== 'enroll') return next()

    const { method } = req.body || {}
    const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT } = process.env
    const uuid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.uuid)
    const suid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.suid)
    const ip   = req?.ip || ''
    const ua   = req?.headers['user-agent'] || ''

    if (method === 'totp') {
      const secretB32 = await this.#generateTotpSecretViaCrypto(res.locals.correlationId).catch(() => null)
      if (!secretB32) return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to generate TOTP secret.' } } })
      const issuer = encodeURIComponent('PubSub')
      // Expose a user-friendly TOTP account label in authenticator apps as <username>:<uuid>.
      const username = String(res?.locals?.userDocRef?.identifier?.username?.at(-1)?.content || '').trim()
      const account = encodeURIComponent(username ? `${username}:${uuid}` : String(uuid))
      const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${secretB32}&issuer=${issuer}&period=30&digits=6&algorithm=SHA1`

      // encrypt secret and network for forensics
      const [secretEnc, ipEnc, uaEnc] = await this.#encryptAESArray([secretB32, ip, ua], res.locals.correlationId)
      const [ipHash, uaHash] = await this.#hashSHAArray([ip, ua], res.locals.correlationId)

      // store in MDBIN
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const REQ_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const filter  = { _id: uuid }
      const update  = {
        $set: {
          'secured.multiFactorAuthentication.timeBasedOneTimePassword.secret.encrypted': secretEnc,
          'secured.multiFactorAuthentication.timeBasedOneTimePassword.registered': {
            suid, dateEpoch: pubsubClock.getDateTimeAsEpoch(), device: { ip: { encrypted: ipEnc, hashed: ipHash }, userAgent: { encrypted: uaEnc, hashed: uaHash } }
          }
        }
      }
      const hdr = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      try { await axios.post(REQ_URI, { filter, update: [update], action: '$pipeline' }, hdr) }
      catch (_err) { return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to persist TOTP enrollment. Try again later.' } } }) }

      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'TOTP enrollment initialized.' }, payload: { otpauthUrl } } })
    }

    if (method === 'email') {
      // generate and send email OTP (6 characters: 1-9, a-z) with TTL in cache
      const code = generateBase35Code(crypto.randomBytes(4))
      const [codeHash] = await this.#hashSHAArray([code], res.locals.correlationId)
      const ttlSec = 10 * 60
      const expiresAt = Math.floor(Date.now()/1000) + ttlSec

      // store temporarily in cache (not DB)
      const cacheKey = String(uuid)
      this.appConfig.cache.TwoFactorEmailEnrollRequests[cacheKey] = { codeHashed: codeHash, expiresAt, issuedAtEpoch: Date.now() }

      // fetch user's email and send email using helper (best-effort)
      try {
        const { API_MS_SECURE_KEY, API_PROTO, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
        const emailEncrypted = res?.locals?.userDocRef?.secured?.credentials?.email?.content?.encrypted
        if (emailEncrypted) {
          const CRYPTO_URI  = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
          const CRYPTO_HDR  = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes', 'x-request-id': res.locals.correlationId } }
          const dres = await axios.post(CRYPTO_URI, { array: [ emailEncrypted ] }, CRYPTO_HDR)
          const emailPlain = dres?.data?.['PubSub Response']?.payload?.[0]
          if (emailPlain) { await sendEnableEmail2FAEmail(emailPlain, code) }
        }
      } catch {}

      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Email OTP sent.' } } })
    }

    return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid 2FA method.' } } })
  }

  /**
   * Confirms 2FA enrollment by verifying the provided code
   *
   * Endpoint: POST /api/v1/core/2fa/enroll
   *
   * Final step of 2FA enrollment. Verifies the OTP (email) or TOTP code provided by the user.
   * On successful verification, enables 2FA for the specified method in the user document
   * and emits a sync event to the Session node. Only processes if context is 'confirm'.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - Request context (must be 'confirm' for this handler)
   * @param {string} req.body.method - 2FA method ('email' or 'totp')
   * @param {string} req.body.code - OTP or TOTP code to verify
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents, including `ids.uuid` and `ids.suid`
   * @param {Object} res.locals.userDocRef - Fetched user document (from `fetchUserDocFor2FA`)
   *
   * @returns {void} Sends HTTP response indicating success or failure
   *
   * @throws {200} Success - 2FA enrollment confirmed
   * @throws {400} Bad Request - Invalid code, expired code, invalid method, or TOTP not enrolled
   * @throws {500} Internal Server Error - Failed to decrypt TOTP secret, verify code, or persist confirmation
   *
   * @sideeffects
   * - Reads from: req.headers.context, req.body, res.locals.authTokenContents, res.locals.userDocRef, this.appConfig.cache.TwoFactorEmailEnrollRequests[uuid], process.env (API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT)
   * - Writes to: MDBIN node (enables 2FA for the method), Session node (emits `sync#user` event)
   * - Deletes from: this.appConfig.cache.TwoFactorEmailEnrollRequests[uuid] (consumes enrollment OTP)
   * - Makes HTTP requests to: Crypto node (decrypt TOTP secret, verify TOTP), MDBIN node (update user document)
   *
   * @example
   * // Confirm TOTP: POST /api/v1/core/2fa/enroll, Headers: { context: 'confirm' }, Body: { method: 'totp', code: '123456' }
   * // Response (200): { "PubSub Response": { header: { status: "Success", code: 200, message: "TOTP confirmed." } } }
   * // Confirm Email: POST /api/v1/core/2fa/enroll, Headers: { context: 'confirm' }, Body: { method: 'email', code: 'abc123' }
   * // Response (200): { "PubSub Response": { header: { status: "Success", code: 200, message: "Email 2FA confirmed." } } }
   */
  async handle2FAConfirmViaContext(req, res) {
    const { context } = req.headers
    // Only process 'confirm' action
    if (context !== 'confirm') {
      // If not confirm, this shouldn't happen (enroll should have handled it)
      // But if it does, return error
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid action context.' } } })
    }

    const { code, method } = req.body || {}
    const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT } = process.env
    const uuid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.uuid)

    if (method === 'totp') {
      // fetch encrypted secret from pre-fetched doc
      const doc = res?.locals?.userDocRef
      if (!doc) return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to load user.' } } })
      const enc = doc?.secured?.multiFactorAuthentication?.timeBasedOneTimePassword?.secret?.encrypted
      if (!enc) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'TOTP not enrolled.' } } })

      // decrypt secret
      const { API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
      const D_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
      const D_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes', 'x-request-id': res.locals.correlationId } }
      let secretB32
      try {
        const dres = await axios.post(D_URI, { array: [enc] }, D_HDR)
        ;[secretB32] = dres?.data?.['PubSub Response']?.payload || []
      } catch (_err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to decrypt TOTP secret.' } } })
      }
      const ok = await this.#totpVerify({ secretB32, code })
      if (!ok) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid TOTP code.' } } })

      const U_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const filter = { _id: uuid }
      const update = [
        { $set: { 'secured.multiFactorAuthentication.timeBasedOneTimePassword.enabled': true } }
      ]
      const U_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      try {
        await axios.post(U_URI, { filter, update, action: '$pipeline' }, U_HDR)
        try { this.appConfig?.childComps?.session?.client?.emit('sync#user', { _id: uuid }) } catch {}
      } catch (_err) {
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to persist TOTP confirmation.' } } })
      }

      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'TOTP confirmed.' } } })
    }

    if (method === 'email') {
      // verify OTP from cache
      const cacheKey = String(uuid)
      const entry = this.appConfig.cache.TwoFactorEmailEnrollRequests[cacheKey]
      if (!entry) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Email OTP not found. Please request a new code.' } } })
      const now = Math.floor(Date.now()/1000)
      if (entry.expiresAt < now) {
        delete this.appConfig.cache.TwoFactorEmailEnrollRequests[cacheKey]
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Email OTP expired.' } } })
      }
      let codeHash
      try { [codeHash] = await this.#hashSHAArray([String(code||'')], res.locals.correlationId) }
      catch (_err) { return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to hash email code.' } } }) }
      if (codeHash !== entry.codeHashed) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid email OTP.' } } })

      // OTP verified - store registration info and enable 2FA (like TOTP pattern)
      const ip = req?.ip || ''
      const ua = req?.headers['user-agent'] || ''
      const [ipEnc, uaEnc] = await this.#encryptAESArray([ip, ua], res.locals.correlationId)
      const [ipHash, uaHash] = await this.#hashSHAArray([ip, ua], res.locals.correlationId)

      const U_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
      const pubsubClock = new PubSubClock_t(this.appConfig)
      const filter = { _id: uuid }
      const update = [
        {
          $set: {
            'secured.multiFactorAuthentication.email.enabled': true,
            'secured.credentials.email.verified': true,
            'secured.multiFactorAuthentication.email.registered': {
              suid: res?.locals?.authTokenContents?.ids?.suid,
              dateEpoch: pubsubClock.getDateTimeAsEpoch(),
              device: { ip: { encrypted: ipEnc, hashed: ipHash }, userAgent: { encrypted: uaEnc, hashed: uaHash } }
            }
          }
        }
      ]
      const U_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      try {
        await axios.post(U_URI, { filter, update, action: '$pipeline' }, U_HDR)
        try { this.appConfig?.childComps?.session?.client?.emit('sync#user', { _id: uuid }) } catch {}
      } catch (err) {
        const errMsg = err?.response?.data?.['PubSub Response']?.header?.message || err?.message || 'Failed to persist email confirmation.'
        LogErr(this.appConfig.meta.name, __filename, `Failed to persist email 2FA confirmation:`, { 'x-request-id': res.locals.correlationId, error: errMsg })
        return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: errMsg } } })
      }

      // clean up cache
      delete this.appConfig.cache.TwoFactorEmailEnrollRequests[cacheKey]

      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Email 2FA confirmed.' } } })
    }

    return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid 2FA method.' } } })
  }

  /**
   * Generates and sends email OTP for 2FA login verification
   *
   * Endpoint: POST /api/v1/core/2fa/login/email
   *
   * Called on-demand when a user selects email as their 2FA method during login.
   * Generates a 6-character OTP code, stores it in cache with a 5-minute TTL, and sends
   * it to the user's registered email address. The OTP is later verified by `handleUserLoginMFA`.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.body.challengeId - Pending MFA login challenge ID
   *
   * @returns {void} Sends HTTP response indicating success or failure
   *
   * @throws {200} Success - Email OTP sent (generic message, doesn't reveal if email exists)
   * @throws {400} Bad Request - No pending MFA login or email method unavailable
   * @throws {500} Internal Server Error - Failed to query user, generate OTP, or send email
   *
   * @sideeffects
   * - Reads from: req.body.challengeId, res.locals.pendingMfaLogin, process.env (API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT)
   * - Writes to: this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId] (stores OTP with 5-minute TTL)
   * - Makes HTTP requests to: MDBIN node (query user document), Crypto node (decrypt email), external email service (via `sendEnableEmail2FAEmail`)
   *
   * @example
   * POST /api/v1/core/2fa/login/email
   * Body: { challengeId: '...' }
   * Response (200): { "PubSub Response": { header: { status: "Success", code: 200, message: "Email OTP sent." } } }
   */
  async handle2FALoginEmailOTP(req, res) {
    const challengeId = String(req?.body?.challengeId || '').trim()
    const pendingState = this.appConfig.cache.UserLoginPendingMFA[challengeId]
    const uuid = normalizeSnowflakeId(pendingState?.userId)

    try {
      const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env

      // Load the user from the trusted pending-login context rather than trusting a raw client-supplied ID.
      const Q_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/query`
      const Q_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }
      const Q_BDY = { findType: 'id', queryDepth: 'secured', filterBy: { _id: uuid } }

      const response = await axios.post(Q_URI, Q_BDY, Q_HDRS)
      const userDoc = response?.data?.['PubSub Response']?.payload?.[0]

      if (!userDoc) {
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'No pending 2FA login found. Please login again.' }
          }
        })
      }

      const email2FAEnabled = !!userDoc?.secured?.multiFactorAuthentication?.email?.enabled
      if (!email2FAEnabled) {
        return res.status(400).send({
          'PubSub Response': {
            header: { status: 'Error', code: 400, message: 'Email 2FA is not enabled for this account.' }
          }
        })
      }

      // Generate 6-character OTP code (1-9, a-z)
      const code = generateBase35Code(crypto.randomBytes(4))
      const [codeHash] = await this.#hashSHAArray([code], res.locals.correlationId)
      const ttlSec = 5 * 60 // 5 minutes TTL
      const expiresAt = Math.floor(Date.now() / 1000) + ttlSec

      // Store in cache for verification
      this.appConfig.cache.TwoFactorEmailVerifyRequests[challengeId] = {
        codeHashed: codeHash,
        expiresAt,
        issuedAtEpoch: Date.now(),
        challengeId,
        userId: uuid
      }

      // Fetch and decrypt user's email
      const emailEncrypted = userDoc?.secured?.credentials?.email?.content?.encrypted
      if (emailEncrypted) {
        const CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
        const CRYPTO_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'aes', 'x-request-id': res.locals.correlationId } }
        try {
          const dres = await axios.post(CRYPTO_URI, { array: [emailEncrypted] }, CRYPTO_HDR)
          const emailPlain = dres?.data?.['PubSub Response']?.payload?.[0]
          if (emailPlain) {
            await sendLoginAttemptEmail(emailPlain, code)
            LogInfo(this?.appConfig?.meta?.name, __filename, 'Email OTP sent for 2FA login.', { 'x-request-id': res.locals.correlationId, uuid })
          }
        } catch (err) {
          LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to decrypt email or send OTP for 2FA login.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
          // Continue even if email send fails - don't expose this to user
        }
      }

      return res.status(200).send({
        'PubSub Response': {
          header: { status: 'Success', code: 200, message: 'Email OTP sent.' }
        }
      })
    } catch (err) {
      LogErr(this?.appConfig?.meta?.name, __filename, 'Failed to generate email OTP for 2FA login.', { 'x-request-id': res.locals.correlationId, error: err?.message || String(err) })
      return res.status(500).send({
        'PubSub Response': {
          header: { status: 'Error', code: 500, message: 'Failed to send email OTP.' }
        }
      })
    }
  }

  /**
   * Removes a 2FA method from a user's account
   *
   * Endpoint: POST /api/v1/core/2fa/remove
   *
   * Disables and removes the specified 2FA method (email or TOTP) from the user's account.
   * Requires password verification for security. After removal, emits a sync event to the
   * Session node to invalidate any active sessions that may have relied on the removed 2FA.
   *
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   *
   * @param {string} req.headers.context - 2FA method to remove ('email' or 'totp')
   * @param {string} req.body.password - User's current password (required for verification)
   *
   * @param {Object} res.locals.authTokenContents - Decrypted JWT contents, including `ids.uuid`
   * @param {Object} res.locals.userDocRef - Fetched user document (from `fetchUserDocFor2FA`)
   *
   * @returns {void} Sends HTTP response indicating success or failure
   *
   * @throws {200} Success - 2FA method removed
   * @throws {400} Bad Request - Missing password, password not set, or invalid 2FA method context
   * @throws {401} Unauthorized - Invalid password
   * @throws {500} Internal Server Error - Failed to verify password, load user credentials, or remove 2FA
   *
   * @sideeffects
   * - Reads from: req.headers.context, req.body.password, res.locals.authTokenContents, res.locals.userDocRef, process.env (API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT)
   * - Writes to: MDBIN node (disables 2FA and removes related fields), Session node (emits `sync#user` event)
   * - Makes HTTP requests to: Crypto node (verify password via bcrypt), MDBIN node (update user document)
   *
   * @example
   * // Remove email 2FA: POST /api/v1/core/2fa/remove, Headers: { context: 'email' }, Body: { password: '...' }
   * // Response (200): { "PubSub Response": { header: { status: "Success", code: 200, message: "2FA removed." } } }
   * // Remove TOTP 2FA: POST /api/v1/core/2fa/remove, Headers: { context: 'totp' }, Body: { password: '...' }
   * // Response (200): { "PubSub Response": { header: { status: "Success", code: 200, message: "2FA removed." } } }
   */
  async handle2FARemoval(req, res) {
    const { context } = req.headers
    const { password } = req.body || {}
    const { API_MS_SECURE_KEY, API_PROTO, API_MDBIN_ADDR, API_MDBIN_PORT, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env
    const uuid = normalizeSnowflakeId(res?.locals?.authTokenContents?.ids?.uuid)
    if (!password) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Missing password.' } } })

    // fetch latest password hash from pre-fetched doc
    const doc = res?.locals?.userDocRef
    if (!doc) return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to load user credentials.' } } })
    const lastPass = doc?.secured?.credentials?.password?.at(-1)?.content?.hashed
    if (!lastPass) return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Password not set.' } } })

    const D_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
    const D_HDR = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'bcrypt', 'x-request-id': res.locals.correlationId } }
    let ok
    try {
      const dres = await axios.post(D_URI, { array: [String(password), lastPass] }, D_HDR)
      ok = dres?.data?.['PubSub Response']?.payload?.[0] === true
    } catch (_err) {
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to verify password.' } } })
    }
    if (!ok) return res.status(401).send({ 'PubSub Response': { header: { status: 'Error', code: 401, message: 'Invalid password.' } } })

    // clear MFA fields based on context
    const MDBIN_URI = `${API_PROTO}://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/v1/mdbin/update`
    const filter = { _id: uuid }
    const MDBIN_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, context: 'user', 'x-request-id': res.locals.correlationId } }

    // Build explicit updates by context - set enabled to false, unset other fields
    let update
    if (context === 'email') {
      update = [
        { $set: { 'secured.multiFactorAuthentication.email.enabled': false } },
        { $unset: ['secured.multiFactorAuthentication.email.registered'] }
      ]
    } else if (context === 'totp') {
      update = [
        { $set: { 'secured.multiFactorAuthentication.timeBasedOneTimePassword.enabled': false } },
        {
          $unset: [
            'secured.multiFactorAuthentication.timeBasedOneTimePassword.secret',
            'secured.multiFactorAuthentication.timeBasedOneTimePassword.registered',
            'secured.multiFactorAuthentication.timeBasedOneTimePassword.lastCounter'
          ]
        }
      ]
    } else {
      return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Invalid 2FA method context.' } } })
    }

    const MDBIN_BODY = { filter, update, action: '$pipeline' }

    try {
      await axios.post(MDBIN_URI, MDBIN_BODY, MDBIN_HDRS)
      try { this.appConfig?.childComps?.session?.client?.emit('sync#user', { _id: uuid }) } catch {}
    } catch (err) {
      const errMsg = err?.response?.data?.['PubSub Response']?.header?.message || err?.message || 'Failed to remove 2FA.'
      LogErr(this.appConfig.meta.name, __filename, `Failed to remove 2FA for ${context}:`, { 'x-request-id': res.locals.correlationId, error: errMsg })
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: errMsg } } })
    }

    return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: '2FA removed.' } } })
  }
}
