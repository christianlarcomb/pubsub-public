// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import http                         from 'http'
import express                      from 'express'
import cors                         from 'cors'
import CommonAPIMiddleware_t        from './CommonAPIMiddleware_t.js'
import { LogInfo, LogErr, LogWarn } from './LogMessage_t.js'

const __filename = 'APIware_t.js'

/**
 * Base class for all APIware implementations
 * 
 * APIware_t provides the foundation for HTTP/HTTPS API nodes in the PubSub system.
 * It sets up Express.js, HTTP/HTTPS servers, CORS, JSON parsing, and a default
 * healthcheck endpoint. Subclasses should override `initialize()`, `register_Endpoints()`,
 * and optionally `register_Middleware()` to add custom functionality.
 * 
 * @class APIware_t
 */
export default
class APIware_t {
  /**
   * Creates a new APIware_t instance
   * 
   * Initializes Express.js application, HTTP/HTTPS server, and common middleware.
   * If Express or server instances are not provided in appConfig.drivers, they
   * will be created automatically.
   * 
   * @param {Object} appConfig - Application configuration object
   * @param {Object} appConfig.drivers - Driver instances
   * @param {Object} [appConfig.drivers.express] - Existing Express instance (created if undefined)
   * @param {Object} [appConfig.drivers.server] - Existing HTTP server (created if undefined)
   * @param {Object} appConfig.configs.server - Server configuration
   * 
   * @sideeffects
   * - Writes to: appConfig.drivers.express (creates Express instance if undefined)
   * - Writes to: appConfig.drivers.server (creates HTTP server if undefined)
   */
  constructor(appConfig)
  {
    this.appConfig = appConfig

    this.middleware = new CommonAPIMiddleware_t(appConfig)

    // Define express if not defined
    if (appConfig.drivers.express === undefined)
    { appConfig.drivers.express = express() }

    // Define http server if not defined
    if (appConfig.drivers.server === undefined)
    {
      appConfig.drivers.server = http.createServer(appConfig.drivers.express)
    }

    // Assigning references to configuration
    this.express = appConfig.drivers.express
    this.server  = appConfig.drivers.server
  }

  /**
   * Preflight checks for environment variables
   * 
   * Validates that critical environment variables are not set to development defaults
   * in production environments. This method should be overridden by subclasses to
   * check node-specific environment variables.
   * 
   * @abstract
   * @returns {void}
   * 
   * @throws {Error} If critical environment variables are set to development defaults in production
   * 
   * @sideeffects
   * - Reads from: process.env.NODE_ENV, process.env.API_MS_SECURE_KEY
   * - May exit process if validation fails in release or release-candidate
   */
  preflightChecks()
  {
    const isRelease = process.env.NODE_ENV === 'release'
    const isReleaseCandidate = process.env.NODE_ENV === 'release-candidate'
    if (!isRelease && !isReleaseCandidate) {
      return // Skip checks in development
    }

    // Check ms-secure-key is not a placeholder
    const msSecureKey = process.env.API_MS_SECURE_KEY
    if (!msSecureKey || msSecureKey === 'REPLACE' || msSecureKey.trim().length === 0) {
      const message = 'CRITICAL: API_MS_SECURE_KEY is not set or is a placeholder value.'
      if (isRelease) {
        LogErr(this.appConfig?.meta?.name || 'APIware', __filename, `${message} Application cannot start in release.`)
        process.exit(1)
      } else {
        LogWarn(this.appConfig?.meta?.name || 'APIware', __filename, `${message} Application will start in release-candidate but should be fixed before release.`)
      }
    }
  }

  /**
   * Initializes the APIware instance
   * 
   * Registers middleware and endpoints. This method should be overridden by
   * subclasses to add custom initialization logic, but should call
   * `super.initialize()` or manually call `register_Middleware()` and
   * `register_Endpoints()`.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls register_Middleware() and register_Endpoints()
   */
  initialize()
  {
    this.register_Middleware()
    this.register_Endpoints()
  }

  /**
   * Registers HTTP endpoints
   * 
   * Registers a default healthcheck endpoint at `/api/v1/{nodeName}/healthcheck`.
   * This method should be overridden by subclasses to register custom endpoints,
   * but should call `super.register_Endpoints()` to preserve the healthcheck endpoint.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers GET endpoint: /api/v1/{nodeName}/healthcheck
   * - Uses middleware: isTrustedSource, handleHealthCheck
   */
  register_Endpoints()
  {
    const appName = this.appConfig?.meta?.name?.toLowerCase()
    const HEALTH_CHECK_ENDPOINT = `/api/v1/${appName}/healthcheck`
    LogInfo(this.appConfig.meta.name, __filename, `Healthcheck endpoint: ${HEALTH_CHECK_ENDPOINT}`)
    this.express.get(HEALTH_CHECK_ENDPOINT,
      /* Security */
      this.middleware.isTrustedSource.bind(this),
      /* Processing */
      this.middleware.handleHealthCheck.bind(this))
  }

  /**
   * Registers Express middleware
   * 
   * Registers common middleware for all API nodes:
   * - Trust proxy settings (for production)
   * - JSON body parsing (50MB limit)
   * - CORS (configurable via CORS_ORIGINS environment variable)
   * 
   * This method can be overridden by subclasses to add custom middleware,
   * but should call `super.register_Middleware()` to preserve common functionality.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: process.env.NODE_ENV (release or release-candidate), process.env.CORS_ORIGINS
   * - Registers Express middleware: trust proxy, JSON parsing, CORS
   */
  register_Middleware ()
  {
    const app = this.express
    const isReleaseLike = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
    const allowedAddresses = (process.env.CORS_ORIGINS || '')
      .split(',').map(s=>s.trim()).filter(Boolean) // e.g. "https://pubsubapp.com" (release)

    // Trust the reverse proxy only; it forwards a canonical client IP (see proxy/nginx.conf.template.hybrid.strict and proxy/nginx.conf.template.hybrid.relaxed)
    app.set('trust proxy', 1)
    app.use(express.json({ limit: '50mb' }))

    const corsMw = cors({
      origin (origin, cb) {
        if (!origin) return cb(null, true)                                      // curl/postman
        if (!isReleaseLike) return cb(null, true)                               // dev/non-release: allow all
        if (allowedAddresses.length === 0) return cb(null, false)               // release-like: fail closed on empty allowlist
        return cb(null, allowedAddresses.includes(origin))                      // release-like: only allow explicit origins
      },
      methods: ['GET','POST'],
      credentials: true, // send/accept cookies
      maxAge: 600
    })
    app.use(corsMw)
    app.options('*', corsMw) // handle preflights
  }

  /**
   * Starts the HTTP/HTTPS server
   * 
   * Binds the server to the IP and port specified in appConfig.meta.
   * Logs success or error messages. The server will listen on:
   * - IP: appConfig.meta.ip (typically '0.0.0.0' for LAN or '127.0.0.1' for localhost)
   * - Port: appConfig.meta.port
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.meta.ip, this.appConfig.meta.port
   * - Starts HTTP/HTTPS server listening on specified IP and port
   * - Logs success or error messages
   */
  listen()
  {
    // Attempting to bind to all interfaces for localhost usage
    // IP: '0.0.0.0'   if accessible to Local Area Network (LAN)
    // IP: '127.0.0.1' if accessible to Local Device Only (LDO)
    // NOTE: With LDO, application in DEBUG is only accessible on-device.
    //       With LDO, application in Docker is accessible via BOTH LAN/LTD.
    //       This allows for easy referencing in postman.
    // const IP_TYPE = isLAN ? '0.0.0.0' : '127.0.0.1'
    this.server.listen(this.appConfig.meta.port, this.appConfig.meta.ip, err => {
      if (err)
      {
        LogErr(this.appConfig.meta.name, __filename, `Error starting the ${this?.appConfig?.meta?.name} node.`)
        console.log(err)
      } else {
        LogInfo(this.appConfig.meta.name, __filename, `${this?.appConfig?.meta?.name} node is live! Started on port: ${this?.appConfig?.meta?.port}`)
      }
    })
  }
}