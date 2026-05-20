// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import {getDateAsCustomEpoch, findUndefinedEntriesInObject} from './global.middleware.js'
import { LogInfo, LogErr, LogDebug } from './ps_modules/LogMessage_t.js'
import * as crypto from 'crypto'
import flakeID from 'flake-idgen'
import intFormat from 'biguint-format'
import Content from './models/content.model.js'
import User from './models/user.model.js'
import Report from './models/report.model.js'
import Suggestion from './models/suggestion.model.js'
import AppInviteCodeSet from './models/app-invite-code-set.model.js'
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import axios from 'axios'
import Long from 'long'
import WatchSeconds from './models/watch-seconds.model.js'
import ChatMessageEvent from './models/chat-message-event.model.js'
import DmMessageEvent from './models/dm-message-event.model.js'
import DmRequest from './models/dm-request.model.js'
import SignalBundle from './models/signal-bundle.model.js'
import Engagement from './models/engagement.model.js'
import Following from './models/following.model.js'
import MessageIngressStream_t, { resolveMessageStream } from './MessageIngressStream_t.js'

const CRYPTO_COMPOSED_URI = 'http://' + process.env.API_CRYPTO_ADDR + ':' + process.env.API_CRYPTO_PORT
const MESSAGE_INGRESS_STREAM = new MessageIngressStream_t()

/**
 * MDBIN middleware functions for MongoDB database operations
 *
 * This module provides middleware functions for the MDBIN (MongoDB Ingress) node, handling
 * database queries, document creation, updates, credential validation, and data formatting
 * for various content types (users, content, reports, suggestions, app invite code sets).
 *
 * @module mdbin/middleware
 */

/**
 * Handles successful MongoDB connection
 *
 * Callback function called when MongoDB connection is established successfully.
 * Logs a success message to the console.
 *
 * @returns {void} Logs success message
 */
export function handleDBConnectionSuccess(){
  LogInfo('MdbIn', 'middleware.js', 'MDBIN connected to MDB node successfully.')
}

/**
 * Handles failed MongoDB connection
 *
 * Callback function called when MongoDB connection fails. Logs error details
 * and aborts the process.
 *
 * @param {Error} err - MongoDB connection error
 *
 * @returns {void} Logs error and aborts process
 *
 * @sideeffects
 * - Logs error details
 * - Aborts process (process.abort())
 */
export function handleDBConnectionFail(err){
  LogErr('MdbIn', 'middleware.js', 'PubSub API failed to connect to MongoDB.', { error: err?.message || String(err) })
  process.exit(1)
}

/**
 * MDBIN-specific healthcheck that verifies both process responsiveness and
 * MongoDB readiness, including the presence of the 'Users' collection.
 *
 * This is used by the E2E harness to ensure:
 * - MDB has completed initialization and auth is enabled, and
 * - MDBIN has successfully queried the database and seen core collections.
 *
 * Contract:
 * - HTTP 200 when the endpoint executes successfully.
 * - payload.status: 'READY' when fully hydrated, 'DEGRADED' when not ready.
 */
export async function handleMdbInHealthCheck(req, res) {
  try {
    // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      LogDebug(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'MDBIN healthcheck: MongoDB connection not fully ready.', {
        readyState: mongoose.connection.readyState
      })

      return res.status(200).send({
        'PubSub Response': {
          header: {
            status:   'Success',
            code:     200,
            response: 'MongoDB connection not fully ready.',
            node:     process.env.API_META_NAME,
            worker:   process.pid
          },
          payload: {
            status:  'DEGRADED',
            message: 'MDBIN healthcheck: MongoDB connection not fully ready.'
          }
        }
      })
    }

    const collections = await mongoose.connection.db
      .listCollections({ name: 'Users' })
      .toArray()

    if (!collections || collections.length === 0) {
      LogDebug(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'MDBIN healthcheck: Users collection not found.')
      return res.status(200).send({
        'PubSub Response': {
          header: {
            status:   'Success',
            code:     200,
            response: 'Users collection not found.',
            node:     process.env.API_META_NAME,
            worker:   process.pid
          },
          payload: {
            status:  'DEGRADED',
            message: 'MDBIN healthcheck: Users collection not found.'
          }
        }
      })
    }

    LogDebug(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'MDBIN healthcheck: Users collection is present and MongoDB is ready!')

    return res.status(200).send({
      'PubSub Response': {
        header: {
          status:   'Success',
          code:     200,
          response: 'MDBIN healthcheck: Users collection is present and MongoDB is ready!',
          node:     process.env.API_META_NAME,
          worker:   process.pid
        },
        payload: {
          status:  'READY',
          message: 'MDBIN healthcheck: Users collection is present and MongoDB is ready!'
        }
      }
    })

  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'MDBIN healthcheck: unexpected error while checking Users collection.', {
      error: err?.message || String(err)
    })
    return res.status(503).send({
      'PubSub Response': {
        header: {
          status:   'Unhealthy',
          code:     503,
          response: 'Unexpected error during MDBIN healthcheck.',
          node:     process.env.API_META_NAME,
          worker:   process.pid
        },
        payload: {
          status:  'DEGRADED',
          message: 'Unexpected error during MDBIN healthcheck.',
          error:   err?.message || String(err)
        }
      }
    }).end()
  }
}

/**
 * Checks if a user is currently suspended based on permissions
 *
 * Helper function that evaluates the latest permissions object to determine if a user
 * is suspended. Checks for indefinite suspensions (-1) or time-based suspensions that
 * are still active.
 *
 * @param {Array<Object>} permissions - Array of permission objects (latest is at end)
 *
 * @returns {boolean} True if user is suspended, false otherwise
 *
 * @sideeffects
 * - Reads from: process.env.API_META_EPOCH
 */
function handleUserSuspensionCheck(permissions){
  // Evaluates latest available permissions object
  const latestPermissions = permissions.at(-1)

  // Fetch level and check if
  const latestLevel = latestPermissions.level
  const isSuspended = latestLevel < 0

  // Break out if user is not suspended
  if (!isSuspended) { return false }

  // Indefinite suspension check
  const isIndefinite = latestPermissions?.expirationEpoch === -1

  // Assume suspended as above did not breakout and its indefinite
  if (isIndefinite) { return true }

  // If not definite - check if set permission is expired
  const dateAsEpoch             = getDateAsCustomEpoch()
  // const restrictedUntilAsString = new Date(latestPermissions.expirationEpoch + process.env.API_META_EPOCH)
  const isPermissionsActive     = latestPermissions.expirationEpoch - dateAsEpoch > 0

  // Assume suspension present, not indefinite (timed), but still active
  if (isPermissionsActive) { return true }

  // Default to false return
  return false
}

/**
 * Validates that a focal point value is within a permitted content list
 *
 * Helper function used by validation middleware to check if a value (focalPoint)
 * is present in an array of permitted values. If not, sends a 400 error response.
 *
 * @param {string} focalPoint - The value to check
 * @param {Array<string>} permittedContent - Array of permitted values
 * @param {string} typeOfCheck - Description of the check type (for error messages)
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @returns {void} Calls next() if valid, or sends 400 error
 *
 * @throws {400} Bad Request - focalPoint is not in permittedContent
 *
 * @sideeffects
 * - Logs error messages if log level is enabled
 */
function handleCheck(focalPoint, permittedContent, typeOfCheck, res, next) {
  let check = permittedContent.filter(type => type === focalPoint).length > 0

  if(check)
    return next()

  LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', `Request config '${typeOfCheck}' is invalid.`, { worker: process.pid })

  return res.status(400).send({
    'PubSub Response': {
      header: {
        status: 400,
        message: `Request config \'${typeOfCheck}\' is invalid.`,
        worker: process.pid
      }
    }
  })
}

/**
 * Hashes a string using SHA-256
 *
 * Helper function that hashes a string using SHA-256 with the API_DATA_SALT
 * appended. Returns base64-encoded hash.
 *
 * @param {string} text - String to hash
 *
 * @returns {string} Base64-encoded SHA-256 hash
 *
 * @sideeffects
 * - Reads from: process.env.API_DATA_SALT
 */
export function encryptWithSha256(text){
  return crypto.createHash('sha256').update(text + process.env.API_DATA_SALT).digest('base64')
}

/**
 * Verifies a plaintext string against a bcrypt hash
 *
 * Helper function that verifies whether a plaintext string matches a bcrypt hash.
 * Used for password verification.
 *
 * @param {string} text - Plaintext string to verify
 * @param {string} ciphertext - Bcrypt hash to compare against
 *
 * @returns {boolean} True if plaintext matches hash, false otherwise
 */
export function verifyHashWithBcrypt(text, ciphertext){
  return bcrypt.compareSync(text, ciphertext)
}

/**
 * Generates a snowflake ID (unique identifier)
 *
 * Generates a unique snowflake ID using the flake-idgen library with custom epoch.
 * Snowflake IDs are 64-bit integers that include timestamp, worker ID, and sequence
 * number components.
 *
 * @returns {Promise<string>} Generated snowflake ID as decimal string
 *
 * @sideeffects
 * - Reads from: process.env.API_CUSTOM_EPOCH
 * - Uses process.pid for worker ID
 */
export async function getSnowflakeID() {
  const flake = new flakeID({
    epoch: process.env.API_CUSTOM_EPOCH,
    worker: process.pid % 31,
    datacenter: 0 // TODO: Implement in the future
  })

  const snowflakeAsBuffer = await flake.next()
  return await intFormat(snowflakeAsBuffer, 'dec')
}

/**
 * Determines the MongoDB schema based on request context
 *
 * Selects the appropriate Mongoose model (schema) based on the 'context' header.
 * Supported contexts: 'content', 'user', 'report', 'suggestion', 'appinvitecodeset'.
 * Stores the schema in res.locals.schema for use by subsequent middleware.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (determines schema)
 *
 * @returns {void} Calls next() after determining schema, or sends 500 error if context is invalid
 *
 * @throws {500} Internal Server Error - Invalid context (schema not found)
 *
 * @sideeffects
 * - Reads from: req.headers.context
 * - Writes to: res.locals.schema (Mongoose model)
 */
export function determineSchema(req, res, next) {

  const { context } = req.headers

  res.locals.schema = undefined

  switch (context) {
  case 'content':          res.locals.schema = Content;          break
  case 'user':             res.locals.schema = User;             break
  case 'report':           res.locals.schema = Report;           break
  case 'suggestion':       res.locals.schema = Suggestion;       break
  case 'appinvitecodeset': res.locals.schema = AppInviteCodeSet; break
  case 'chatmessageevent': res.locals.schema = ChatMessageEvent; break
  case 'dmmessageevent':   res.locals.schema = DmMessageEvent;   break
  case 'dmrequest':        res.locals.schema = DmRequest;        break
  case 'signalbundle':     res.locals.schema = SignalBundle;     break
  case 'engagement':       res.locals.schema = Engagement;       break
  case 'following':        res.locals.schema = Following;        break
  }

  if(res.locals.schema === undefined)
  {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to determine the schema given the provided request.', { worker: process.pid })
    return res.status(500).send({
      'Database Response': {
        header: {
          status: 500,
          message: "Failed to determine the schema given the provided request.",
          worker: process.pid
        }
      }
    })
  }

  LogDebug(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Successfully determined the MongoDB Schema given the request.', { worker: process.pid })

  return next()
}

/**
 * Generates Mongoose schema instances from formatted data
 *
 * Creates Mongoose document instances from the formatted data stored in res.locals
 * (userData, contentData, reportData, suggestionData) based on the request context.
 * Stores the schema instances in res.locals.schemas for database upload.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context ('user', 'content', 'report', 'suggestion')
 *
 * @param {Object} res.locals.userData - Formatted user data (if context is 'user')
 * @param {Object} res.locals.contentData - Formatted content data (if context is 'content')
 * @param {Object} res.locals.reportData - Formatted report data (if context is 'report')
 * @param {Object} res.locals.suggestionData - Formatted suggestion data (if context is 'suggestion')
 *
 * @returns {void} Calls next() after generating schemas
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.*Data
 * - Writes to: res.locals.schemas (array of Mongoose document instances)
 */
export function generateSchemas(req,res,next) {

  const { context } = req.headers

  if(context === 'report')
    res.locals.schemas = [new Report(res.locals.reportData)]
  else if(context === 'user')
    res.locals.schemas = [new User(res.locals.userData)]
  else if(context === 'content')
    res.locals.schemas = [new Content(res.locals.contentData)]
  else if(context === 'suggestion')
    res.locals.schemas = [new Suggestion(res.locals.suggestionData)]

  next()
}

/**
 * Handles MongoDB document update operations
 *
 * Endpoint: POST /api/v1/mdbin/update
 *
 * Updates a MongoDB document using various MongoDB update operators ($set, $push,
 * $addToSet, $pull, $unset, $inc, etc.) or aggregation pipeline. Supports both
 * standard update operations and pipeline-based updates.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 *
 * @param {Object} req.body.filter - MongoDB filter query to find the document
 * @param {string} req.body.location - Field path for update (required for non-pipeline)
 * @param {any} req.body.update - Value or pipeline array to update
 * @param {string} [req.body.action='$push'] - MongoDB update operator
 * @param {Object} [req.body.extraOps={}] - Additional update operations to merge
 * @param {Object} [req.body.options={}] - MongoDB update options (e.g., upsert)
 *
 * Non-pipeline updates: for `action === '$push'`, `update` is wrapped as
 * `{ $each: [update], $slice: -10000 }` at `location` (array append semantics).
 * For all other allowed actions (`$set`, `$inc`, etc.), the value is set directly at `location`.
 *
 * @param {Object} res.locals.schema - Mongoose model (from determineSchema)
 *
 * @returns {void} Sends HTTP response indicating success or failure
 *
 * @throws {200} Success - Document updated successfully
 * @throws {400} Bad Request - Missing required fields or invalid action
 * @throws {500} Internal Server Error - Database error or schema unavailable
 *
 * @sideeffects
 * - Reads from: req.body, res.locals.schema
 * - Writes to: MongoDB (updates document)
 *
 * @example
 * POST /api/v1/mdbin/update
 * Body: { filter: { _id: "123" }, location: "status.permissions", update: {...}, action: "$push" }
 * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, data: {...} } }
 */
export async function handleUpdateDocument(req, res) {
  const {
    filter,
    location,
    update,
    action = '$push',
    extraOps = {},     // optional: merge-in ops like {$inc:{...}}
    options = {}       // optional: e.g. { upsert: false }
  } = req.body || {}

  // basic input validation
  if (!filter || !update) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'handleUpdateDocument: missing filter or update')
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Failed',
          code: 400,
          message: 'Missing required `filter` or `update` payload.',
          process: process.pid
        }
      }
    })
  }

  // only allow known actions unless using pipeline
  const allowed = new Set(['$set', '$push', '$addToSet', '$pull', '$unset', '$inc', '$setOnInsert', '$min', '$max'])
  const usePipeline = action === '$pipeline'

  if (!usePipeline && !allowed.has(action)) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'handleUpdateDocument: invalid action', { action })
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Failed',
          code: 400,
          message: `Invalid action "${action}".`,
          process: process.pid
        }
      }
    })
  }

  // build the update expression
  // - pipeline mode: `update` must be an array (aggregation pipeline)
  // - normal mode: `location` is required; $push uses $each/$slice at location; other actions set update at location
  let updateExpr
  if (usePipeline) {
    if (!Array.isArray(update) || update.length === 0) {
      LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'handleUpdateDocument: pipeline must be a non-empty array')
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status: 'Failed',
            code: 400,
            message: '`update` must be a non-empty aggregation pipeline array when action is "$pipeline".',
            process: process.pid
          }
        }
      })
    }
    updateExpr = update
  } else {
    if (!location) {
      LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'handleUpdateDocument: missing location for non-pipeline action')
      return res.status(400).send({
        'PubSub Response': {
          header: {
            status: 'Failed',
            code: 400,
            message: 'Missing `location` for non-pipeline update.',
            process: process.pid
          }
        }
      })
    }
    const locationPayload = action === '$push'
      ? { $each: [ update ], $slice: -10000 }
      : update
    updateExpr = {
      [action]: {
        [location]: locationPayload
      },
      ...extraOps
    }
  }

  // run update
  let response
  try {
    const model = res.locals.schema
    if (!model || typeof model.updateOne !== 'function') {
      LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'handleUpdateDocument: res.locals.schema missing or invalid')
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 'Error',
            code: 500,
            message: 'Internal configuration error: schema unavailable.'
          }
        }
      })
    }

    response = await model.updateOne(filter, updateExpr, options)
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to update doc', { 'x-request-id': res?.locals?.correlationId, error: err })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Failed to execute document update due to Mongoose error.',
          process: process.pid
        },
        body: err
      }
    })
  }

  // ack check (just like your original semantics)
  if (!response?.acknowledged) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Document(s) update was not acknowledged.', { process: process.pid })
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Failed',
          code: 400,
          message: 'Document(s) update was not acknowledged.',
          process: process.pid
        }
      }
    })
  }

  // success
  LogInfo(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Document(s) update was acknowledged.', {
    matchedCount: response.matchedCount,
    modifiedCount: response.modifiedCount,
    upsertedId: response.upsertedId ?? null
  })

  return res.status(200).send({
    'PubSub Response': {
      header: {
        status: 'Success',
        code: 200,
        message: 'Document(s) update was acknowledged.',
        process: process.pid
      }
    }
  })
}

/**
 * Uploads schemas to MongoDB within a transaction
 *
 * Endpoint: POST /api/v1/mdbin/create
 *
 * Creates MongoDB documents from the schemas in res.locals.schemasData within an
 * ACID transaction. Supports creating users, content, reports, suggestions, and app
 * invite code sets. All documents are created atomically (all succeed or all fail).
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 *
 * @param {Array<Object>} res.locals.schemasData - Array of schema data objects
 * @param {string} res.locals.schemasData[].type - Schema type ('user', 'content', 'report', 'suggestion', 'appinvitecodeset')
 * @param {Object} res.locals.schemasData[].data - Document data to create
 *
 * @returns {void} Sends HTTP response indicating success or failure
 *
 * @throws {200} Success - All documents created successfully within transaction
 * @throws {500} Internal Server Error - Transaction failed or unsupported schema type
 *
 * @sideeffects
 * - Reads from: res.locals.schemasData
 * - Writes to: MongoDB (creates documents within transaction)
 *
 * @example
 * POST /api/v1/mdbin/create
 * Body: { ... } (processed by format*Data middleware)
 * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 } } }
 */
export async function uploadSchemas(req, res) {
  /* Implementing Universal ACID Transactions per Array of Schemas */
  const transactionOptions = {
    readPreference: 'primary',
    readConcern: { level: 'local' },
    writeConcern: { w: 'majority' }
  }

  const session = await mongoose.startSession()

  try {
    await session.withTransaction(async () => {
      const items = res.locals.schemasData
      for (const data of items) {
        switch (data.type) {
        case 'user':
          await User.create([data.data], { session })
          break
        case 'content':
          await Content.create([data.data], { session })
          break
        case 'report':
          await Report.create([data.data], { session })
          break
        case 'suggestion':
          await Suggestion.create([data.data], { session })
          break
        case 'appinvitecodeset':
          await AppInviteCodeSet.create([data.data], { session })
          break
        default:
          throw new Error(`unsupported schema type: ${data.type}`)
        }
      }
    }, transactionOptions)

    LogInfo(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Schemas Created/Uploaded Successfully as Transaction', { process: process.pid })

    return res.status(200).send({
      'PubSub Response': {
        header: {
          status: 'Success',
          code: 200,
          message: 'Schemas Created/Uploaded Successfully as Transaction',
          pid: process.pid
        },
        payload: res.locals.dataToReturn
      }
    })
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Transaction failed.', { process: process.pid, err })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Transaction failed',
          pid: process.pid
        },
        error: err?.message
      }
    })
  } finally {
    await session.endSession()
  }
}

/**
 * Validates update request configuration
 *
 * Ensures that the update request body contains all required fields and that the
 * configuration is valid for the specified action type (pipeline or standard update).
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {Object} req.body.filter - MongoDB filter query (required)
 * @param {any} req.body.update - Update value or pipeline array (required)
 * @param {string} [req.body.action='$push'] - MongoDB update operator or '$pipeline'
 * @param {string} [req.body.location] - Field path for update (required for non-pipeline)
 *
 * @returns {void} Calls next() if config is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields or invalid configuration
 *
 * @sideeffects
 * - Reads from: req.body.filter, req.body.update, req.body.action, req.body.location
 */
export function preventMalformedUpdateConfig(req, res, next) {
  const {
    filter = undefined,
    update = undefined,
    action = '$push',
    location = undefined, // legacy
  } = req.body || {}

  const invalid = []

  // always need a filter
  if (filter === undefined) invalid.push('Missing filter')

  // always need update
  if (update === undefined) invalid.push('Missing update')

  // branch by action
  const isPipeline = action === '$pipeline'
  if (isPipeline) {
    // pipeline must be a non-empty array
    if (!Array.isArray(update) || update.length === 0) {
      invalid.push('For "$pipeline", `update` must be a non-empty array')
    }
    // location is ignored in pipeline mode (don’t block on it)
  } else {
    // non-pipeline actions require a location path
    // (accept any $-prefixed action for flexibility)
    if (typeof action !== 'string' || action[0] !== '$') {
      invalid.push(`Invalid action "${action}"`)
    }
    if (!location) invalid.push('Missing location for non-pipeline action')
    // update can be any JSON; no extra checks here
  }

  if (invalid.length === 0) return next()

  LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Config is malformed.', { pid: process.pid, err: invalid })

  return res.status(400).send({
    'PubSub Response': {
      header: {
        status: 'Error',
        code: 400,
        message: 'Config is malformed.',
        pid: process.pid
      },
      err: invalid
    }
  }).end()
}

/**
 * Validates query request configuration
 *
 * Ensures that the query request body contains all required fields: findType,
 * queryDepth, and filterBy.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.body.findType - Type of find operation ('id' or 'query')
 * @param {number} req.body.queryDepth - Maximum depth for nested queries
 * @param {Object} req.body.filterBy - MongoDB filter query
 *
 * @returns {void} Calls next() if config is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields
 *
 * @sideeffects
 * - Reads from: req.body.findType, req.body.queryDepth, req.body.filterBy
 */
export async function preventMalformedQueryConfig(req,res,next) {
  let invalidFields = []
  const {
    findType=undefined,
    queryDepth=undefined,
    filterBy=undefined
  } = req.body

  findType    === undefined ? invalidFields.push('Missing findType')   : {}
  queryDepth  === undefined ? invalidFields.push('Missing queryDepth') : {}
  filterBy    === undefined ? invalidFields.push('Missing filterBy')   : {}

  if(invalidFields.length === 0)
    return next()

  LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Config is malformed.', { pid: process.pid, err: invalidFields })

  res.status(400).send({
    "PubSub Response": {
      header: {
        status: 'Error',
        code: 400,
        message: 'Config is malformed.',
        pid: process.pid
      },
      err: invalidFields
    }
  }).end()

}

/**
 * Validates login form data
 *
 * Ensures that the login request contains all required fields: email, password,
 * network IP, and user agent. Only validates when context is 'login'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'login' for validation)
 * @param {Object} req.body.data - Login credentials
 * @param {string} req.body.data.email - User email address
 * @param {string} req.body.data.password - User password
 * @param {Object} req.body.network - Network information
 * @param {string} req.body.network.ip - Client IP address
 * @param {string} req.body.network.userAgent - Client user agent string
 *
 * @returns {void} Calls next() if data is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required login fields
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.data, req.body.network
 */
export function preventInvalidLoginForm(req,res,next)
{
  const { context } = req.headers
  if(context !== 'login')
    return next()

  const {
    data= {
      email: undefined,
      password: undefined
    },
    network = {
      ip: undefined,
      userAgent: undefined
    }
  } = req.body

  /* Preventing Undefined Data */
  let invalidFields = []
  {
    if (data?.email    === undefined) invalidFields.push('Missing: data.email')
    if (data?.password === undefined) invalidFields.push('Missing: data.password')

    if (network?.ip        === undefined) invalidFields.push('Missing: network.ip')
    if (network?.userAgent === undefined) invalidFields.push('Missing: network.userAgent')
  }

  // Continue processing if all is well
  if(invalidFields.length === 0)
    return next()

  LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Login data is malformed.', { pid: process.pid, err: invalidFields })

  return res.status(400).send({
    "PubSub Response": {
      header: {
        status: 'Error',
        code: 400,
        message: 'Login data is malformed.',
        pid: process.pid
      },
      err: invalidFields
    }
  })
}

/**
 * Validates that the access type context is valid
 *
 * Ensures that the 'context' header is one of the permitted access types: 'login',
 * 'logout', or 'recover'. Used for the /api/v1/mdbin/access endpoint.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Access type to validate
 *
 * @returns {void} Calls next() if context is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Invalid access type
 *
 * @sideeffects
 * - Reads from: req.headers.context
 */
export function preventInvalidAccessType(req,res,next) {
  const { context } = req.headers

  const permittedContent = [
    'login',
    'logout',
    'recover'
  ]

  /* Perform permitted content check */
  handleCheck(context, permittedContent, 'access type', res, next)
}

/**
 * Validates that the recovery type is valid
 *
 * Ensures that the recoveryType in the request body is valid when context is 'recover'.
 * Currently only supports 'code' recovery type. Skips validation if context is not 'recover'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'recover' for validation)
 * @param {string} req.body.data.recoveryType - Recovery type to validate
 *
 * @returns {void} Calls next() if recovery type is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Invalid recovery type
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.data.recoveryType
 */
export function preventInvalidRecoveryType(req,res,next){
  const { context } = req.headers

  /* Ignore Recovery Check if it's not recovery... */
  if (context !== 'recover')
    return next()

  const { recoveryType=undefined } = req.body?.data

  /* Perform permitted content check */
  const permittedContent = ['code'] // TODO: In the future, add support for other recovery options...
  handleCheck(recoveryType, permittedContent, 'recovery type', res, next)
}

/**
 * Validates that the context type is valid for database operations
 *
 * Ensures that the 'context' header is one of the permitted content types: 'user',
 * 'content', 'report', 'appinvitecodeset', or 'suggestion'. Used for query and create endpoints.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Context type to validate
 *
 * @returns {void} Calls next() if context is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Invalid context type
 *
 * @sideeffects
 * - Reads from: req.headers.context
 */
export function preventInvalidContextType(req,res,next) {
  let { context=undefined } = req.headers,
    permittedContent = ['user','content','report','appinvitecodeset','suggestion','chatmessageevent','dmmessageevent','dmrequest','signalbundle','engagement','following']
  handleCheck(context, permittedContent, 'context type', res, next)
}

/**
 * Validates that the find type is valid
 *
 * Ensures that the findType in the request body is one of the permitted values: 'one',
 * 'multi', or 'id'. Used for MongoDB query operations.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.body.findType - Find type to validate
 *
 * @returns {void} Calls next() if find type is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Invalid find type
 *
 * @sideeffects
 * - Reads from: req.body.findType
 */
export function preventInvalidFindType(req,res,next) {
  let { findType } = req.body,
    permittedContent = ['one','multi','id']
  handleCheck(findType, permittedContent, 'find type', res, next)
}

/**
 * Validates that the query depth is valid
 *
 * Ensures that the queryDepth in the request body is one of the permitted values:
 * 'secured', 'unsecured', or 'secured-transactions_only'. Used to control the level
 * of data returned from queries (secured queries filter sensitive fields).
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.body.queryDepth - Query depth to validate
 *
 * @returns {void} Calls next() if query depth is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Invalid query depth
 *
 * @sideeffects
 * - Reads from: req.body.queryDepth
 */
export function preventInvalidQueryDepth(req,res,next) {
  let { queryDepth } = req.body,
    permittedContent = ['secured', 'unsecured', 'secured-transactions_only']

  handleCheck(queryDepth, permittedContent, 'query depth', res, next)
}

/**
 * Retrieves documents from MongoDB based on query configuration
 *
 * Endpoint: POST /api/v1/mdbin/query
 *
 * Queries MongoDB documents based on the provided filter, findType, and queryDepth.
 * Supports secured queries (filters sensitive fields), unsecured queries (returns all fields),
 * and transaction-only secured queries. Applies limits based on findType.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 *
 * @param {string} req.headers.context - Content context ('user', 'content', 'report', etc.)
 * @param {string} req.body.findType - Find type ('one', 'multi', 'id')
 * @param {Object} req.body.filterBy - MongoDB filter query
 * @param {string} req.body.queryDepth - Query depth ('secured', 'unsecured', 'secured-transactions_only')
 *
 * @param {Object} res.locals.schema - Mongoose model (from determineSchema)
 *
 * @returns {void} Sends HTTP response with retrieved documents, or error
 *
 * @throws {200} Success - Returns array of documents
 * @throws {500} Internal Server Error - Database query failed
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body, res.locals.schema
 * - Queries: MongoDB (retrieves documents)
 *
 * @example
 * POST /api/v1/mdbin/query
 * Headers: { context: 'user' }
 * Body: { findType: 'one', filterBy: { _id: "123" }, queryDepth: 'secured' }
 * Response (200): { "PubSub Response": { header: {...}, payload: [{...}] } }
 */
export async function retrieveFromMongoDB(req,res) {
  const handleDetermineFind = (findType) => findType === 'id' ? {_id: filterBy._id} : filterBy

  const handleDetermineLimit = (findType) => {
    switch(findType){
    case 'one':
    case 'id':
      return 1;
    default: return undefined
    }
  }

  const { context=undefined } = req.headers
  const {
    findType,
    filterBy,
    queryDepth
  } = req.body

  let docs
  try { // prevent app crash on db action
    // Ensures that it only returns the data created by the user sjwt
    if(queryDepth === 'secured')
      docs = await res.locals.schema
        // If only by id, then set to retrieve only _id, otherwise use filter as-is
        .find(handleDetermineFind(findType))
        // Protecting content
        .where(context === 'user' ? '_id' : 'meta.opUUID')
        // Simulating limitations on find types
        .limit(handleDetermineLimit(findType))
        // Restricting content to be returned
        .securedSelection()
    else if (queryDepth === 'secured-transactions_only')
      docs = await res.locals.schema
        // If only by id, then set to retrieve only _id, otherwise use filter as-is
        .find(handleDetermineFind(findType))
        // Protecting content
        .where(context === 'user' ? '_id' : 'meta.opUUID')
        // Simulating limitations on find types
        .limit(handleDetermineLimit(findType))
        // Restricting content to be returned
        .securedTransactionsOnlySelection()
    else
      docs = await res.locals.schema
        .find(handleDetermineFind(findType))
        // Simulating limitations on find types
        .limit(handleDetermineLimit(findType))
        // Restricting content to be returned
        .unsecuredSelection()
  } catch (_err) {} // undefined handler below

  // If the user couldn't be found...
  if(docs === undefined){
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Could not find the specified document.', { code: 400 })
    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: 'Could not find the specified document.'
        }
      }
    })
  }

  return res.status(200).send({
    "PubSub Response": {
      header: {
        status: 'Success',
        code: 200,
        message: 'Requested data has been retrieved given the configuration provided.'
      },
      payload: docs
    }
  })
}

/**
 * Prevents duplicate email and username credentials
 *
 * Checks if the email address or username in the user creation request already exists
 * in the database. Hashes the email via the Crypto node and queries MongoDB for existing
 * users with the same email or username. Only validates when context is 'user'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'user' for validation)
 * @param {Object} res.locals.userData.secured.credentials.email - Email to check
 * @param {string} req.body.user.identifier.username - Username to check
 *
 * @returns {void} Calls next() if credentials are unique, or sends 400 error
 *
 * @throws {400} Bad Request - Email or username already exists
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.userData, req.body.user, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: Crypto node /api/v1/crypto/encrypt
 * - Queries: MongoDB (checks for existing users)
 */
export async function preventDuplicateCredentials(req,res,next){
  const { context } = req.headers
  if (context !== 'user')
    return next()

  const { secured } = res.locals.userData
  const emailNorm = (secured?.credentials?.email || '').toString().trim().toLowerCase()
  let infoEncryptedResults
  try {
    infoEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: [ emailNorm ]
    }, {
      headers: {
        context: 'sha256',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
  } catch (err) {
    LogErr('MdbIn', 'middleware.js', 'MDBIN failed to communicate with Crypto node.', { error: err?.message || String(err) })
    return res.status(500).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 500,
          message: 'MDBIN failed to communicate with Crypto node.',
          pid: process.pid
        },
      }
    })
  }

  // Search for already existing email usage
  const [emailHashed] = infoEncryptedResults?.data['PubSub Response']?.payload
  let emailConsumed = await User.findOne({"secured.credentials.email.content.hashed": emailHashed})
  emailConsumed = !!emailConsumed
  // Search for already currently used username
  const {username}    = req?.body?.user?.identifier
  let usernameConsumed = await User.aggregate([
    {
      $project: {
        identifier: 1,
        lastUsername: { $arrayElemAt: ["$identifier.username.content", -1] }
      }
    },
    { $match: { lastUsername: username } }
  ])
  usernameConsumed = usernameConsumed.length > 0

  if(emailConsumed || usernameConsumed) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Email or username is already in use. Preventing creation.', { pid: process.pid })
    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: 'Email or username is already in use. Preventing creation.',
          pid: process.pid
        },
        body: {
          emailConsumed: !!emailConsumed,
          usernameConsumed: usernameConsumed
        }
      }
    })
  }

  // If all is good, continue processing middleware
  return next()
}

/**
 * Validates credential format compliance (email, username, password)
 *
 * Ensures that email, username, and password meet format requirements:
 * - Email: Valid email format
 * - Username: 1-20 alphanumeric characters
 * - Password: Min 6 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character
 *
 * Only validates when context is 'user'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'user' for validation)
 * @param {string} res.locals.userData.identifier.username - Username to validate
 * @param {string} res.locals.userData.secured.credentials.email - Email to validate
 * @param {string} res.locals.userData.secured.credentials.password - Password to validate
 *
 * @returns {void} Calls next() if credentials are compliant, or sends 400 error
 *
 * @throws {400} Bad Request - Credentials do not meet format requirements
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.userData
 */
export function preventInvalidCredentials(req,res,next){

  const { context=undefined } = req.headers

  if(context !== 'user')
    return next()

  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

  /* Username Requirements
    > username is 1-20 characters
    > alphanumerics
   */
  const usernameRegex = /^[a-zA-Z0-9]{1,20}$/ // Only allow a string of 20 chars consisting of alphanumerics

  /* Password Requirements
    > Min 6 characters
    > At least 1 uppercase
    > At least 1 lowercase
    > 1 number
    > 1 special character
  */
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/

  const {username}        = res.locals.userData.identifier
  const {email, password} = res.locals.userData.secured.credentials
  const emailNorm = (email || '').toString().trim().toLowerCase()

  let complianceChecks = []
  /* Execute the regular expression tests */
  const emailCompliant    = emailRegex.test(emailNorm)
  const usernameCompliant = usernameRegex.test(username)
  const passwordCompliant = passwordRegex.test(password)

  if (!emailCompliant)    complianceChecks.push("Email is not compliant.")
  if (!usernameCompliant) complianceChecks.push("Username is not compliant.")
  if (!passwordCompliant) complianceChecks.push("Password is not compliant.")

  if(complianceChecks.length === 0)
    return next()

  LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Data is not in compliance.', { pid: process.pid, err: complianceChecks })

  return res.status(400).send({
    "PubSub Response": {
      header: {
        status: 'Error',
        code: 400,
        message: 'Data is not in compliance.',
        pid: process.pid
      },
      err: complianceChecks
    }
  })
}

/**
 * Validates that user data structure is complete
 *
 * Ensures that all required fields are present in the user creation request body.
 * Validates the structure of identifier, media, and secured fields. Only validates
 * when context is 'user'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'user' for validation)
 * @param {Object} req.body.user - User data object to validate
 *
 * @returns {void} Calls next() if data is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields in user data
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.user
 * - Writes to: res.locals.userData (if valid)
 */
export async function preventMalformedUserData(req,res,next) {

  const { context=undefined } = req.headers

  if(context !== 'user')
    return next()

  let {
    user={
      _id: undefined, // Optionally supplied

      identifier: {
        username: undefined,
        // title:    undefined, // defaulted on creation
        // bio:      undefined  // defaulted on creation
      },

      media: {
        avatar: {cdnPath: undefined},
        banner: {cdnPath: undefined},
        colors: {
          primaryColorHex: undefined,
          secondaryColorHex: undefined,
          nameColorHex: undefined
        }
      },

      secured: {
        credentials: {
          email: undefined,
          password: undefined,
          dateOfBirth: undefined
        },

        session: {
          sjwt: undefined, // Optionally supplied
          suid: undefined, // Optionally supplied
          networkInfo: {
            ip: undefined,
            userAgent: undefined
          }
        }
      }
    }
  } = req.body

  // handle request errors
  const errors = [...findUndefinedEntriesInObject(user)]
  if (errors.length > 0) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', `${context} data is malformed.`, { pid: process.pid, err: errors })

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: `${context} data is malformed.`,
          pid: process.pid
        },
        err: errors
      }
    })
  }

  // Storing the data
  res.locals.userData = user
  return next()
}

/**
 * Prevents user creation if application user limit is reached
 *
 * Checks the current user count in MongoDB against the API_MDB_USER_LIMIT environment
 * variable. Prevents new user creation if the limit has been reached. Only validates
 * when context is 'user'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'user' for validation)
 *
 * @returns {void} Calls next() if limit not reached, or sends 403 error
 *
 * @throws {403} Forbidden - User limit reached
 *
 * @sideeffects
 * - Reads from: req.headers.context, process.env.API_MDB_USER_LIMIT
 * - Queries: MongoDB (counts users)
 */
export async function preventSurpassingApplicationLimit(req,res,next) {
  const { context=undefined } = req.headers

  // Only focused on user create limits
  if(context !== 'user')
    return next()

  const { API_MDB_USER_LIMIT } = process.env

  // TODO: Test this impl.
  const currentUserCount = await User.countDocuments()

  if (currentUserCount >= API_MDB_USER_LIMIT)
    return res.status(403).send({
      'PubSub Response': {
        header: {
          code: 403,
          status: 'Error',
          message: 'User limit reached.'
        }
      }
    })

  return next()
}

/**
 * Formats and encrypts user data for database storage
 *
 * Formats user data from res.locals.userData into the MongoDB document structure.
 * Generates recovery codes, invite codes, and app invite code set. Encrypts/hashes
 * sensitive data (email, password, network info) via the Crypto node. Creates both
 * user and app invite code set documents. Only processes when context is 'user'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'user' for processing)
 *
 * @param {Object} res.locals.userData - User data from preventMalformedUserData
 *
 * @returns {void} Calls next() after formatting, or sends 500 error if Crypto communication fails
 *
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.userData, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST requests to: Crypto node (generate, encrypt endpoints)
 * - Writes to: res.locals.schemasData (formatted user and app invite code set data)
 * - Writes to: res.locals.dataToReturn (data to return in response)
 */
export async function formatUserData(req,res,next) {
  const { context=undefined } = req.headers

  if(context !== 'user')
    return next()

  const {
    _id=undefined,
    identifier=undefined,
    media=undefined,
    secured=undefined
  } = res.locals.userData
  const emailNorm = (secured?.credentials?.email || '').toString().trim().toLowerCase()

  try {
    /* Generate Access (Recovery) Keys */
    let recoveryCodes = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', undefined, {
      headers: {
        context: 'access-keys',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    recoveryCodes = recoveryCodes.data['PubSub Response']?.payload

    /* Generate Access (Invite) Keys */
    let inviteCodes = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', { amount: 3 }, {
      headers: {
        context: 'access-keys',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    inviteCodes = inviteCodes.data['PubSub Response']?.payload

    // Generate a unique snowflake for the app invite code set
    let appInviteCodeSetUID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', undefined, {
      headers: {
        context: 'snowflake',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    appInviteCodeSetUID = appInviteCodeSetUID.data['PubSub Response']?.payload?.snowflake
    // Use provided _id as canonical uuid for the user (generated upstream by Core)
    const uuid = _id

    /* ## GENERATE BCRYPT HASHES ## */
    /* BCrypt Encrypted Fields */
    const passwordEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: [ secured?.credentials?.password ]
    }, {
      headers: {
        context: 'bcrypt',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const [ passwordHashed ] = passwordEncryptedResults?.data['PubSub Response']?.payload

    /* ## GENERATE SHA256 HASHES ## */
    /* Step 1: All general information encrypted */
    const credentialToEncrypt = [
      emailNorm
    ]
    const credentialInfoEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: credentialToEncrypt
    }, {
      headers: {
        context: 'sha256',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const [ emailHashed ] = credentialInfoEncryptedResults?.data['PubSub Response']?.payload
    // Also AES-encrypt email for reversible retrieval
    const emailEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: [ emailNorm ]
    }, {
      headers: {
        context: 'aes',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const [ emailEncrypted ] = emailEncryptedResults?.data['PubSub Response']?.payload
    // # Network-specific info
    const networkInfoToEncrypt = [
      secured?.session?.networkInfo?.ip,
      secured?.session?.networkInfo?.userAgent
    ]
    const networkInfoEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: networkInfoToEncrypt
    }, {
      headers: {
        context: 'aes',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const [ ipEncrypted, userAgentEncrypted ] = networkInfoEncryptedResults?.data['PubSub Response']?.payload
    // # hashed for query
    const networkInfoHashedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: networkInfoToEncrypt
    }, {
      headers: {
        context: 'sha256',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const [ ipHashed, userAgentHashed ] = networkInfoHashedResults?.data['PubSub Response']?.payload

    /* Step 2: Recovery Tokens Hashed */
    const recoveryEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', {
      array: recoveryCodes
    }, {
      headers: {
        context: 'aes',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const recoveryCodesHashed = recoveryEncryptedResults?.data['PubSub Response']?.payload
    /* Step 3: Invite Codes Encrypted/Hashed */
    // enc
    const inviteEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', { array: inviteCodes }, {
      headers: {
        context: 'aes',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const inviteCodesEncrypted = inviteEncryptedResults?.data['PubSub Response']?.payload
    // hash
    const inviteCodesHashedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt', { array: inviteCodes }, {
      headers: {
        context: 'sha256',
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    })
    const inviteCodesHashed = inviteCodesHashedResults?.data['PubSub Response']?.payload

    /* Create the User Data Object */
    const userData = {
      _id: uuid,

      identifier: {
        username: [{content: identifier?.username}],
        title: [{content: identifier?.title}],
        bio: [{content: identifier?.bio}]
      },

      media: {
        avatar: [{
          cdnPath: media?.avatar?.cdnPath,
        }],
        banner: [{
          cdnPath: media?.banner?.cdnPath,
        }],
        colors: [{
          primaryColorHex: media?.colors?.primaryColorHex,
          secondaryColorHex: media?.colors?.secondaryColorHex,
          nameColorHex: media?.colors?.nameColorHex
        }]
      },

      // default preferences on creation
      preferences: [
        {
          meta: {},
          content: {
            AppConfig_Appearance_Theme: 0,
            AppConfig_Accessability_AlwaysUnderlineLinks: false,
            AppConfig_Modes_DeveloperMode: false,
            AppConfig_Modes_SuggestionsMode: false,
            AppConfig_Modes_RsMode: false,
            AppConfig_Language: 'en'
          }
        }
      ],

      secured: {

        credentials: {
          email: {content: { encrypted: emailEncrypted, hashed: emailHashed }, dateEpoch: getDateAsCustomEpoch()},
          password: [{content: { hashed: passwordHashed }}]
        },

        recovery: {
          codes: [{codeSet: { hashes: recoveryCodesHashed }}]
        },

        sessions: [
          {
            suid: secured?.session?.suid,
            active: true,
            dateEpoch: getDateAsCustomEpoch(),
            networkInfo: {
              ip: {encrypted: ipEncrypted, hashed: ipHashed},
              userAgent: {encrypted: userAgentEncrypted, hashed: userAgentHashed}
            }
          }
        ]
      },

      // default status on creation
      status: {
        access: [{
          level: -1, // guest tier (default)
          expirationEpoch: -1, // infinite - no expiration
          orderNumber: -1  // no-correlated order
        }],
        permissions: [{
          level: 0, // 0 is default permissions
          expirationEpoch: -1, // -1 (infinite), n (current epoch date + suspension period)
          active: true
        }]
      }
    }

    const appInviteCodeSetData = {
      _id: appInviteCodeSetUID,

      createdBy: {
        uuid
      },

      inviteCodes: [
        ...inviteCodesEncrypted.map((invCodeEncrypted, i) => ({
          codeEncrypted: invCodeEncrypted,
          codeHashed: inviteCodesHashed.at(i)
        }))
      ]
    }

    /* Updating userData object */
    res.locals.schemasData = [
      {
        type: 'user',
        data: userData
      },
      {
        type: 'appinvitecodeset',
        data: appInviteCodeSetData
      }
    ]

    /* Data returned upon request completion */
    res.locals.dataToReturn = {
      user: {
        uuid,
        recoveryCodes
      },
      appInviteCodeSet: {
        _id: appInviteCodeSetUID,
        clear: inviteCodes,
        encrypted: inviteCodesEncrypted,
        hashed: inviteCodesHashed
      }
    }
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to communicate to Crypto during user formatUserData.', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Failed to communicate to crypto node while preparing user data.',
          process: process.pid
        }
      }
    })
  }

  return next()
}

/**
 * Validates that content data structure is complete
 *
 * Ensures that all required fields are present in the content creation request body.
 * Validates the structure of content, preferences, and other content fields. Only validates
 * when context is 'content'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'content' for validation)
 * @param {Object} req.body.content - Content data object to validate
 *
 * @returns {void} Calls next() if data is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields in content data
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.content
 * - Writes to: res.locals.contentData (if valid)
 */
export function preventMalformedContentData(req,res,next) {
  const { context=undefined } = req.headers

  if(context !== 'content')
    return next()

  let {
    content: contentPayload={
      content: {
        text: {
          title: undefined,
          description: undefined
        },
        media: {
          icon: { cdnPath: undefined },
          colors: { primaryColorHex: undefined }
        }
      },

      preferences: {
        accessLevel: undefined,
        language: undefined,
        visibility: undefined,
        mode: undefined,

        capacity: {
          max: undefined,
          overflow: undefined
        },

        chat: {
          access: undefined,
          mode: undefined,
          slowSeconds: undefined,
          followerAgeHours: undefined
        },

        safety: {
          isNSFW: undefined,
          automodLevel: undefined,
          linkPolicy: undefined
        },

        monetization: {
          tips: { enabled: undefined },
          memberships: { enabled: undefined },
          payPerView: { enabled: undefined, cost: undefined },
          isSponsored: undefined
        },

        vod: {
          enable: undefined,
          who: undefined
        }
      }
    }
  } = req.body

  // handle request errors
  const errors = [...findUndefinedEntriesInObject(contentPayload)]
  if (errors.length > 0) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', `${context} data is malformed.`, { pid: process.pid, err: errors })

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: `${context} data is malformed.`,
          pid: process.pid
        },
        err: errors
      }
    })
  }

  // continue
  res.locals.contentData = contentPayload
  return next()
}

/**
 * Formats and encrypts content data for database storage
 *
 * Formats content data from res.locals.contentData into the MongoDB document structure.
 * Generates invite codes and snowflake ID if not provided. Encrypts invite codes via
 * the Crypto node. Only processes when context is 'content'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'content' for processing)
 *
 * @param {Object} res.locals.contentData - Content data from preventMalformedContentData
 * @param {Object} res.locals.authTokenContents - Auth token contents (for suid)
 *
 * @returns {void} Calls next() after formatting, or sends 500 error if Crypto communication fails
 *
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.contentData, res.locals.authTokenContents, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST requests to: Crypto node (generate, encrypt endpoints)
 * - Writes to: res.locals.schemasData (formatted content data)
 * - Writes to: res.locals.dataToReturn (invite codes and snowflake ID)
 */
export async function formatContentData(req,res,next){
  const { context=undefined } = req.headers
  if(context !== 'content')
    return next()

  let {
    _id=undefined,
    meta=undefined,
    content={
      text: undefined,
      media: undefined
    },
    preferences=undefined,
    status=undefined
  } = res.locals.contentData

  /* Generate Access (Invite) Keys */
  let inviteCodes = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate',
    { amount: 1 },
    { headers: { context: 'access-keys', 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': res?.locals?.correlationId }}
  )
  inviteCodes = inviteCodes.data['PubSub Response']?.payload

  /* Generate Snowflake ID */
  if (_id === undefined) {
    let snowflakeID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate',
      undefined, {
        headers: {
          context: 'snowflake',
          'ms-secure-key': process.env.API_MS_SECURE_KEY,
          'x-request-id': res?.locals?.correlationId
        }})
    snowflakeID = snowflakeID.data['PubSub Response']?.payload.snowflake
    _id = snowflakeID
  }

  res.locals.dataToReturn = {
    inviteCodes,
    snowflakeID: _id
  }

  /* AES Encrypted Fields */
  const inviteCodesEncryptedResults = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt',
    { array: [ ...inviteCodes ] },
    { headers: { context: 'aes', 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': res?.locals?.correlationId }}
  )
  const inviteCodesEncrypted = inviteCodesEncryptedResults?.data['PubSub Response']?.payload

  const contentData = {
    _id,

    meta,

    content,

    preferences: [{
      ...preferences,

      meta: {
        active: true,
        suid: res.locals?.authTokenContents?.suid,
      }
    }],

    status: {
      access: [{
        level: status?.access
      }],
      permissions: [{
        level: 0,
        expirationEpoch: -1 // infinite
      }]
    },

    secured: {
      inviteCode: { encrypted: inviteCodesEncrypted?.at(0) }
    }
  }

  res.locals.schemasData = [{
    type: 'content',
    data: contentData
  }]

  return next()
}

/**
 * Validates that report data structure is complete
 *
 * Ensures that all required fields are present in the report creation request body.
 * Validates the structure of meta (enactor) and content (context, id, reasonKeys) fields.
 * Only validates when context is 'report'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'report' for validation)
 * @param {Object} req.body.report - Report data object to validate
 *
 * @returns {void} Calls next() if data is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields in report data
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.report
 * - Writes to: res.locals.reportData (if valid)
 */
export function preventMalformedReportData(req,res,next) {
  const { context=undefined } = req.headers

  if(context !== 'report')
    return next()

  let {
    report={
      meta: {
        enactor: {
          uuid: undefined,
          suid: undefined
        }
      },
      content: {
        context: undefined,
        id: undefined,

        reasonKeys: [],
        otherMessage: undefined // (optional)
      }
    }
  } = req.body

  // handle request errors
  const errors = [...findUndefinedEntriesInObject(report)]
  if (errors.length > 0) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', `${context} data is malformed.`, { pid: process.pid, err: errors })

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: `${context} data is malformed.`,
          pid: process.pid
        },
        err: errors
      }
    })
  }

  // continue processing
  res.locals.reportData = report
  return next()
}

/**
 * Validates that suggestion data structure is complete
 *
 * Ensures that all required fields are present in the suggestion creation request body.
 * Validates the structure of meta (enactor) and content (suggestion) fields. Only validates
 * when context is 'suggestion'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'suggestion' for validation)
 * @param {Object} req.body.suggestion - Suggestion data object to validate
 *
 * @returns {void} Calls next() if data is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields in suggestion data
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.suggestion
 * - Writes to: res.locals.suggestionData (if valid)
 */
export function preventMalformedSuggestionData(req,res,next) {
  const { context=undefined } = req.headers

  if(context !== 'suggestion')
    return next()

  let {
    suggestion={
      meta: {
        enactor: {
          uuid: undefined,
          suid: undefined
        }
      },
      content: {
        suggestion: undefined
      }
    }
  } = req.body

  // handle request errors
  const errors = [...findUndefinedEntriesInObject(suggestion)]
  if (errors.length > 0) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', `${context} data is malformed.`, { pid: process.pid, err: errors })

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: `${context} data is malformed.`,
          pid: process.pid
        },
        err: errors
      }
    })
  }

  // continue processing
  res.locals.suggestionData = suggestion
  return next()
}

/**
 * Validates that app invite code set data structure is complete
 *
 * Ensures that all required fields are present in the app invite code set creation request body.
 * Validates the structure of createdBy (uuid, suid) and invite codes (encrypted, hashed) fields.
 * Only validates when context is 'appinvitecodeset'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'appinvitecodeset' for validation)
 * @param {Object} req.body.aic - App invite code set data object to validate
 *
 * @returns {void} Calls next() if data is valid, or sends 400 error
 *
 * @throws {400} Bad Request - Missing required fields in app invite code set data
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.aic
 * - Writes to: res.locals.appInviteCodeSetData (if valid)
 */
export function preventMalformedAppInviteCodeSetData(req,res,next) {
  const { context=undefined } = req.headers

  if (context !== 'appinvitecodeset')
    return next()

  let {
    aic={
      createdBy: {
        uuid: undefined,
        suid: undefined
      },
      inviteCodesEncrypted: undefined,
      inviteCodesHashed: undefined
    }
  } = req.body

  // handle request errors
  const errors = [...findUndefinedEntriesInObject(aic)]
  if (errors.length > 0) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', `${context} data is malformed.`, { pid: process.pid, err: errors })

    return res.status(400).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 400,
          message: `${context} data is malformed.`,
          pid: process.pid
        },
        err: errors
      }
    })
  }

  // continue
  res.locals.appInviteCodeSetData = aic
  return next()
}

/**
 * Formats report data for database storage
 *
 * Formats report data from res.locals.reportData into the MongoDB document structure.
 * Generates a snowflake ID for the report and initializes the actions array with 'open' status.
 * Only processes when context is 'report'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'report' for processing)
 *
 * @param {Object} res.locals.reportData - Report data from preventMalformedReportData
 *
 * @returns {void} Calls next() after formatting, or sends 500 error if Crypto communication fails
 *
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.reportData, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: Crypto node /api/v1/crypto/generate (snowflake)
 * - Writes to: res.locals.schemasData (formatted report data)
 * - Writes to: res.locals.dataToReturn (snowflake ID)
 */
export async function formatReportData(req,res,next){
  const { context } = req.headers
  if(context !== 'report')
    return next()

  const { content } = res.locals.reportData

  /* Generate Snowflake ID */
  let snowflakeID
  try {
    snowflakeID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate',
      undefined, {
        headers: {
          context: 'snowflake',
          'ms-secure-key': process.env.API_MS_SECURE_KEY,
          'x-request-id': res?.locals?.correlationId
        }})
    snowflakeID = snowflakeID?.data['PubSub Response']?.payload.snowflake
  } catch(err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to communicate to Crypto.', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Failed to communicate to crypto node.',
          process: process.pid
        }
      }
    })
  }

  res.locals.dataToReturn = { snowflakeID }

  const reportData = {
    _id: snowflakeID,

    meta: {
      enactor: {
        uuid: res?.locals?.reportData?.meta?.enactor?.uuid,
        suid: res?.locals?.reportData?.meta?.enactor?.suid
      }
    },

    content,

    actions: [{
      status: 'open',
      reasonKey: 'init'
    }]
  }

  res.locals.schemasData = [{
    type: 'report',
    data: reportData
  }]

  return next()
}

/**
 * Formats suggestion data for database storage
 *
 * Formats suggestion data from res.locals.suggestionData into the MongoDB document structure.
 * Generates a snowflake ID for the suggestion and initializes the actions array with 'open' status.
 * Only processes when context is 'suggestion'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'suggestion' for processing)
 *
 * @param {Object} res.locals.suggestionData - Suggestion data from preventMalformedSuggestionData
 *
 * @returns {void} Calls next() after formatting, or sends 500 error if Crypto communication fails
 *
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.suggestionData, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: Crypto node /api/v1/crypto/generate (snowflake)
 * - Writes to: res.locals.schemasData (formatted suggestion data)
 * - Writes to: res.locals.dataToReturn (snowflake ID)
 */
export async function formatSuggestionData(req,res,next){
  const { context } = req.headers

  if(context !== 'suggestion')
    return next()

  const { content } = res.locals.suggestionData

  /* Generate Snowflake ID for Document */
  let snowflakeID
  try {
    snowflakeID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate',
      undefined, {
        headers: {
          context: 'snowflake',
          'ms-secure-key': process.env.API_MS_SECURE_KEY,
          'x-request-id': res?.locals?.correlationId
        }})
    snowflakeID = snowflakeID?.data['PubSub Response']?.payload.snowflake
  } catch(err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to communicate to Crypto.', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Failed to communicate to crypto node.',
          process: process.pid
        }
      }
    })
  }

  res.locals.dataToReturn = { snowflakeID }

  const suggestionData = {
    _id: snowflakeID,

    meta: {
      enactor: {
        uuid: res?.locals?.suggestionData?.meta?.enactor?.uuid,
        suid: res?.locals?.suggestionData?.meta?.enactor?.suid
      }
    },

    content,

    actions: [{
      status: 'open',
      reasonKey: 'init'
    }]
  }

  res.locals.schemasData = [{
    type: 'suggestion',
    data: suggestionData
  }]

  return next()
}

/**
 * Formats app invite code set data for database storage
 *
 * Formats app invite code set data from res.locals.appInviteCodeSetData into the MongoDB
 * document structure. Generates a snowflake ID and maps encrypted/hashed invite codes.
 * Only processes when context is 'appinvitecodeset'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'appinvitecodeset' for processing)
 *
 * @param {Object} res.locals.appInviteCodeSetData - App invite code set data from preventMalformedAppInviteCodeSetData
 *
 * @returns {void} Calls next() after formatting, or sends 500 error if Crypto communication fails
 *
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, res.locals.appInviteCodeSetData, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: Crypto node /api/v1/crypto/generate (snowflake)
 * - Writes to: res.locals.schemasData (formatted app invite code set data)
 * - Writes to: res.locals.dataToReturn (snowflake ID)
 */
export async function formatAppInviteCodeSetData(req,res,next)
{
  const { context } = req.headers

  if (context !== 'appinvitecodeset')
    return next()

  const { createdBy, inviteCodesEncrypted, inviteCodesHashed } = res.locals.appInviteCodeSetData
  const { uuid, suid } = createdBy

  /* Generate Snowflake ID for Document */
  let snowflakeID
  try {
    snowflakeID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', undefined, { headers: { context: 'snowflake', 'ms-secure-key': process.env.API_MS_SECURE_KEY, 'x-request-id': res?.locals?.correlationId }})
    snowflakeID = snowflakeID?.data['PubSub Response']?.payload.snowflake
  } catch(err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to communicate to Crypto.', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Failed to communicate to crypto node.',
          process: process.pid
        }
      }
    })
  }

  res.locals.dataToReturn = { snowflakeID }

  const aicData = {
    _id: snowflakeID,

    createdBy: {
      uuid,
      suid
    },

    inviteCodes: inviteCodesEncrypted?.map((enc, i) => ({
      codeEncrypted: enc,                 // aes
      codeHashed: inviteCodesHashed?.at(i) // sha-256
    }))
  }

  res.locals.schemasData = [{
    type: 'appinvitecodeset',
    data: aicData
  }]

  return next()
}


/**
 * Confirms user credentials for login
 *
 * Endpoint: POST /api/v1/mdbin/access (context: 'login')
 *
 * Verifies user login credentials (email and password) by:
 * 1. Hashing the email and querying MongoDB for the user
 * 2. Verifying the password against the stored bcrypt hash via Crypto node
 * 3. Checking if the user is suspended
 *
 * Returns the user ID and permissions if credentials are valid. Only processes when
 * context is 'login'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'login' for processing)
 * @param {Object} req.body.data - Login credentials
 * @param {string} req.body.data.email - User email address
 * @param {string} req.body.data.password - User password
 *
 * @returns {void} Sends HTTP response with user ID and permissions, or error
 *
 * @throws {200} Success - Credentials verified, returns userId and permissions
 * @throws {400} Bad Request - User not found or MongoDB query failed
 * @throws {401} Unauthorized - Invalid credentials or user is suspended
 * @throws {500} Internal Server Error - Failed to communicate with Crypto node
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.data, process.env (API_MS_SECURE_KEY)
 * - Makes HTTP POST requests to: Crypto node (encrypt, decrypt endpoints)
 * - Queries: MongoDB (finds user by email hash)
 *
 * @example
 * POST /api/v1/mdbin/access
 * Headers: { context: 'login' }
 * Body: { data: { email: "user@example.com", password: "Password123!" } }
 * Response (200): { "PubSub Response": { header: {...}, payload: { userId: "123...", permissions: [...] } } }
 */
export async function handleConfirmCredentialsViaMdbIn(req,res,next) {
  const { context } = req.headers
  if(context !== 'login')
    return next()

  const {
    data= {
      email: undefined,
      password: undefined
    }
  } = req.body

  // Useful encryption wrappers
  const encryptString = async ({str: strToEncrypt, encType='sha256'}) => {
    const REQ_URI = CRYPTO_COMPOSED_URI + '/api/v1/crypto/encrypt'
    const REQ_BODY = { array: [strToEncrypt] }
    const REQ_HDR = {
      headers: {
        context: encType,
        'ms-secure-key': process.env.API_MS_SECURE_KEY,
        'x-request-id': res?.locals?.correlationId
      }
    }
    let result = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
    const [encryptedResults] = result?.data['PubSub Response']?.payload

    return encryptedResults
  }

  /* Step 1: Encrypt email for reference */
  try {
    const emailNorm = (data?.email || '').toString().trim().toLowerCase()
    // Perform encryption
    const emailEncrypted = await encryptString({ str: emailNorm, encType: 'sha256' })

    User
      .aggregate([
        /* Adding only necessary fields */
        { $addFields: { email: "$secured.credentials.email" }},
        { $addFields: { permissions: "$status.permissions" }},
        { $addFields: { latestSession: { $last: "$secured.sessions"} }},
        { $addFields: { latestPassword: { $last: "$secured.credentials.password" }}},
        /* Removing remainder objects */
        { $unset: ['identifier', 'media', 'status', 'peers', 'secured'] },
        /* Matching against the latest email hash */
        { $match: { "email.content.hashed": emailEncrypted } }
      ])
      .exec()
      .then(async mdbData => {
        /* Affirm existence of document */
        if (mdbData === undefined || mdbData.length === 0)
          return res.status(400).send({
            "PubSub Response": {
              header: {
                status: 'Error',
                code: 400,
                message: 'MongoDB failed the query operation.',
                process: process.pid
              }
            }
          })

        let {
          _id= undefined,
          permissions = undefined,
          latestPassword = undefined
        } = mdbData[0]

        /* STEP 1: CREDENTIALS CHECK */
        const pass = data?.password
        const docPass = latestPassword?.content?.hashed
        const REQ_BODY = { array: [pass, docPass] }
        const REQ_HDR = {
          headers: {
            context: 'bcrypt',
            'ms-secure-key': process.env.API_MS_SECURE_KEY,
            'x-request-id': res?.locals?.correlationId
          }
        }
        // Not actually decrypting - verifying
        const verifiedDecryptedResults = await axios.post(
          CRYPTO_COMPOSED_URI + '/api/v1/crypto/decrypt',
          REQ_BODY,
          REQ_HDR)
        const [verified] = verifiedDecryptedResults?.data['PubSub Response']?.payload

        if (!verified)
          return res.status(401).send({
            "PubSub Response": {
              header: {
                status: 'Error',
                code: 401,
                message: 'Invalid credentials provided.',
                process: process.pid
              }
            }
          })

        /* STEP 2: SUSPENSION CHECK */
        const suspended = handleUserSuspensionCheck(permissions)
        if (suspended)
          return res.status(401).send({
            "PubSub Response": {
              header: {
                status: 'Error',
                code: 401,
                message: 'User account is suspended.',
                process: process.pid
              }
            }
          })

        // Ensuring UUID is of type string
        if (typeof _id === 'object')
        { _id = new Long(_id?.low, _id?.high, _id?.unsigned).toString() }

        // Return success with user ID for Core to handle session creation
        return res.status(200).send({
          "PubSub Response": {
            header: {
              status: 'Success',
              code: 200,
              message: 'Credentials verified successfully.',
              process: process.pid
            },
            payload: {
              userId: _id,
              permissions: permissions
            }
          }
        })
      })
      .catch(_err => {
        return res.status(500).send({
          "PubSub Response": {
            header: {
              status: 'Error',
              code: 500,
              message: 'Something went wrong. Please try again later.',
              process: process.pid
            }
          }
        })
      })
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Something went wrong when processing login request...', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(500).send({
      "PubSub Response": {
        header: {
          code: 500,
          status: 'Error',
          message: 'Something went wrong when processing login request...',
          pid: process.pid
        }
      }
    })
  }

}

/**
 * Processes user deletion requests
 *
 * Endpoint: POST /api/v1/mdbin/access (context: 'delete')
 *
 * Processes user account deletion requests. Currently a stub that immediately
 * calls next(). Implementation pending.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @returns {void} Calls next() immediately
 *
 * @todo Implement user deletion logic
 */
export function deletionProcessing(req,res,next) {
  return next()
}

/**
 * Checks if a user exists in the database
 *
 * Endpoint: POST /api/v1/mdbin/access (context: 'check')
 *
 * Checks if a user with the provided email exists in MongoDB. Hashes the email and
 * queries the database. Only processes when context is 'check'.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 *
 * @param {string} req.headers.context - Request context (must be 'check' for processing)
 * @param {Object} req.body.data - Check data
 * @param {string} req.body.data.email - Email address to check
 *
 * @returns {void} Sends HTTP response indicating if user exists, or error
 *
 * @throws {200} Success - User exists in MongoDB
 * @throws {400} Bad Request - User not found
 *
 * @sideeffects
 * - Reads from: req.headers.context, req.body.data.email
 * - Queries: MongoDB (finds user by email hash)
 */
export function checkProcessing(req,res,next) {
  const { context } = req.headers
  if(context !== 'check')
    return next()

  const {
    data={
      email: undefined,
      password: undefined
    }
  } = req.body

  const emailNorm = (data?.email || '').toString().trim().toLowerCase()
  const emailHash = encryptWithSha256(emailNorm)

  User
    .aggregate([
      /* Adding only necessary fields */
      { $addFields: { email: "$secured.credentials.email"}},
      /* Removing remainder objects */
      { $unset: ['identifier', 'media', 'status', 'peers', 'secured'] },
      /* Matching against the latest email hash */
      { $match: { "email.content.hashed": emailHash } }
    ])
    .exec()
    .then(mdbData => {

      /* Throw if no user found */
      if (mdbData.length === 0) { throw new Error('User not found') }

      return res.status(200).send({
        "PubSub Response": {
          header: {
            status: 'Success',
            code: 200,
            message: 'User exists in the MongoDB.',
            process: process.pid
          }
        }
      })

    })
    .catch(() => {
      return res.status(400).send({
        "PubSub Response": {
          header: {
            status: 'Error',
            code: 400,
            message: 'Failed to locate the queried document...',
            process: process.pid
          }
        }
      })
    })
}

/**
 * Handles bulk MongoDB update operations within a transaction
 *
 * Endpoint: POST /api/v1/mdbin/update-bulk
 *
 * Performs bulk write operations (updateOne, updateMany, replaceOne, insertOne, deleteOne)
 * across multiple MongoDB models within a single ACID transaction. Operations are grouped
 * by model and executed in batches for efficiency. All operations succeed or all fail.
 *
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 *
 * @param {Array<Object>} req.body.ops - Array of bulk operation objects
 * @param {string} req.body.ops[].model - Model name ('User', 'Content', 'Report', 'Suggestion', 'AppInviteCodeSet', 'WatchSeconds')
 * @param {string} req.body.ops[].op - Operation type ('updateOne', 'updateMany', 'replaceOne', 'insertOne', 'deleteOne')
 * @param {Object} [req.body.ops[].filter] - MongoDB filter query (for update/replace/delete)
 * @param {Object} [req.body.ops[].update] - Update document (for update operations)
 * @param {Object} [req.body.ops[].replacement] - Replacement document (for replaceOne)
 * @param {Object} [req.body.ops[].document] - Document to insert (for insertOne)
 * @param {Object} [req.body.ops[].options] - Operation options (upsert, arrayFilters, etc.)
 *
 * @returns {void} Sends HTTP response with operation results, or error
 *
 * @throws {200} Success - All operations completed successfully, returns summary by model
 * @throws {400} Bad Request - Invalid operations or validation failed
 *
 * @sideeffects
 * - Reads from: req.body.ops
 * - Writes to: MongoDB (performs bulk write operations within transaction)
 *
 * @example
 * POST /api/v1/mdbin/update-bulk
 * Body: { ops: [{ model: 'User', op: 'updateOne', filter: { _id: "123" }, update: { $set: {...} } }, ...] }
 * Response (200): { "PubSub Response": { header: {...}, data: { User: { inserted: 0, matched: 1, modified: 1, ... } } } }
 */
export async function handleUpdateBulk(req, res) {
  // txn opts kept as a named object (not inlined)
  const transactionOptions = {
    readPreference: 'primary',
    readConcern: { level: 'snapshot' },
    writeConcern: { w: 'majority' }
  }

  // helpers live INSIDE this function (your rule)
  const MODEL_MAP = { User, Content, Report, Suggestion, AppInviteCodeSet, WatchSeconds, ChatMessageEvent, DmMessageEvent, DmRequest, SignalBundle, Engagement, Following }
  const ALLOWED = new Set(['updateOne','updateMany','replaceOne','insertOne','deleteOne'])

  const toBulkWrite = (o) => {
    switch (o.op) {
    case 'updateOne':  return { updateOne:  { filter: o.filter ?? {}, update: o.update, upsert: !!o.options?.upsert, arrayFilters: o.options?.arrayFilters } }
    case 'updateMany': return { updateMany: { filter: o.filter ?? {}, update: o.update, upsert: !!o.options?.upsert, arrayFilters: o.options?.arrayFilters } }
    case 'replaceOne': return { replaceOne: { filter: o.filter ?? {}, replacement: o.replacement, upsert: !!o.options?.upsert } }
    case 'insertOne':  return { insertOne:  { document: o.document } }
    case 'deleteOne':  return { deleteOne:  { filter: o.filter ?? {} } }
    default: throw new Error(`unsupported op: ${o.op}`)
    }
  }

  const summarize = (r) => ({
    inserted: r.insertedCount ?? 0,
    matched:  r.matchedCount  ?? 0,
    modified: r.modifiedCount ?? 0,
    upserted: r.upsertedCount ?? 0,
    deleted:  r.deletedCount  ?? 0
  })

  const validateOps = (ops) => {
    if (!Array.isArray(ops) || !ops.length) throw new Error('no ops provided')
    for (const o of ops) {
      if (!o?.model || !MODEL_MAP[o.model]) throw new Error(`unknown model ${o?.model}`)
      if (!ALLOWED.has(o?.op)) throw new Error(`unsupported op ${o?.op}`)
    }
  }

  const ops = req.body?.ops
  try {
    validateOps(ops)

    const session = await mongoose.startSession()
    let results = {}

    try {
      await session.withTransaction(async () => {
        // bucket by model → fewer round trips
        const buckets = new Map()
        for (const o of ops) {
          const M = MODEL_MAP[o.model]
          if (!buckets.has(M)) buckets.set(M, [])
          buckets.get(M).push(toBulkWrite(o))
        }
        for (const [Model, bulkOps] of buckets) {
          const r = await Model.bulkWrite(bulkOps, { session, ordered: true })
          results[Model.modelName] = summarize(r)
        }
      }, transactionOptions)
    } finally {
      await session.endSession()
    }

    LogInfo(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Successfully completed bulk-update operation.', {
      'x-request-id': res?.locals?.correlationId,
      data: results
    })
    return res.status(200).send({
      'PubSub Response': {
        header: {
          code:    200,
          status:  'Success',
          message: 'Successfully completed bulk-update operation.'
        },
        data: results
      }
    })
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to complete bulk-update operation.', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code:    400,
          status:  'Error',
          message: 'Failed to complete bulk-update operation.'
        },
        err
      }
    })
  }
}

export async function handleEnqueueMessageEvent(req, res) {
  const eventName = String(req.body?.eventName || '')
  const payload = req.body?.payload

  if (!eventName || !resolveMessageStream(eventName)) {
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Durable message event is unsupported.'
        }
      }
    })
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Durable message event payload is invalid.'
        }
      }
    })
  }

  try {
    const streamId = await MESSAGE_INGRESS_STREAM.append(eventName, payload)
    return res.status(200).send({
      'PubSub Response': {
        header: {
          code: 200,
          status: 'Success',
          message: 'Durable message event queued.'
        },
        data: {
          streamId
        }
      }
    })
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to queue durable message event.', {
      'x-request-id': res?.locals?.correlationId,
      eventName,
      error: err?.message || String(err)
    })
    return res.status(503).send({
      'PubSub Response': {
        header: {
          code: 503,
          status: 'Error',
          message: 'Failed to queue durable message event.'
        },
        err: err?.message || String(err)
      }
    })
  }
}

export async function handleRecoverMessageState(req, res) {
  const limit = Math.min(Math.max(Number(req.body?.limit || 250), 1), 1000)

  const okResponse = (data) => res.status(200).send({
    'PubSub Response': {
      header: {
        code: 200,
        status: 'Success',
        message: 'Successfully recovered durable message state.'
      },
      data
    }
  })

  try {
    const [chatEvents, dmEvents, dmRequests, signalBundles] = await Promise.all([
      ChatMessageEvent.find({})
        .sort({ createdEpoch: -1 })
        .limit(limit * 20)
        .lean(),
      DmMessageEvent.find({})
        .sort({ createdEpoch: -1 })
        .limit(limit * 20)
        .lean(),
      DmRequest.find({ status: 'pending' })
        .sort({ updatedEpoch: -1 })
        .limit(limit * 20)
        .lean(),
      SignalBundle.find({})
        .sort({ updatedEpoch: -1 })
        .limit(limit * 20)
        .lean()
    ])

    return okResponse({
      chatEvents: chatEvents.reverse(),
      dmEvents: dmEvents.reverse(),
      dmRequests: dmRequests.reverse(),
      signalBundles
    })
  } catch (err) {
    LogErr(process.env.API_META_NAME || 'MdbIn', 'middleware.js', 'Failed to recover durable message state.', {
      'x-request-id': res?.locals?.correlationId,
      error: err?.message || String(err)
    })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          code: 500,
          status: 'Error',
          message: 'Failed to recover durable message state.'
        },
        err: err?.message || String(err)
      }
    })
  }
}
