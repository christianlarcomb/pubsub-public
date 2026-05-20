// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* EXPRESS DEP */
import express from 'express'
import cors    from 'cors'

/* MIDDLE-WARE DEP */
import {
  preventMissingFields,
  preventInvalidReqDirectory,
  preventInvalidReqFilename,
  preventInvalidBuffer,
  imageBufferUint8Conversion,
  writeToFileSystem,
  deleteFromFilesystem,
  chmodFileOnSystem,
  performSymbolicLink,
  ensureDirectoryExists,
  sequesterImagesOnFilesystem,
  pushMetaDataToLogFile,
  preventInvalidPermissionToView
} from './middleware.js'

import {
  isTrustedSource,
  handleHealthCheck,
  handleAppListen
} from './global.middleware.js'

/* UTILITY FUNC */
import { startArchiveJanitor } from './sequestered-archive-janitor.js'

/* ENV & JSON CONFIG */
import dotenv from 'dotenv/config' // eslint-disable-line no-unused-vars

/* FILESYSTEM ROOTS */
const UGC_ROOT      = '/pubsub-ugc'
const DEFAULTS_ROOT = '/usr/src/app/default_assets'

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

/* APP BEHAVIOR CONFIGURATION */
const app = express()
// Trust the reverse proxy only; it forwards a canonical client IP (see proxy/nginx.conf.template.hybrid.strict and proxy/nginx.conf.template.hybrid.relaxed)
app.set('trust proxy', 1)
app.use(express.json({limit: '50mb'}))
// Parse correlation ID from incoming requests (internal node)
app.use((req, res, next) => {
  const correlationId = req.headers['x-request-id'] || null
  res.locals.correlationId = correlationId
  next()
})

// Make sure all requests to '/api/v1/cdn' are from trusted sources
app.use('/api/v1/cdn', isTrustedSource)

// ENDPOINTS

app.get('/api/v1/cdn/healthcheck',
  /* Processing */
  handleHealthCheck)

app.post('/api/v1/cdn/create/link',
  /* Prevention */
  preventMissingFields,
  /* Process */
  ensureDirectoryExists,
  performSymbolicLink
)

app.post('/api/v1/cdn/upload/image',
  /* Prevention */
  preventInvalidReqDirectory,
  preventInvalidReqFilename,
  preventInvalidBuffer,
  /* Process */
  imageBufferUint8Conversion,
  writeToFileSystem)

app.post('/api/v1/cdn/chmod/image',
  /* Prevention */
  preventInvalidReqDirectory,
  preventInvalidReqFilename,
  /* Process */
  chmodFileOnSystem)

app.post('/api/v1/cdn/delete/image',
  /* Prevention */
  preventInvalidReqDirectory,
  preventInvalidReqFilename,
  /* Process */
  deleteFromFilesystem)

app.post('/api/v1/cdn/sequester/image',
  /* Process */
  sequesterImagesOnFilesystem)

// Static file serving - must be AFTER API routes to avoid intercepting them
app.use(
  '/',                            // scope middleware to static serving
  cors(),                         // adding cors policies
  preventInvalidPermissionToView, // view-permission handling
  pushMetaDataToLogFile,          // access logging (analytics/audit)
  // Serve UGC first; if not found, fall back to default assets.
  express.static(UGC_ROOT,      { maxAge: '1h', etag: true, immutable: false }),
  express.static(DEFAULTS_ROOT, { maxAge: '1h', etag: true, immutable: false })
)

// Start the express node
app.listen(process.env.API_CDN_PORT, handleAppListen)

// compliance janitor – 18 U.S.C. §2258A(h)(1) (REPORT Act, 2024) – purge archives ≥1 year old
startArchiveJanitor()
