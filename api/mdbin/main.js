// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* EXPRESS IMPORTS */
import express   from 'express'
import cors      from 'cors'
import http     from 'http'
import { LogInfo, LogErr } from './ps_modules/LogMessage_t.js'
import ChargebackQueue from './models/chargeback-queue.model.js'
import PendingTransaction from './models/pending-transaction.model.js'
import MdbIn_Periodics_t from './MdbIn_Periodics_t.js'
import MessagePersistenceWorker_t from './MessagePersistenceWorker_t.js'

/* MIDDLE-WARE IMPORTS */
import {
  preventInvalidCredentials,
  determineSchema,
  formatUserData,
  formatContentData,
  formatReportData,
  formatSuggestionData,
  preventInvalidFindType,
  preventInvalidQueryDepth,
  preventMalformedContentData,
  preventMalformedQueryConfig,
  preventMalformedReportData,
  preventMalformedUserData,
  preventMalformedSuggestionData,
  preventMalformedAppInviteCodeSetData,
  formatAppInviteCodeSetData,
  retrieveFromMongoDB,
  preventMalformedUpdateConfig,
  handleUpdateDocument,
  handleUpdateBulk,
  preventInvalidAccessType,
  preventInvalidRecoveryType,
  uploadSchemas,
  preventInvalidContextType,
  preventDuplicateCredentials,
  handleDBConnectionSuccess,
  handleDBConnectionFail,
  preventSurpassingApplicationLimit,
  preventInvalidLoginForm,
  handleConfirmCredentialsViaMdbIn,
  handleMdbInHealthCheck,
  handleEnqueueMessageEvent,
  handleRecoverMessageState
} from './middleware.js'

/* Global Functions */
import {
  isTrustedSource
} from './global.middleware.js'

/* ENV & JSON CONFIG */
/* eslint-disable-next-line no-unused-vars */
import dotenv from 'dotenv/config'

/* Preflight Checks */
function preflightChecks() {
  const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
  if (!isProd) {
    return // Skip checks in development
  }

  // Environment variables to check
  const envVars = [
    'API_MS_SECURE_KEY',
    'API_DATA_SALT',
    'API_JWT_SECRET',
    'API_MDB_USR_AND_PASS'
  ]

  for (const envVar of envVars) {
    const value = process.env[envVar]
    const trimmedValue = value?.trim() || ''

    // Check if value is empty (blocker for both release and release-candidate)
    if (!value || trimmedValue === '') {
      LogErr('MdbIn', __filename, `CRITICAL: ${envVar} is not set. Application cannot start.`)
      process.exit(1)
    }

    // Check if value includes 'REPLACE' (blocker for both release and release-candidate)
    if (value.includes('REPLACE')) {
      LogErr('MdbIn', __filename, `CRITICAL: ${envVar} contains prohibited value. Application cannot start.`)
      process.exit(1)
    }
  }
}

// Perform preflight checks before starting
preflightChecks()

/* MONGODB IMPORTS */
import mongoose from 'mongoose'
let {
  API_MDB_USR_AND_PASS,
  API_MDB_ADDR,
  API_MDB_PORT,
  API_MDB_DB_NAME,
  API_MDB_OPTS
} = process.env

const __filename = 'main.js'
const MESSAGE_PERSISTENCE_WORKER = new MessagePersistenceWorker_t()

// When the process is set to close, kill the connection
process.on('SIGINT', () => {
  mongoose.connection.close(() => {
    LogInfo(process.env.API_META_NAME || 'MdbIn', __filename, 'Mongoose connection closed upon app termination...', {
      status: 'Healthy',
      process: process.pid
    })
    process.exit(0)
  })
})

/* Rate Limitations */
// MDBIN is an internal-only utility service protected by isTrustedSource (ms-secure-key).
// Rate limiting is handled at the user-facing boundary (Core/Session), not at the internal utility layer.
// External requests without valid ms-secure-key are rejected by isTrustedSource before reaching endpoints.

/* Express App Configuration */
const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
const allowedAddresses = (process.env.CORS_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean) // e.g. "https://pubsubapp.com" (release) or "https://rc.pubsubapp.com" (release-candidate)

const app = express()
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

// TODO: Important -> Implement a caching system such as REDIS to prevent unnecessary expensive DB calls

app.get('/api/v1/mdbin/healthcheck',
  /* Security */
  isTrustedSource,
  /* Processing */
  handleMdbInHealthCheck)

app.post('/api/v1/mdbin/query',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventMalformedQueryConfig,
  preventInvalidContextType,
  preventInvalidFindType,
  preventInvalidQueryDepth,
  /* Processing */
  determineSchema,
  /* Retrieve */
  retrieveFromMongoDB)

app.post('/api/v1/mdbin/create',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventInvalidContextType,
  preventMalformedContentData,
  preventMalformedUserData,
  preventMalformedReportData,
  preventMalformedSuggestionData,
  preventMalformedAppInviteCodeSetData,
  preventSurpassingApplicationLimit,
  preventInvalidCredentials,
  preventDuplicateCredentials,
  /* Processing */
  formatUserData,
  formatContentData,
  formatReportData,
  formatSuggestionData,
  formatAppInviteCodeSetData,
  /* Return */
  uploadSchemas)

app.post('/api/v1/mdbin/update',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventInvalidContextType,
  preventMalformedUpdateConfig,
  /* Processing */
  determineSchema,
  handleUpdateDocument)

app.post('/api/v1/mdbin/update-bulk',
  /* Security */
  isTrustedSource,
  /* Processing */
  handleUpdateBulk)

app.post('/api/v1/mdbin/messages/recover',
  /* Security */
  isTrustedSource,
  /* Processing */
  handleRecoverMessageState)

app.post('/api/v1/mdbin/messages/enqueue',
  /* Security */
  isTrustedSource,
  /* Processing */
  handleEnqueueMessageEvent)

app.post('/api/v1/mdbin/access',
  /* Security */
  isTrustedSource,
  /* Prevention */
  preventInvalidLoginForm,
  preventInvalidAccessType,
  preventInvalidRecoveryType,
  /* Processing */
  handleConfirmCredentialsViaMdbIn)


// Pending Transactions API
app.post('/api/v1/mdbin/pending/upsert',
  isTrustedSource,
  async (req, res) => {
    try {
      const doc = req.body?.doc || {}
      const { buyer_uuid, orderId } = doc
      if (!buyer_uuid || !orderId) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Missing buyer_uuid or orderId' } } })
      }
      doc.updated_at = Math.floor(Date.now()/1000)
      await PendingTransaction.updateOne(
        { buyer_uuid, orderId },
        { $setOnInsert: { created_at: doc.created_at || doc.updated_at }, $set: doc },
        { upsert: true }
      )
      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Pending upserted' } } })
    } catch (err) {
      LogErr('MdbIn', __filename, 'pending/upsert failed', { 'x-request-id': res?.locals?.correlationId, error: err })
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Pending upsert failed' }, err: String(err?.message || err) } })
    }
  })

app.post('/api/v1/mdbin/pending/listAlive',
  isTrustedSource,
  async (req, res) => {
    try {
      const now = Math.floor(Date.now()/1000)
      const risky = ['disputed','refunded','past_due','unpaid','incomplete_expired']
      const docs = await PendingTransaction.find({
        $and: [
          { $or: [
            { 'processing.system.needed': true },
            { 'times.payment_completed_on': null },
            { state: { $in: risky } },
            {
              $and: [
                { action: /_subs$/ },
                { 'stripe_ids.subscription': { $nin: [null, ''] } }
              ]
            }
          ]},
          { $or: [ { ttl: null }, { ttl: { $gt: now } } ] }
        ]
      }).lean()
      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200 }, payload: docs } })
    } catch (err) {
      LogErr('MdbIn', __filename, 'pending/listAlive failed', { 'x-request-id': res?.locals?.correlationId, error: err })
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Pending list failed' }, err: String(err?.message || err) } })
    }
  })

app.post('/api/v1/mdbin/pending/delete',
  isTrustedSource,
  async (req, res) => {
    try {
      const { buyer_uuid, orderId } = req.body || {}
      if (!buyer_uuid || !orderId) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Missing buyer_uuid or orderId' } } })
      }
      await PendingTransaction.deleteOne({ buyer_uuid, orderId })
      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Pending deleted' } } })
    } catch (err) {
      LogErr('MdbIn', __filename, 'pending/delete failed', err)
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Pending delete failed' }, err: String(err?.message || err) } })
    }
  })

// Chargebacks enqueue (idempotent upsert)
app.post('/api/v1/mdbin/chargebacks/enqueue',
  /* Security */
  isTrustedSource,
  async (req, res) => {
    try {
      const now = Math.floor(Date.now()/1000)
      const {
        buyer_uuid,
        ouid,
        mode,
        amount_cents,
        currency='usd',
        stripe_ids={},
        reason='chargeback',
        created_at
      } = req.body || {}

      if (!buyer_uuid || !ouid) {
        return res.status(400).send({ 'PubSub Response': { header: { status: 'Error', code: 400, message: 'Missing buyer_uuid or ouid' } } })
      }

      const update = {
        buyer_uuid,
        ouid,
        mode,
        amount_cents,
        currency,
        stripe_ids,
        reason,
        updated_at: now
      }

      await ChargebackQueue.updateOne(
        { buyer_uuid, ouid },
        { $setOnInsert: { created_at: created_at || now, status: 'queued', attempts: 0 }, $set: update },
        { upsert: true }
      )

      return res.status(200).send({ 'PubSub Response': { header: { status: 'Success', code: 200, message: 'Enqueued chargeback' } } })
    } catch (err) {
      LogErr('MdbIn', __filename, 'chargebacks/enqueue failed', { 'x-request-id': res?.locals?.correlationId, error: err })
      return res.status(500).send({ 'PubSub Response': { header: { status: 'Error', code: 500, message: 'Failed to enqueue chargeback' }, err: String(err?.message || err) } })
    }
  })


/* ~~~ */
// Add +srv after mongodb is connecting to remote instance
let connection_uri = `mongodb://${API_MDB_USR_AND_PASS}@${API_MDB_ADDR}:${API_MDB_PORT}/${API_MDB_DB_NAME}${API_MDB_OPTS}`
const options = {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  serverSelectionTimeoutMS: 180000, // Timeout for server selection is 3 minutes (allows MDB initialization time)
  autoIndex: true,                // Build indexes.
  maxPoolSize: 30,                // Maintain up to 30 socket connections.
  socketTimeoutMS: 30000,         // Close sockets after 30 seconds of inactivity.
  family: 4,                      // Only use ipv4.
  retryWrites: true,              // Retry writes on network errors
  retryReads: true                // Retry reads on network errors
}


// Start the app
// Attempting to bind to all interfaces for localhost usage
// IP: '0.0.0.0'              if accessible to Local Area Network (LAN)
// IP: '127.0.0.1'            if accessible to Local Device Only (LDO)
// IP: 'Docker Service Name'  if accessible to Docker DNS (proxy)
// NOTE: With LDO, application in DEBUG is only accessible on-device.
//       With LDO, application in Docker is accessible via BOTH LAN/LTD.
//       This allows for easy referencing in postman.
const server = http.createServer(app)
server.listen(process.env.API_MDBIN_PORT, process.env.API_MDBIN_ADDR, (err) => {
  if (err)
    LogErr('MdbIn', __filename, `Error starting the MdbIn node.`, err)
  else
    LogInfo('MdbIn', __filename, `MdbIn node is live!`, {
      ip: process.env.API_MDBIN_ADDR,
      port: process.env.API_MDBIN_PORT
    })
})

// Establish the MDB node TCP connection with retry logic
// MDB takes time to initialize: starts without auth -> runs init scripts -> shuts down -> restarts with auth
// This retry mechanism allows MDBIN to wait for MDB to be fully ready (up to 3 minutes)
async function connectToMDBWithRetry() {
  const maxRetries = 60 // 60 retries
  const retryDelay = 3000 // 3 seconds between retries = 3 minutes total
  let attempt = 0

  while (attempt < maxRetries) {
    try {
      LogInfo('MdbIn', __filename, `Attempting to connect to MDB (attempt ${attempt + 1}/${maxRetries})...`)
      await mongoose.connect(connection_uri, options)
      handleDBConnectionSuccess()
      MESSAGE_PERSISTENCE_WORKER.start()
      return // Success, exit retry loop
    } catch (err) {
      attempt++
      if (attempt >= maxRetries) {
        LogErr('MdbIn', __filename, `Failed to connect to MDB after ${maxRetries} attempts (${maxRetries * retryDelay / 1000} seconds)`, err)
        handleDBConnectionFail(err)
        return
      }
      LogErr('MdbIn', __filename, `MDB connection failed, retrying in ${retryDelay / 1000} seconds... (attempt ${attempt}/${maxRetries})`, err)
      await new Promise(resolve => setTimeout(resolve, retryDelay))
    }
  }
}

// Start connection attempt
connectToMDBWithRetry()

// Start periodic worker(s)
const PERIODIC_CONFIGURATION = {
  meta: {
    _id:     0,
    name:    'MdbIn',
    ip:      process.env.API_MDBIN_ADDR,
    port:    parseInt(process?.env?.API_MDBIN_PORT)
  },
  registrations: { events: [], periodics: [], endpoints: [] }
}
const PERIODICS = new MdbIn_Periodics_t(PERIODIC_CONFIGURATION)
PERIODICS.initialize()
