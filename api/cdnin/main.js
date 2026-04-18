// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import express    from 'express'
import fileUpload from 'express-fileupload'
import cors       from 'cors'
import http       from 'http'
/* eslint-disable-next-line no-unused-vars */
import dotenv     from 'dotenv/config'

/* Middleware */
import {
  handleCDNFileUpload,
  prepDirectoryString,
  preventInvalidContentType,
  preventInvalidFileExtension,
  preventInvalidXuid,
  processImageAssets,
  preventInvalidBuffer,
  preventInvalidFileSignature,
  preventInvalidContext,
  preventInvalidAbsolutePath,
  preventInvalidAbsolutePathSet,
  handleCDNFileDelete,
  relaySymbolicLinkRequest,
  preventMissingFields,
  // debug functions
  debug_ImageToBuffer,
  debug_ImageClassificationAndScoring,
  handleCDNSequester
} from './middleware.js'
import {
  handleAppListen,
  isTrustedSource,
  handleHealthCheck
} from './global.middleware.js'

/* Preflight Checks */
function preflightChecks() {
  const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
  if (!isProd) {
    return // Skip checks in development
  }

  // Environment variables to check
  const envVars = [
    'API_MS_SECURE_KEY'
  ]

  for (const envVar of envVars) {
    const value = process.env[envVar]
    const trimmedValue = value?.trim() || ''
    
    // Check if value is empty (blocker for both release and release-candidate)
    if (!value || trimmedValue === '') {
      console.error(`CRITICAL: ${envVar} is not set. Application cannot start.`)
      process.exit(1)
    }

    // Check if value includes 'REPLACE' (blocker for both release and release-candidate)
    if (value.includes('REPLACE')) {
      console.error(`CRITICAL: ${envVar} contains prohibited value. Application cannot start.`)
      process.exit(1)
    }
  }
}

// Perform preflight checks before starting
preflightChecks()

/* Express App Configuration */
const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
const allowedAddresses = (process.env.CORS_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean) // e.g. "https://pubsubapp.com" (release) or "https://rc.pubsubapp.com" (release-candidate)

const app = express()
app.use(fileUpload({ limits: {fileSize: 50 * 1024 * 1024} }))
// Trust the reverse proxy only; it forwards a canonical client IP (see proxy/nginx.conf.template.hybrid.strict and proxy/nginx.conf.template.hybrid.relaxed)
app.set('trust proxy', 1)
app.use(express.json({ limit: '50mb' }))
// Parse correlation ID from incoming requests (internal node)
app.use((req, res, next) => {
  const correlationId = req.headers['x-request-id'] || null
  res.locals.correlationId = correlationId
  next()
})
const corsMw = cors({
  origin (origin, cb) {
    if (!origin) return cb(null, true)                                      // curl/postman
    if (!isProd) return cb(null, true)                                      // dev/non-release: allow all
    if (allowedAddresses.length === 0) return cb(null, false)               // release-like: fail closed on empty allowlist
    return cb(null, allowedAddresses.includes(origin))                      // release-like: only allow explicit origins
  },
  methods: ['GET','POST'],
  credentials: true, // send/accept cookies
  maxAge: 600
})
app.use(corsMw)
app.options('*', corsMw)

// ---

app.get('/api/v1/cdnin/healthcheck',
  /* Security */
  isTrustedSource,
  /* Processing */
  handleHealthCheck)

app.post('/api/v1/cdnin/create/link',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventMissingFields,
  /* Process */
  relaySymbolicLinkRequest)

app.post('/api/v1/cdnin/create',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventInvalidBuffer,
  preventInvalidFileSignature,
  preventInvalidContext,
  preventInvalidFileExtension,
  preventInvalidXuid,
  preventInvalidContentType,
  /* Parsing */
  prepDirectoryString,
  /* Processing */
  processImageAssets,
  /* Uploading */
  handleCDNFileUpload)

app.post('/api/v1/cdnin/sequester',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventInvalidAbsolutePathSet,
  /* Processing */
  handleCDNSequester)

app.post('/api/v1/cdnin/delete',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventInvalidAbsolutePath,
  /* Processing */
  handleCDNFileDelete)

/* ~~~ */

// ### USED FOR DEVELOPMENT PURPOSES - DISABLED FOR PRODUCTION ###
if (process.env.NODE_ENV === 'development')
{
  // IMAGE PARSE TESTING
  app.post('/api/vX/cdnin/debug/imageToBuffer',
    debug_ImageToBuffer)
  // AI IMAGE SCORING TESTING
  app.post('/api/vX/cdnin/debug/imageClassificationAndScoring',
    debug_ImageClassificationAndScoring)
}

/* ~~~ */

// Start the app
// Attempting to bind to all interfaces for localhost usage
// IP: '0.0.0.0'   if accessible to Local Area Network (LAN)
// IP: '127.0.0.1' if accessible to Local Device Only (LDO)
// NOTE: With LDO, application in DEBUG is only accessible on-device.
//       With LDO, application in Docker is accessible via BOTH LAN/LTD.
//       This allows for easy referencing in postman.
const server = http.createServer(app)
server.listen(process.env.API_CDNIN_PORT, process.env.API_CDNIN_ADDR, handleAppListen)
