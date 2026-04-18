// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import {
  getDateAndTimeAsString,
} from './global.middleware.js'
import { LogInfo, LogErr, LogDebug } from './ps_modules/LogMessage_t.js'
import flakeID   from 'flake-idgen'
import intFormat from 'biguint-format'
import os        from 'os'
import jwt       from 'jsonwebtoken'
import * as crypto from 'crypto'
import AES from 'crypto-js/aes.js'
import Utf8 from 'crypto-js/enc-utf8.js'
import bcrypt from 'bcrypt'
import PubSubClock_t from './ps_modules/PubSubClock_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'

/* Create Flake ID instance */
let snowflakeCounter = 0
const flake = new flakeID({
  epoch:   process.env.API_META_EPOCH,
  counter: snowflakeCounter
})

async function handleSnowflakeGen(){
  /* Handle Snowflake Counter */
  snowflakeCounter++
  snowflakeCounter %= 4096

  /* Generate Snowflake with Counter */
  const snowflakeAsBuffer = await flake.next()
  const snowflakeAsInt = await intFormat(snowflakeAsBuffer, 'dec')

  return snowflakeAsInt
}

/**
 * Crypto middleware functions for encryption, decryption, and token generation
 * 
 * This module provides middleware functions for the Crypto node, handling JWT generation,
 * encryption/decryption (AES, SHA-256, bcrypt), snowflake ID generation, and access key
 * generation. The Crypto node serves as the central cryptographic service for all PubSub
 * microservices.
 * 
 * @module crypto/middleware
 */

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
 */
function handleCheck(focalPoint, permittedContent, typeOfCheck, res, next) {
  let check = permittedContent.filter(type => type === focalPoint).length > 0

  if(check)
    return next()

  res.status(400).send({
    'PubSub Response': {
      header: {
        status:  400,
        message: `Request config \'${typeOfCheck}\' is invalid.`,
        worker:  process.pid
      }
    }
  })
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function getCryptoLimits(context) {
  if (context === 'bcrypt') {
    return {
      maxItems: parsePositiveInt(process.env.API_CRYPTO_BCRYPT_MAX_ARRAY_ITEMS, 4),
      maxItemChars: parsePositiveInt(process.env.API_CRYPTO_BCRYPT_MAX_ITEM_CHARS, 256)
    }
  }

  return {
    maxItems: parsePositiveInt(process.env.API_CRYPTO_MAX_ARRAY_ITEMS, 100),
    maxItemChars: parsePositiveInt(process.env.API_CRYPTO_MAX_ITEM_CHARS, 4096)
  }
}

/**
 * Promise-based wrapper for JWT verification
 * 
 * Wraps the jsonwebtoken library's verify function in a Promise for async/await usage.
 * Verifies a JWT token using the API_JWT_SECRET from environment variables.
 * 
 * @param {string} token - JWT token to verify
 * @param {Object} [options={}] - JWT verification options
 * 
 * @returns {Promise<Object>} Resolves with decoded token contents, rejects on error
 * 
 * @sideeffects
 * - Reads from: process.env.API_JWT_SECRET
 */
function jwtVerify(token, options={}) {
  return new Promise((resolve, reject) => {
    jwt.verify(token, process.env.API_JWT_SECRET, {
      ...options,
      algorithms: ['HS256'] // Explicitly require HS256 to prevent algorithm confusion attacks
    }, (err, contents) => err ? reject(err) : resolve(contents))
  })
}

/**
 * Generates a snowflake ID (unique identifier)
 * 
 * Endpoint: POST /api/v1/crypto/generate (context: 'snowflake')
 * 
 * Generates a unique snowflake ID using the flake-idgen library. Snowflake IDs are
 * 64-bit integers that include timestamp, machine ID, and sequence number components.
 * Used for generating unique identifiers across the PubSub system.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'snowflake')
 * 
 * @returns {void} Sends HTTP response with generated snowflake ID, or calls next() if context doesn't match
 * 
 * @throws {200} Success - Returns generated snowflake ID
 * 
 * @sideeffects
 * - Reads from: req.headers.context, process.env.API_META_EPOCH
 * - Modifies: snowflakeCounter (internal counter)
 * 
 * @example
 * POST /api/v1/crypto/generate
 * Headers: { context: 'snowflake' }
 * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, payload: { snowflake: "1234567890123456789" } } }
 */
export async function generateSnowflakeID(req, res, next) {
  const context = req.headers['context']
  if (context !== 'snowflake')
    return next()

  const genSnowflake = await handleSnowflakeGen()
  return res.status(200).send({
    "PubSub Response": {
      header: {
        status:  'Success',
        code:    200,
        message: 'Snowflake generated.',
        pid:     process.pid
      },
      payload: {
        snowflake: genSnowflake
      }
    }
  })
}

/**
 * Generates access keys (random hex strings)
 * 
 * Endpoint: POST /api/v1/crypto/generate (context: 'access-keys')
 * 
 * Generates one or more access keys, each consisting of random hex segments joined by
 * hyphens. Used for generating unique access codes (e.g., gift codes, invite codes).
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'access-keys')
 * @param {number} [req.body.amount=4] - Number of access keys to generate (1-8)
 * @param {number} [req.body.bytes=4] - Number of bytes per segment (1-8)
 * @param {number} [req.body.parts=2] - Number of segments per key (1-8)
 * 
 * @returns {void} Sends HTTP response with generated access keys, or calls next() if context doesn't match
 * 
 * @throws {200} Success - Returns array of generated access keys
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.amount, req.body.bytes, req.body.parts
 * 
 * @example
 * POST /api/v1/crypto/generate
 * Headers: { context: 'access-keys' }
 * Body: { amount: 4, bytes: 4, parts: 2 }
 * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, payload: ["A1B2-C3D4", "E5F6-G7H8", ...] } }
 */
export async function generateAccessKeys(req, res, next) {
  const context = req.headers['context']
  if (context !== 'access-keys')
    return next()

  const accessKeys = []
  const maxAmount = parsePositiveInt(process.env.API_CRYPTO_ACCESS_KEYS_MAX_AMOUNT, 100)
  const amountOfKeys = Math.max(1, Math.min(maxAmount, parsePositiveInt(req.body?.amount, 4)))
  const bytes = /^[1-8]$/.test(req.body?.bytes) ? req.body?.bytes : 4
  const parts = /^[1-8]$/.test(req.body?.parts) ? req.body?.parts : 2
  for (let i = 0; i < amountOfKeys; i++) {
    const segs = []
    for (let p = 0; p < parts; p++) {
      segs.push(crypto.randomBytes(bytes).toString('hex').toUpperCase())
    }
    accessKeys.push(segs.join('-'))
  }

  return res.status(200).send({
    "PubSub Response": {
      header: {
        status:  'Success',
        code:    200,
        message: 'Access keys generated.',
        pid:     process.pid
      },
      payload: accessKeys
    }
  })
}

/**
 * Validates that the context header is valid for generation operations
 * 
 * Ensures that the 'context' header is one of the permitted values: 'jwts', 'snowflake',
 * 'access-keys', or 'secret'. Used for the /api/v1/crypto/generate endpoint.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Context value to validate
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
    permittedContent = ['jwts','snowflake','access-keys','secret']
  handleCheck(context, permittedContent, 'content type', res, next)
}

/**
 * Validates that the context header is valid for encryption operations
 * 
 * Ensures that the 'context' header is one of the permitted encryption types: 'aes',
 * 'bcrypt', or 'sha256'. Used for the /api/v1/crypto/encrypt endpoint.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Encryption context to validate
 * 
 * @returns {void} Calls next() if context is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid encryption context type
 * 
 * @sideeffects
 * - Reads from: req.headers.context
 */
export function preventInvalidEncryptionContextType(req,res,next) {
  let { context=undefined } = req.headers,
    permittedContent = ['aes','bcrypt','sha256']
  handleCheck(context, permittedContent, 'encryption type', res, next)
}

/**
 * Validates that the context header is valid for decryption operations
 * 
 * Ensures that the 'context' header is one of the permitted decryption types: 'aes',
 * 'bcrypt', or 'jwts'. Used for the /api/v1/crypto/decrypt endpoint.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Decryption context to validate
 * 
 * @returns {void} Calls next() if context is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid decryption context type
 * 
 * @sideeffects
 * - Reads from: req.headers.context
 */
export function preventInvalidDecryptionContextType(req,res,next) {
  let { context=undefined } = req.headers,
    permittedContent = ['aes','bcrypt','jwts']
  handleCheck(context, permittedContent, 'decryption type', res, next)
}

/**
 * Validates JWT generation request data
 * 
 * Ensures that the request body contains valid JWT generation configuration when
 * context is 'jwts'. Validates that typesRequested contains at least one of 'sjwt'
 * or 'ajwt' (Session JWT or Access JWT).
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'jwts' for validation)
 * @param {Object} req.body.typesRequested - Object specifying which JWT types to generate
 * @param {boolean} [req.body.typesRequested.sjwt] - Whether to generate Session JWT
 * @param {boolean} [req.body.typesRequested.ajwt] - Whether to generate Access JWT
 * 
 * @returns {void} Calls next() if data is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Missing body or token type specification
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.typesRequested
 * - Logs detailed error diagnostics if validation fails
 */
export function preventInvalidJWTData(req,res,next) {
  let { context=undefined } = req.headers
  if (context !== 'jwts')
    return next()

  let invalidFields = []

  // Ensuring these fields are present
  req.body === undefined && invalidFields.push('Missing: body')
  const isTokenTypeSpecified = !!req.body?.typesRequested?.sjwt || !!req.body?.typesRequested?.ajwt
  !isTokenTypeSpecified && invalidFields.push('Missing: typesRequested.ajwt or typesRequested.sjwt')

  if(invalidFields.length === 0)
    return next()

  // Keep ERR logs small + actionable; send heavyweight diagnostics to DBG.
  LogErr(
    process.env.API_META_NAME || 'Crypto',
    'middleware.js',
    'Config is malformed.',
    { 'x-request-id': res?.locals?.correlationId, err: invalidFields }
  )
  LogDebug(
    process.env.API_META_NAME || 'Crypto',
    'middleware.js',
    'Diagnostics (malformed config).',
    {
      'x-request-id': res?.locals?.correlationId,
      diagnostics: {
        node:     process.env.API_META_NAME,
        datetime: getDateAndTimeAsString(),
        network: {
          remoteAddress: req.socket.remoteAddress       || undefined,
          xForwardedFor: req.headers['x-forwarded-for'] || undefined
        },
        os: {
          process:    process.pid,
          cpus:       os.cpus(),
          arch:       os.arch(),
          endianness: os.endianness(),
          version:    os.version(),
          memory: {
            free:  os.freemem(),
            total: os.totalmem()
          },
          priority:   os.getPriority(process.pid),
          hostname:   os.hostname(),
        }
      }
    }
  )

  res.status(400).send({
    "PubSub Response": {
      header: {
        status:  'Error',
        code:    400,
        message: 'Config is malformed.',
        pid:     process.pid
      },
      err: invalidFields
    }
  })
}

/**
 * Generates JWT tokens (Session JWT and/or Access JWT)
 * 
 * Endpoint: POST /api/v1/crypto/generate (context: 'jwts')
 * 
 * Generates one or both types of JWT tokens:
 * - Session JWT (SJWT): Long-lived token (3 days default, 30 days if extended session)
 * - Access JWT (AJWT): Short-lived token (1 hour)
 * 
 * Automatically generates UUID and SUID if not provided. Includes session batch hash
 * in token payload for session management.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'jwts')
 * @param {Object} req.body.ids - User identifiers
 * @param {string} [req.body.ids.uuid] - User UUID (generated if not provided)
 * @param {string} [req.body.ids.suid] - Session UUID (generated if not provided)
 * @param {Object} req.body.typesRequested - Which JWT types to generate
 * @param {boolean} [req.body.typesRequested.sjwt] - Generate Session JWT
 * @param {boolean} [req.body.typesRequested.ajwt] - Generate Access JWT
 * @param {string} [req.body.sessionBatchHash] - Session batch hash for session management
 * @param {Object} [req.body.flags] - Additional flags
 * @param {boolean} [req.body.flags.isExtendedSession=false] - Use 30-day expiration for SJWT
 * 
 * @returns {void} Sends HTTP response with generated tokens, or calls next() if context doesn't match
 * 
 * @throws {200} Success - Returns array of generated tokens with metadata
 * @throws {400} Bad Request - Token generation failed
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body, process.env (API_JWT_SECRET, API_META_EPOCH)
 * - Generates snowflake IDs if UUID/SUID not provided
 * 
 * @example
 * POST /api/v1/crypto/generate
 * Headers: { context: 'jwts' }
 * Body: { typesRequested: { sjwt: true, ajwt: true }, ids: { uuid: "123..." }, sessionBatchHash: "abc..." }
 * Response (200): { "PubSub Response": { header: {...}, payload: [{ type: "sjwt", token: "...", ... }, { type: "ajwt", token: "...", ... }] } }
 */
export async function generateJWTs(req,res,next) {
  const { context } = req.headers
  if (context !== 'jwts')
    return next()

  let generated_tokens = []

  const {
    ids={
      uuid: undefined,
      suid: undefined
    },
    typesRequested,
    sessionBatchHash=undefined,
    flags={ isExtendedSession: false }
  } = req.body

  // If UUID or SUID not provided - generate it.
  ids.uuid = typeof ids?.uuid !== 'undefined' ? normalizeSnowflakeId(ids?.uuid, 'string') : await handleSnowflakeGen()
  ids.suid = typeof ids?.suid !== 'undefined' ? normalizeSnowflakeId(ids?.suid, 'string') : await handleSnowflakeGen()
  // Contents will default to default user if not provided

  /* Payload of the Token */
  const payload = { ids, sessionBatchHash }

  /* Session JSON Web Token */
  if (typesRequested?.sjwt) {
    // Generating Token w/ Above Configs
    let token = jwt.sign(
      {
        type: 'sjwt',
        ...payload
      },
      process.env.API_JWT_SECRET,
      {
        expiresIn: flags?.isExtendedSession ? '30d' : '3d',
        algorithm: 'HS256'
      })

    // Projected epoch expiration
    const tempAppObj = { // TODO: Remove in the future as Crypto should be written in new approach
      meta: { name: 'Crypto' }
    }
    const pubsubClock = new PubSubClock_t(tempAppObj)
    const offsetMs = (flags?.isExtendedSession ? 30 : 3) * 24 * 60 * 60 * 1000 // days * 24 hrs * 60 minutes * 60 seconds * 1000 convert to ms
    const projectedExpirationEpoch = pubsubClock.getDateTimeAsEpoch() + offsetMs

    // Pushing token with generation details
    generated_tokens.push({
      type: 'sjwt',
      projectedExpirationEpoch,
      ...payload,
      token
    })
  }

  /* Access JSON Web Token */
  if(typesRequested?.ajwt) {
    // Generating Token w/ Above Configs
    let token = jwt.sign(
      {
        type: 'ajwt',
        ...payload
      },
      process.env.API_JWT_SECRET,
      {
        expiresIn: '1h',
        algorithm: 'HS256'
      })

    // Projected epoch expiration
    const tempAppObj = { // TODO: Remove in the future as Crypto should be written in new approach
      meta: { name: 'Crypto' }
    }
    const pubsubClock = new PubSubClock_t(tempAppObj)
    const oneHourOffsetMs = 60 * 60 * 1000 // 60 minutes * 60 seconds * 1000 convert to ms
    const projectedExpirationEpoch = pubsubClock.getDateTimeAsEpoch() + oneHourOffsetMs

    generated_tokens.push({
      type: 'ajwt',
      projectedExpirationEpoch,
      ...payload,
      token
    })
  }

  if(generated_tokens.length === 0)
  {
    LogErr(
      process.env.API_META_NAME || 'Crypto',
      'middleware.js',
      'Token generation failed!',
      { 'x-request-id': res?.locals?.correlationId }
    )
    LogDebug(
      process.env.API_META_NAME || 'Crypto',
      'middleware.js',
      'Diagnostics (token generation failed).',
      {
        'x-request-id': res?.locals?.correlationId,
        diagnostics: {
          node:     process.env.API_META_NAME,
          datetime: getDateAndTimeAsString(),
          network: {
            remoteAddress: req.socket.remoteAddress       || undefined,
            xForwardedFor: req.headers['x-forwarded-for'] || undefined
          },
          os: {
            process:    process.pid,
            cpus:       os.cpus(),
            arch:       os.arch(),
            endianness: os.endianness(),
            version:    os.version(),
            memory: {
              free:  os.freemem(),
              total: os.totalmem()
            },
            priority:   os.getPriority(process.pid),
            hostname:   os.hostname(),
          }
        }
      }
    )
    return res.status(400).send({
      "PubSub Status": {
        header: {
          status:  'Error',
          code:    400,
          message: 'Token generation failed!',
          process: process.pid
        }
      }
    })
  }

  LogInfo(
    process.env.API_META_NAME || 'Crypto',
    'middleware.js',
    'Successfully generated the requested tokens!',
    { 'x-request-id': res?.locals?.correlationId, payload: generated_tokens }
  )

  // No error, return the tokens
  return res.status(200).send({
    "PubSub Response": {
      header: {
        status:  'Success',
        code:    200,
        message: 'Successfully generated the requested tokens!',
        process: process.pid
      },
      payload: generated_tokens
    }
  })
}

/**
 * Generates random secrets (for TOTP, API keys, etc.)
 * 
 * Endpoint: POST /api/v1/crypto/generate (context: 'secret')
 * 
 * Generates one or more random secrets in hex or base32 format. Used for generating
 * TOTP secrets, API keys, and other cryptographic secrets.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'secret')
 * @param {number} [req.body.amount=1] - Number of secrets to generate (1-100)
 * @param {number} [req.body.bytes=20] - Number of random bytes per secret (8-512)
 * @param {string} [req.body.format='hex'] - Output format: 'hex' or 'base32'
 * 
 * @returns {void} Sends HTTP response with generated secrets, or calls next() if context doesn't match
 * 
 * @throws {200} Success - Returns array of generated secrets
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.amount, req.body.bytes, req.body.format
 * 
 * @example
 * POST /api/v1/crypto/generate
 * Headers: { context: 'secret' }
 * Body: { amount: 1, bytes: 20, format: 'base32' }
 * Response (200): { "PubSub Response": { header: {...}, payload: ["ABCDEFGHIJKLMNOP"] } }
 */
export async function generateSecret(req,res,next){
  const context = req.headers['context']
  if (context !== 'secret')
    return next()

  const out = []
  const amount = Math.max(1, Math.min(100, parseInt(req.body?.amount ?? 1)))
  const bytes  = Math.max(8, Math.min(512, parseInt(req.body?.bytes ?? 20)))
  const format = String(req.body?.format || 'hex').toLowerCase() // 'hex' | 'base32'

  const toBase32 = (buf) => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    let bits = ''
    for (const b of buf) bits += b.toString(2).padStart(8,'0')
    let s = ''
    for (let i = 0; i < bits.length; i += 5) {
      const chunk = bits.slice(i, i+5)
      if (chunk.length < 5) break
      s += alphabet[parseInt(chunk, 2)]
    }
    return s
  }

  for (let i = 0; i < amount; i++) {
    const buf = crypto.randomBytes(bytes)
    if (format === 'base32') out.push(toBase32(buf))
    else out.push(buf.toString('hex').toUpperCase())
  }

  return res.status(200).send({
    "PubSub Response": {
      header: { status: 'Success', code: 200, message: 'Secret(s) generated.', pid: process.pid },
      payload: out
    }
  })
}

/**
 * Encrypts array of strings using AES encryption
 * 
 * Endpoint: POST /api/v1/crypto/encrypt (context: 'aes')
 * 
 * Encrypts each string in req.body.array using AES-256 encryption and stores results
 * in res.locals.array. Uses the API_AES_SECRET from environment variables.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'aes')
 * @param {Array<string>} req.body.array - Array of strings to encrypt
 * 
 * @returns {void} Calls next() after encryption, or calls next() if context doesn't match
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.array, process.env.API_AES_SECRET
 * - Writes to: res.locals.array (encrypted strings)
 */
export async function encryptUsingAES(req,res,next){
  const { context } = req.headers
  if (context !== 'aes')
    return next()

  /* Loop through hashes */
  for (let i in req.body.array){
    const encryptedHash = encryptWithAES(req.body.array[i])
    res.locals.array.push(encryptedHash)
  }

  /* Move onto the next set */
  return next()
}

/**
 * Hashes array of strings using SHA-256
 * 
 * Endpoint: POST /api/v1/crypto/encrypt (context: 'sha256')
 * 
 * Hashes each string in req.body.array using SHA-256 and stores results in res.locals.array.
 * Note: SHA-256 is a one-way hash function, not encryption (cannot be decrypted).
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'sha256')
 * @param {Array<string>} req.body.array - Array of strings to hash
 * 
 * @returns {void} Calls next() after hashing, or calls next() if context doesn't match
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.array
 * - Writes to: res.locals.array (SHA-256 hashes)
 */
export async function encryptUsingSHA256(req,res,next){
  const { context } = req.headers
  if (context !== 'sha256')
    return next()

  /* Loop through hashes */
  for (let i in req.body.array){
    const encryptedHash = encryptWithSha256(req.body.array[i])
    res.locals.array.push(encryptedHash)
  }

  /* Move onto the next set */
  return next()
}

/**
 * Hashes array of strings using bcrypt
 * 
 * Endpoint: POST /api/v1/crypto/encrypt (context: 'bcrypt')
 * 
 * Hashes each string in req.body.array using bcrypt (with salt rounds from environment)
 * and stores results in res.locals.array. Note: bcrypt is a one-way hash function,
 * typically used for passwords.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'bcrypt')
 * @param {Array<string>} req.body.array - Array of strings to hash
 * 
 * @returns {void} Calls next() after hashing, or calls next() if context doesn't match
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.array, process.env.API_BCRYPT_SALT_ROUNDS
 * - Writes to: res.locals.array (bcrypt hashes)
 */
export async function encryptUsingBcrypt(req,res,next){
  const { context } = req.headers
  if (context !== 'bcrypt')
    return next()

  /* Loop through hashes */
  for (let i in req.body.array){
    const encryptedHash = encryptWithBcrypt(req.body.array[i])
    res.locals.array.push(encryptedHash)
  }

  /* Move onto the next set */
  return next()
}

/**
 * Decrypts/verifies array of JWT tokens
 * 
 * Endpoint: POST /api/v1/crypto/decrypt (context: 'jwts')
 * 
 * Verifies and decodes each JWT token in req.body.array. If a token is expired or invalid,
 * pushes { isExpired: true } to res.locals.array instead of the decoded contents.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'jwts')
 * @param {Array<string>} req.body.array - Array of JWT tokens to verify/decode
 * 
 * @returns {void} Calls next() after processing, or calls next() if context doesn't match
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.array, process.env.API_JWT_SECRET
 * - Writes to: res.locals.array (decoded token contents or { isExpired: true })
 */
export async function decryptUsingJWT (req,res,next) {
  const { context } = req.headers
  if (context !== 'jwts')
    return next()

  let data
  for (let i in req.body?.array) {
    try {
      data = await jwtVerify(req.body.array[i])
      res.locals.array.push(data)
    } catch (err) {
      res.locals.array.push({ isExpired: true })
      console.log(err)
    }
  }

  return next()
}

/**
 * Verifies a plaintext string against a bcrypt hash
 * 
 * Endpoint: POST /api/v1/crypto/decrypt (context: 'bcrypt')
 * 
 * Verifies that req.body.array[0] (plaintext) matches req.body.array[1] (bcrypt hash).
 * Pushes boolean result to res.locals.array. Used for password verification.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'bcrypt')
 * @param {Array<string>} req.body.array - Array with [plaintext, bcrypt_hash]
 * 
 * @returns {void} Calls next() after verification, or calls next() if context doesn't match
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.array
 * - Writes to: res.locals.array (boolean verification result)
 */
export async function decryptUsingBcrypt(req,res,next){
  const { context } = req.headers
  if (context !== 'bcrypt')
    return next()

  // Evens are originals - odds are hashes
  const credentialsVerified = verifyHashWithBcrypt(req.body.array[0], req.body.array[1])
  res.locals.array.push(credentialsVerified)

  /* Move onto the next set */
  return next()
}

/**
 * Decrypts array of AES-encrypted strings
 * 
 * Endpoint: POST /api/v1/crypto/decrypt (context: 'aes')
 * 
 * Decrypts each AES-encrypted string in req.body.array and stores results in res.locals.array.
 * Uses the API_AES_SECRET from environment variables.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Request context (must be 'aes')
 * @param {Array<string>} req.body.array - Array of AES-encrypted strings to decrypt
 * 
 * @returns {void} Calls next() after decryption, or calls next() if context doesn't match
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.array, process.env.API_AES_SECRET
 * - Writes to: res.locals.array (decrypted strings)
 */
export async function decryptUsingAES(req,res,next){
  const { context } = req.headers
  if (context !== 'aes')
    return next()

  // Loop through ciphertexts.
  // IMPORTANT: CryptoJS Utf8 decode can throw "Malformed UTF-8 data" for bad ciphertext
  // or mismatched API_DATA_SALT. We must not let that crash the process and cascade
  // into ECONNRESET errors across the cluster.
  try {
    for (let i = 0; i < req.body.array.length; i++) {
      const ciphertext = req.body.array[i]
      if (typeof ciphertext !== 'string' || ciphertext.length === 0) {
        const err = new Error(`Invalid AES ciphertext at index ${i}`)
        err.code = 'INVALID_CIPHERTEXT'
        err.index = i
        throw err
      }

      try {
        const decryptedHash = decryptWithAES(ciphertext)
        res.locals.array.push(decryptedHash)
      } catch (innerErr) {
        const err = new Error(`AES decrypt failed at index ${i}`)
        err.code = 'AES_DECRYPT_FAILED'
        err.index = i
        // Fingerprint helps locate the offending stored record without logging secrets
        err.fingerprint = crypto.createHash('sha256').update(ciphertext).digest('hex').slice(0, 12)
        err.cause = innerErr
        throw err
      }
    }
  } catch (err) {
    // Preserve structured logging convention
    const correlationId = res?.locals?.correlationId || req.headers['x-request-id'] || null
    const msg = err?.message || 'AES decrypt failed'

    LogErr(
      process.env.API_META_NAME || 'Crypto',
      'middleware.js',
      'Crypto AES decrypt failed (non-fatal).',
      {
        'x-request-id': correlationId,
        err: { message: msg, code: err?.code, index: err?.index, fingerprint: err?.fingerprint }
      }
    )

    return res.status(422).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 422,
          message: msg,
          pid: process.pid
        },
        payload: {
          index: err?.index,
          fingerprint: err?.fingerprint
        }
      }
    })
  }

  /* Move onto the next set */
  return next()
}

/**
 * Returns the processed array as HTTP response
 * 
 * Endpoint: POST /api/v1/crypto/encrypt or /api/v1/crypto/decrypt
 * 
 * Final middleware that returns res.locals.array as the response payload. Validates
 * that the array exists and is not empty before sending the response.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {Array} res.locals.array - Processed array (encrypted/decrypted/hashed values)
 * 
 * @returns {void} Sends HTTP response with array, or sends 400 error if array is empty
 * 
 * @throws {200} Success - Returns array in payload
 * @throws {400} Bad Request - Array is undefined or empty
 * 
 * @sideeffects
 * - Reads from: res.locals.array
 */
export function returnArray(req,res) {
  /* If the encryption set is empty, something went wrong up the pipeline */
  if (res.locals?.array === undefined || res.locals?.array.length === 0)
    return res.status(400).send({
      header: {
        status:  'Error',
        code:    400,
        message: 'Something went wrong when returning an array.',
        pid:     process.pid
      }
    })

  /* Return the generated tokens */
  return res.status(200).send({
    "PubSub Response": {
      header: {
        status:  'Success',
        code:    200,
        message: 'Array returned with some data... Perhaps.',
        pid:     process.pid
      },
      payload: res.locals.array
    }
  })
}

/**
 * Initializes res.locals.array for encryption/decryption operations
 * 
 * Prepares res.locals.array as an empty array for use by subsequent encryption/decryption
 * middleware. This must be called before encrypt/decrypt operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @returns {void} Calls next() after initializing array
 * 
 * @sideeffects
 * - Writes to: res.locals.array (initialized as empty array)
 */
export function prepLocalsArray(req,res,next) {
  // Do NOT overwrite res.locals; earlier middleware may have stored correlation id, etc.
  res.locals = res.locals || {}
  res.locals.array = []

  return next()
}

/**
 * Validates that the request body contains a non-empty array
 * 
 * Ensures that req.body.array exists and has at least one element. Used for
 * encryption/decryption endpoints that require an array of values to process.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Array} req.body.array - Array to validate
 * 
 * @returns {void} Calls next() if array is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Array is undefined or empty
 * 
 * @sideeffects
 * - Reads from: req.body.array
 */
export function preventEmptyArrayRequest(req,res,next) {
  // Preventing empty or null array field
  if (!Array.isArray(req.body?.array) || req.body.array.length === 0)
  {
    return res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    400,
          message: 'Malformed request. Requires a non-empty array in request body.',
          pid:     process.pid
        }
      }
    })
  }
  return next()
}

/**
 * Validates that all items in the array are strings
 * 
 * Ensures that every element in req.body.array is a string type. Used for
 * encryption/decryption operations that require string inputs.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Array} req.body.array - Array to validate
 * 
 * @returns {void} Calls next() if all items are strings, or sends 400 error
 * 
 * @throws {400} Bad Request - Array contains non-string items
 * 
 * @sideeffects
 * - Reads from: req.body.array
 */
export function preventInvalidTypesWithinArray(req,res,next) {
  // If any item in the array is non-string - it's an invalid req
  const containsBadValue = req?.body?.array?.some(item => typeof item !== 'string')

  if (containsBadValue)
  {
    return res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    400,
          message: 'Malformed request. Provided a non-string item within array.',
          pid:     process.pid
        }
      }
    })
  }

  return next()
}

export function preventCryptoWorkLimitsExceeded(req, res, next) {
  const { context } = req.headers
  const { maxItems, maxItemChars } = getCryptoLimits(context)
  const items = req.body?.array || []

  if (items.length > maxItems) {
    return res.status(413).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 413,
          message: `Crypto request exceeds the configured item count limit for '${context}'.`,
          pid: process.pid
        },
        payload: {
          context,
          itemCount: items.length,
          maxItems
        }
      }
    })
  }

  const oversizedIndex = items.findIndex(item => item.length > maxItemChars)
  if (oversizedIndex !== -1) {
    return res.status(413).send({
      "PubSub Response": {
        header: {
          status: 'Error',
          code: 413,
          message: `Crypto request exceeds the configured item size limit for '${context}'.`,
          pid: process.pid
        },
        payload: {
          context,
          index: oversizedIndex,
          itemLength: items[oversizedIndex].length,
          maxItemChars
        }
      }
    })
  }

  return next()
}

/* Encryption Helpers */
/**
 * Encrypts a string using AES-256 encryption
 * 
 * Helper function that encrypts a plaintext string using AES-256 encryption
 * with the API_DATA_SALT from environment variables.
 * 
 * @param {string} text - Plaintext string to encrypt
 * 
 * @returns {string} AES-encrypted ciphertext string
 * 
 * @sideeffects
 * - Reads from: process.env.API_DATA_SALT
 */
export function encryptWithAES (text) {
  return AES.encrypt(text, process.env.API_DATA_SALT).toString()
}

/**
 * Hashes a string using SHA-256
 * 
 * Helper function that hashes a string using SHA-256 with the API_DATA_SALT
 * appended. Returns base64-encoded hash. Note: This is a one-way hash, not encryption.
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
 * Hashes a string using bcrypt
 * 
 * Helper function that hashes a string using bcrypt with salt rounds from
 * environment variables. Typically used for password hashing.
 * 
 * @param {string} text - String to hash
 * 
 * @returns {string} Bcrypt hash string
 * 
 * @sideeffects
 * - Reads from: process.env.API_SALT_ROUNDS
 */
export function encryptWithBcrypt(text){
  const salt = bcrypt.genSaltSync(parseInt(process.env.API_SALT_ROUNDS))
  const hash = bcrypt.hashSync(text, salt)
  return hash
}

/**
 * Decrypts an AES-encrypted string
 * 
 * Helper function that decrypts an AES-encrypted ciphertext string using
 * the API_DATA_SALT from environment variables.
 * 
 * @param {string} ciphertext - AES-encrypted ciphertext string
 * 
 * @returns {string} Decrypted plaintext string
 * 
 * @sideeffects
 * - Reads from: process.env.API_DATA_SALT
 */
export function decryptWithAES (ciphertext) {
  const bytes = AES.decrypt(ciphertext, process.env.API_DATA_SALT)
  const originalText = bytes.toString(Utf8)
  return originalText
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
 * Processes and validates authorization token from request headers
 * 
 * Extracts the Bearer token from the Authorization header, verifies it as a JWT,
 * and stores the decoded contents in res.locals.authTokenContents. Only processes
 * Session JWTs (sjwt). If no token is provided, silently continues.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.authorization - Bearer token (format: "Bearer <token>")
 * 
 * @returns {void} Calls next() after processing, or sends 400/403 error if token is invalid
 * 
 * @throws {400} Bad Request - Token type is not 'sjwt'
 * @throws {403} Forbidden - Failed to decrypt/verify token
 * 
 * @sideeffects
 * - Reads from: req.headers.authorization, process.env.API_JWT_SECRET
 * - Writes to: res.locals.authTokenContents (decoded token contents)
 */
export async function authTokenProcessing(req,res,next) {
  const authToken = req.headers?.authorization?.split(' ')[1]

  /* If no token was provided, ignore */
  if (authToken === undefined)
    return next()

  /* Getting the contents of the auth token */
  await jwtVerify(authToken, process.env.API_JWT_SECRET, {})
    .then(contents => {
      LogDebug(
        process.env.API_META_NAME || 'Crypto',
        'middleware.js',
        'Auth token processed.',
        { 'x-request-id': res?.locals?.correlationId, tokenContents: contents }
      )
      
      if (contents?.type !== 'sjwt')
        return res.status(400).send({
          "PubSub Response": {
            header: {
              status: "Error",
              code: 400,
              message: "Invalid token type provided... Why?",
              pid: process.pid
            }
          }
        })
        
      res.locals.authTokenContents = contents
      return next()
    })
    .catch(err => {
      LogErr(
        process.env.API_META_NAME || 'Crypto',
        'middleware.js',
        'Failed to decrypt the provided auth token.',
        { 'x-request-id': res?.locals?.correlationId, err: err?.message || err }
      )
      LogDebug(
        process.env.API_META_NAME || 'Crypto',
        'middleware.js',
        'Diagnostics (auth token decrypt failed).',
        {
          'x-request-id': res?.locals?.correlationId,
          diagnostics: {
            node:     process.env.API_META_NAME,
            datetime: getDateAndTimeAsString(),
            network: {
              remoteAddress: req.socket.remoteAddress       || undefined,
              xForwardedFor: req.headers['x-forwarded-for'] || undefined
            },
            os: {
              process:    process.pid,
              cpus:       os.cpus(),
              arch:       os.arch(),
              endianness: os.endianness(),
              version:    os.version(),
              memory: {
                free:  os.freemem(),
                total: os.totalmem()
              },
              priority:   os.getPriority(process.pid),
              hostname:   os.hostname(),
            }
          },
          err
        }
      )
      return next()
    })
}