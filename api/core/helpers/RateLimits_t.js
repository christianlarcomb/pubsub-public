// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogWarn } from '../ps_modules/LogMessage_t.js'

export function createCoreRateLimits(appConfig, rateLimit, normalizeSnowflakeId)
{
  // (deprecated) legacy content creation limiter was replaced by outcome-aware cooldown

  // Disable rate limiting in Playwright mode for E2E testing
  // Check at runtime to ensure env var is available
  // skip function signature: (request, response) => boolean
  const skipIfPlaywrightMode = () => {
    const isPlaywright = process.env.API_PLAYWRIGHT_MODE === 'true'
    return isPlaywright
  }

  // Rate limit violation logging helper
  const logRateLimitViolation = (req, res, limitType, key) => {
    LogWarn('Core', 'RateLimits_t.js', `Rate limit exceeded: ${limitType}`, {
      'x-request-id': res?.locals?.correlationId || 'NO_CORRELATION_ID',
      endpoint: req.path || req.url,
      ip: req.ip || req.connection?.remoteAddress,
      limitType,
      key
    })
  }

  // Recovery key generator (by email or IP)
  const recoveryKeyGen = (req) => {
    const email = (req?.body?.data?.email || req?.body?.email || '').toString().trim().toLowerCase()
    return email?.length > 0 ? `email:${email}` : `ip:${req?.ip}`
  }

  // Login key generator (by email or IP). MFA follow-up submits are not password attempts.
  const loginKeyGen = (req) => {
    const email = (req?.body?.data?.email || '').toString().trim().toLowerCase()
    return email?.length > 0 ? `email:${email}` : `ip:${req?.ip}`
  }

  const LoginStartRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 10,
    skip: (req) => skipIfPlaywrightMode() || !!req?.body?.mfaAuth?.challengeId,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'login-start', loginKeyGen(req))
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many login attempts. Try again later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: loginKeyGen
  })
  const LoginStartGlobalIpRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 20,
    skip: (req) => skipIfPlaywrightMode() || !!req?.body?.mfaAuth?.challengeId,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'login-start-global-ip', `ip:${req?.ip}`)
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many login attempts from this IP. Try later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `ip:${req?.ip}`
  })

  const RecoveryStartRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 3,
    skip: skipIfPlaywrightMode,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'recovery-start', recoveryKeyGen(req))
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many recovery requests. Try again later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: recoveryKeyGen
  })
  const RecoveryStartGlobalIpRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 10,
    skip: skipIfPlaywrightMode,
    message: { 'PubSub Response': { header: { message: 'Too many recovery requests from this IP. Try later.' } } },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `ip:${req?.ip}`
  })
  const RecoveryVerifyRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 5,
    skip: skipIfPlaywrightMode,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'recovery-verify', recoveryKeyGen(req))
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many code attempts. Try again later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: recoveryKeyGen
  })
  const RecoveryResetRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 3,
    skip: skipIfPlaywrightMode,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'recovery-reset', recoveryKeyGen(req))
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many reset attempts. Try again later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: recoveryKeyGen
  })

  // Verification key generator (by uuid or IP)
  const verificationKeyGen = (req, res) => {
    const uuid = res?.locals?.ajwtObj?.ids?.uuid || res?.locals?.authTokenContents?.ids?.uuid
    return uuid ? `uuid:${normalizeSnowflakeId(uuid)}` : `ip:${req?.ip}`
  }
  const VerificationStartRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 3,
    skip: skipIfPlaywrightMode,
    message: { 'PubSub Response': { header: { message: 'Too many verification requests. Try again later.' } } },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: verificationKeyGen
  })
  const VerificationStartGlobalIpRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 10,
    skip: skipIfPlaywrightMode,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'verification-start-global-ip', `ip:${req?.ip}`)
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many verification requests from this IP. Try later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `ip:${req?.ip}`
  })
  const VerificationVerifyRateLimit = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 5,
    skip: skipIfPlaywrightMode,
    handler: (req, res, next, options) => {
      logRateLimitViolation(req, res, 'verification-verify', verificationKeyGen(req, res))
      res.status(options.statusCode).send({ 'PubSub Response': { header: { message: 'Too many code attempts. Try again later.' } } })
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: verificationKeyGen
  })

  // Apply middlewares (wrap to preserve original behavior)
  const applyRecoveryRateLimit = (req,res,next) => {
    console.log(`[RateLimit] applyRecoveryRateLimit called - path=${req?.path || req?.url}, context=${req?.headers?.context}`)
    const { context } = req.headers
    let limiter
    if (context === 'start') {
      limiter = RecoveryStartRateLimit
    } else if (context === 'verify') {
      limiter = RecoveryVerifyRateLimit
    } else {
      limiter = RecoveryResetRateLimit
    }
    if (context === 'start') {
      return RecoveryStartGlobalIpRateLimit(req, res, () => limiter(req, res, next))
    }
    return limiter(req,res,next)
  }

  const applyVerificationRateLimit = (req,res,next) => {
    const { context } = req.headers
    const limiter = context === 'start' ? VerificationStartRateLimit : VerificationVerifyRateLimit
    if (context === 'start') {
      return VerificationStartGlobalIpRateLimit(req, res, () => limiter(req, res, next))
    }
    return limiter(req,res,next)
  }

  const applyLoginRateLimit = (req,res,next) => {
    if (req?.body?.mfaAuth?.challengeId) {
      return next()
    }
    return LoginStartGlobalIpRateLimit(req, res, () => LoginStartRateLimit(req, res, next))
  }

  // Outcome-aware create limiter (success: 30m, failure: 2m)
  const applyCreateOutcomeRateLimit = (req, res, next) => {
    // Bypass rate limiting in Playwright mode for E2E testing (check at runtime)
    if (process.env.API_PLAYWRIGHT_MODE === 'true') {
      return next()
    }
    
    try {
      const now = Date.now()
      const cache = appConfig.cache || (appConfig.cache = {})
      const store = cache.CreateRequestCooldowns || (cache.CreateRequestCooldowns = {})

      // Prefer authenticated uuid, fallback to IP
      const rawUuid = res?.locals?.ajwtObj?.ids?.uuid || res?.locals?.authTokenContents?.ids?.uuid
      const key = rawUuid ? `uuid:${normalizeSnowflakeId(rawUuid)}` : `ip:${req?.ip}`
      const entry = store[key] || {}

      const successUntil = parseInt(entry.successUntil || 0, 10)
      const failureUntil = parseInt(entry.failureUntil || 0, 10)

      if (successUntil && now < successUntil) {
        const msLeft = successUntil - now
        const minutesLeft = Math.max(1, Math.ceil(msLeft / (60 * 1000)))
        LogWarn('Core', 'RateLimits_t.js', 'Content creation rate limit: success cooldown active', {
          'x-request-id': res.locals?.correlationId || 'NO_CORRELATION_ID',
          endpoint: req.path || req.url,
          ip: req.ip || req.connection?.remoteAddress,
          limitType: 'create-success-cooldown',
          minutesLeft,
          key
        })
        return res.status(429).send({
          'PubSub Response': { header: { status: 'Error', code: 429, message: `You recently created content. Try again in ~${minutesLeft} minute(s).` } }
        })
      }
      if (failureUntil && now < failureUntil) {
        const msLeft = failureUntil - now
        const minutesLeft = Math.max(1, Math.ceil(msLeft / (60 * 1000)))
        LogWarn('Core', 'RateLimits_t.js', 'Content creation rate limit: failure cooldown active', {
          'x-request-id': res.locals?.correlationId || 'NO_CORRELATION_ID',
          endpoint: req.path || req.url,
          ip: req.ip || req.connection?.remoteAddress,
          limitType: 'create-failure-cooldown',
          minutesLeft,
          key
        })
        return res.status(429).send({
          'PubSub Response': { header: { status: 'Error', code: 429, message: `Please wait ~${minutesLeft} minute(s) before retrying.` } }
        })
      }

      // After response finishes, set cooldown based on outcome
      res.once('finish', () => {
        try {
          const status = res.statusCode || 0
          const nowInner = Date.now()
          const existing = store[key] || {}
          if (status >= 200 && status < 300) {
            // Success: block for 30 minutes
            existing.successUntil = nowInner + (30 * 60 * 1000)
            // Clear any prior failure cooldown
            delete existing.failureUntil
          } else {
            // Failure: brief backoff (2 minutes)
            // Only set if not already under a longer success cooldown
            if (!existing.successUntil || nowInner >= existing.successUntil) {
              existing.failureUntil = nowInner + (2 * 60 * 1000)
            }
          }
          store[key] = existing
        } catch {}
      })

      return next()
    } catch {
      return next()
    }
  }

  return {
    applyCreateOutcomeRateLimit,
    // login
    LoginStartRateLimit,
    LoginStartGlobalIpRateLimit,
    applyLoginRateLimit,
    // recovery
    RecoveryStartRateLimit,
    RecoveryStartGlobalIpRateLimit,
    RecoveryVerifyRateLimit,
    RecoveryResetRateLimit,
    applyRecoveryRateLimit,
    // verification
    VerificationStartRateLimit,
    VerificationStartGlobalIpRateLimit,
    VerificationVerifyRateLimit,
    applyVerificationRateLimit,
  }
}


