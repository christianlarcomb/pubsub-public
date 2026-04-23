// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable-next-line no-unused-vars */
import dotenv from 'dotenv/config'

import { LogInfo, LogErr } from './ps_modules/LogMessage_t.js'
import axios  from 'axios'
import { spawn } from 'child_process'

const MAX_CDN_XUID = 18446744073709551615n

/**
 * CDNIN middleware functions for file upload, processing, and management
 * 
 * This module provides middleware functions for the CDNIN (CDN Ingress) node, handling
 * file uploads to local CDN, image processing, AI-based content classification,
 * and file deletion operations.
 * 
 * @module cdnin/middleware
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
 * 
 * @sideeffects
 * - Logs error messages
 */
function handleCheck(focalPoint, permittedContent, typeOfCheck, res, next) {
  let check = permittedContent.filter(type => type === focalPoint).length > 0

  // Continue to next middleware if config is valid
  if (check) return next()

  // Log
  LogErr(
    'CdnIn',
    'middleware.js',
    `Unsupported ${typeOfCheck}.`,
    { 'x-request-id': res?.locals?.correlationId }
  )
  // Response
  return res.status(400).send({
    'PubSub Response': {
      header: {
        status:  400,
        message: `Unsupported ${typeOfCheck}.`,
        worker:  process.pid
      }
    }
  })
}

function isUnsigned64BitInteger(value) {
  const normalized = String(value || '').trim()
  if (!/^\d+$/.test(normalized)) return false

  try {
    const parsed = BigInt(normalized)
    return parsed >= 0n && parsed <= MAX_CDN_XUID
  } catch {
    return false
  }
}

function validateAbsoluteCdnPath(rawPath) {
  const normalizedPath = typeof rawPath === 'string' ? rawPath.trim() : ''
  const tokens = normalizedPath.split('/').filter(token => token.length !== 0)
  const errors = []

  if (normalizedPath.length === 0) {
    errors.push('Missing or empty string provided!')
  }

  if (tokens.length !== 4) {
    errors.push('Invalid path provided!')
  }

  const [context = '', xuid = '', type = '', filename = ''] = tokens
  const checks = {
    isContextValid: context === 'user' || context === 'card',
    isXUIDValid: isUnsigned64BitInteger(xuid),
    isTypeValid: type === 'avatar' || type === 'banner' || type === 'icon',
    isFileValid: filename.length > 0
  }

  if (!checks.isContextValid) errors.push(`Invalid context provided in path: ${normalizedPath}`)
  if (!checks.isXUIDValid) errors.push(`Invalid XUID provided in path: ${normalizedPath}`)
  if (!checks.isTypeValid) errors.push(`Invalid type provided in path: ${normalizedPath}`)
  if (!checks.isFileValid) errors.push(`Invalid file provided in path: ${normalizedPath}`)

  return {
    isValid: errors.length === 0,
    errors,
    checks,
    normalizedPath,
    directory: `/${context}/${xuid}/${type}`,
    filename
  }
}

/**
 * Validates that required fields (source, destination) are present in request body
 * 
 * Ensures that both `source` and `destination` paths are provided in the request body.
 * Used for symbolic link creation operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.source - Source file path for symbolic link
 * @param {string} req.body.destination - Destination path for symbolic link
 * 
 * @returns {void} Calls next() if both fields are present, or sends 400 error
 * 
 * @throws {400} Bad Request - Missing source or destination field
 * 
 * @sideeffects
 * - Reads from: req.body.source, req.body.destination
 */
export function preventMissingFields(req, res, next) {
  const { source, destination } = req?.body

  const pathsAvailable = !!source && !!destination

  if (!pathsAvailable) {
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 400,
          message: 'Missing either source, destination, or both within request body. Please try again later.'
        }
      }
    })
  }

  return next()
}
/**
 * Relays symbolic link creation request to the CDN node
 * 
 * Endpoint: POST /api/v1/cdnin/create/link
 * 
 * Forwards a symbolic link creation request to the CDN node. The CDNIN node acts as
 * an ingress layer, validating requests before forwarding them to the CDN node for
 * actual file system operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {string} req.body.source - Source file path for symbolic link
 * @param {string} req.body.destination - Destination path for symbolic link
 * 
 * @returns {void} Sends HTTP response indicating success or failure
 * 
 * @throws {200} Success - Symbolic link request forwarded successfully
 * @throws {500} Internal Server Error - Failed to communicate with CDN node
 * 
 * @sideeffects
 * - Reads from: req.body.source, req.body.destination, process.env (API_CDN_ADDR, API_CDN_PORT, API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: CDN node /api/v1/cdn/create/link
 * 
 * @example
 * POST /api/v1/cdnin/create/link
 * Body: { source: '/user/12345/avatar/image123.png', destination: '/user/12345/avatar/latest.png' }
 * Response (200): { "PubSub Response": { header: { status: "OK", code: 200, message: "Symbolic link established successfully!" } } }
 */
export async function relaySymbolicLinkRequest(req, res) {
  const { source, destination } = req?.body
  const { API_CDN_ADDR, API_CDN_PORT } = process.env

  const REQ_URI = `http://${API_CDN_ADDR}:${API_CDN_PORT}/api/v1/cdn/create/link`
  const REQ_HDR = {
    headers: {
      'ms-secure-key': process.env.API_MS_SECURE_KEY,
      'x-request-id': res?.locals?.correlationId
    }
  }

  // Resolve all link paths HERE (CDNIn), so CDN can stay dumb and accept absolute
  // filesystem paths for its link operation.
  //
  // CDN container roots:
  // - writable UGC:        /pubsub-ugc
  // - baked default assets:/usr/src/app/default_assets
  const MEDIA_ROOT = '/pubsub-ugc'
  const ASSETS_ROOT = '/usr/src/app/default_assets'

  const strip = (p) => String(p || '').replace(/^\/+/, '')
  const isAbs = (p) => String(p || '').startsWith('/')

  const resolveCdnAbs = (p) => {
    const s = String(p || '')
    // If already absolute, assume caller knows what it's doing (CDN will validate roots).
    if (isAbs(s) && (s.startsWith(MEDIA_ROOT + '/') || s.startsWith(ASSETS_ROOT + '/'))) return s

    // Default assets come in as CDN paths like "/profile_defaults/..."
    if (s.startsWith('/profile_defaults/')) return `${ASSETS_ROOT}/${strip(s)}`

    // Everything else is treated as UGC-relative CDN path like "/user/...".
    if (s.startsWith('/')) return `${MEDIA_ROOT}/${strip(s)}`

    // Non-leading-slash input: treat as UGC-relative.
    return `${MEDIA_ROOT}/${strip(s)}`
  }

  const normalizedSource = resolveCdnAbs(source)
  const normalizedDestination = resolveCdnAbs(destination)

  const REQ_BODY = {
    source: normalizedSource,
    destination: normalizedDestination
  }

  try {
    await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
    res.status(200).send({
      'PubSub Response': {
        header: {
          status: 'OK',
          code: 200,
          message: 'Symbolic link established successfully!'
        }
      }
    })
  } catch (err) {
    LogErr('CdnIn', 'middleware::relaySymbolicLinkRequest', 'Something went wrong communicating with CDN node.', { 'x-request-id': res?.locals?.correlationId, error: err })
    res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Something went wrong with processing your request - please try again later.'
        }
      }
    })
  }
}

/**
 * Validates that the XUID (extended user ID) is a valid integer within range
 * 
 * Ensures that the `xuid` field in the request body is a valid integer string
 * within the range 0 to 18446744073709551615 (64-bit unsigned integer max).
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.xuid - XUID to validate
 * 
 * @returns {void} Calls next() if xuid is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid or out-of-range xuid
 * 
 * @sideeffects
 * - Reads from: req.body.xuid
 */
export function preventInvalidXuid(req, res, next) {
  const { xuid } = req?.body
  const MIN_XUID = 0, MAX_XUID = 18446744073709551615
  const xuidValid = parseInt(xuid) >= MIN_XUID && parseInt(xuid) < MAX_XUID

  if (!xuidValid) {
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 400,
          message: 'Invalid XUID provided.'
        }
      }
    })
  }

  return next()
}

/**
* TODO: Add JSDOC here!
*/
/**
 * Generates a unique date string for file naming
 * 
 * Creates a date string in format 'YYYYMMDDHHmmss' (year, month, day, hour, minute, second)
 * for use in generating unique filenames. This ensures uploaded files have unique names
 * even if uploaded at the same time.
 * 
 * @returns {string} Date string in format 'YYYYMMDDHHmmss'
 * 
 * @example
 * // Returns: '20241225143000' (December 25, 2024, 2:30:00 PM)
 */
export function getUniqueDate()
{
  let now     = new Date()
  let start   = new Date(now.getFullYear(), 0, 0)
  let diff    = (now - start) + ((start.getTimezoneOffset() - now.getTimezoneOffset()) * 60 * 1000)
  let oneDay  = 1000 * 60 * 60 * 24
  let day     = Math.floor(diff / oneDay).toString()
  let hour    = now.getHours().toString()
  let minutes = now.getMinutes().toString()
  let seconds = now.getSeconds().toString()
  let millisecond = now.getMilliseconds().toString()
  return day + hour + minutes + seconds + millisecond
}

/**
 * Parses filename and extension from uploaded file
 * 
 * Extracts the filename (without extension) and extension from the uploaded file
 * (req.files.imageFile) and stores them in res.locals for use by subsequent middleware.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Object} req.files.imageFile - Uploaded file object with name property
 * @param {string} req.files.imageFile.name - Original filename (e.g., 'image.png')
 * 
 * @returns {void} Calls next() if parsing succeeds, or sends 400 error
 * 
 * @throws {400} Bad Request - Failed to parse filename or extension
 * 
 * @sideeffects
 * - Reads from: req.files.imageFile.name
 * - Writes to: res.locals.filename, res.locals.extension
 */
export async function filenameParser(req, res, next)
{
  let file = req.files?.imageFile
  if (!file?.name) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Invalid, or no, image was provided.',
      { 'x-request-id': res?.locals?.correlationId }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 400,
          message: 'Invalid, or no, image was provided.',
          pid: process.pid
        }
      }
    })
  }

  let filenameRe = /([^\\]*)\./
  let extRe      = /(?:\.([^.]+))?$/
  let filenameMatch = filenameRe.exec(file?.name)
  let extensionMatch = extRe.exec(file?.name)
  let filename   = filenameMatch?.[1]
  let extension  = extensionMatch?.[1]

  if (filename && extension) {
    LogInfo(
      'CdnIn',
      'middleware.js',
      'Successfully parsed the image filename and extension.',
      { 'x-request-id': res?.locals?.correlationId }
    )

    res.locals.filename  = filename
    res.locals.extension = extension

    return next()
  }

  LogErr(
    'CdnIn',
    'middleware.js',
    'Failed to parse the image filename or extension.'
  )
  // Response
  return res.status(400).send({
    'PubSub Response': {
      header: {
        status:  400,
        message: 'Failed to parse the image filename or extension.',
        pid:     process.pid
      }
    }
  })

}

/**
 * Appends parsed filename and extension to the file object
 * 
 * Creates an enhanced file object that includes the parsed filename and extension
 * from res.locals, storing it in res.locals.imageFileEnhanced for use by subsequent middleware.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Object} req.files.imageFile - Original uploaded file object
 * 
 * @param {string} res.locals.filename - Parsed filename (from filenameParser)
 * @param {string} res.locals.extension - Parsed extension (from filenameParser)
 * 
 * @returns {void} Calls next() after appending information
 * 
 * @sideeffects
 * - Reads from: req.files.imageFile, res.locals.filename, res.locals.extension
 * - Writes to: res.locals.imageFileEnhanced
 */
export function appendFilenameExtensionInfoToRes(req, res, next)
{
  res.locals.imageFileEnhanced = {
    ...req.files?.imageFile,
    filename: res.locals?.filename,
    extension: res.locals?.extension
  }

  return next()
}

/**
 * Parses JSON config file from uploaded files
 * 
 * Extracts and parses a JSON configuration file from req.files.imageConfig,
 * storing the parsed object in res.locals.configObject. This config typically
 * contains image processing parameters (dimensions, quality, etc.).
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Object} req.files.imageConfig - Uploaded config file object
 * @param {Buffer} req.files.imageConfig.data - Config file buffer (JSON string)
 * 
 * @returns {void} Calls next() if parsing succeeds, or sends 400 error
 * 
 * @throws {400} Bad Request - Failed to parse config document
 * 
 * @sideeffects
 * - Reads from: req.files.imageConfig.data
 * - Writes to: res.locals.configObject
 */
export async function configParser(req, res, next)
{
  let configBuffer = req.files?.imageConfig?.data
  let configObject = JSON.parse(configBuffer.toString())

  if(configObject === undefined)
    return res.status(400).send({
      "PubSub Response": {
        header: {
          status:  'Error',
          code:    400,
          message: 'Failed to parse the config document.',
          pid:     process.pid
        }
      }
    })

  LogInfo(
    'CdnIn',
    'middleware.js',
    'Config JSON file successfully parsed and appended to req.files.configObject.',
    { 'x-request-id': res?.locals?.correlationId }
  )

  res.locals.configObject = configObject

  return next()
}

/**
 * Validates that the buffer field is a valid base64-encoded string
 * 
 * Ensures that req.body.buffer exists and is a valid base64 string that can be
 * converted to a Buffer. Decodes the base64 string and stores the Buffer in
 * res.locals.imageBuffer for subsequent validation and processing.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.buffer - Base64-encoded image buffer string
 * 
 * @returns {void} Calls next() if buffer is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid or missing buffer, or invalid base64 encoding
 * 
 * @sideeffects
 * - Reads from: req.body.buffer
 * - Writes to: res.locals.imageBuffer (decoded Buffer object)
 */
export function preventInvalidBuffer(req, res, next)
{
  const { buffer } = req.body

  // Check if buffer exists
  if (buffer === undefined || buffer === null) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Buffer field is missing or null. Aborting.',
      { 'x-request-id': res?.locals?.correlationId }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer field is required and must be a valid base64-encoded string.',
          pid: process.pid
        }
      }
    })
  }

  // Check if buffer is a string
  if (typeof buffer !== 'string') {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Buffer field must be a string (base64-encoded). Aborting.',
      { 'x-request-id': res?.locals?.correlationId, receivedType: typeof buffer }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer field must be a base64-encoded string.',
          pid: process.pid
        }
      }
    })
  }

  // Validate base64 format: base64 strings contain A-Z, a-z, 0-9, +, /, and = (for padding)
  // Padding can be 0, 1, or 2 = characters at the end
  // Length should be a multiple of 4 (after accounting for padding)
  const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/
  if (!base64Regex.test(buffer)) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Buffer field contains invalid base64 characters. Aborting.',
      { 'x-request-id': res?.locals?.correlationId }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer field must be a valid base64-encoded string (A-Z, a-z, 0-9, +, /, = only).',
          pid: process.pid
        }
      }
    })
  }

  // Validate base64 length: should be a multiple of 4 (padding included)
  if (buffer.length % 4 !== 0) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Buffer field has invalid base64 length (must be multiple of 4). Aborting.',
      { 'x-request-id': res?.locals?.correlationId, length: buffer.length }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer field must have valid base64 length (multiple of 4).',
          pid: process.pid
        }
      }
    })
  }

  // Check if buffer is not empty
  if (buffer.length === 0) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Buffer field is empty. Aborting.',
      { 'x-request-id': res?.locals?.correlationId }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer field cannot be empty.',
          pid: process.pid
        }
      }
    })
  }

  // Validate base64 encoding and decode to Buffer
  try {
    const imageBuffer = Buffer.from(buffer, 'base64')
    
    // Check if decoded buffer is not empty
    if (imageBuffer.length === 0) {
      LogErr(
        'CdnIn',
        'middleware.js',
        'Decoded buffer is empty. Aborting.',
        { 'x-request-id': res?.locals?.correlationId }
      )
      return res.status(400).send({
        'PubSub Response': {
          header: {
            code: 400,
            status: 'Error',
            message: 'Buffer field contains invalid base64 encoding (decoded to empty buffer).',
            pid: process.pid
          }
        }
      })
    }

    // Store decoded Buffer in res.locals for subsequent middleware
    res.locals.imageBuffer = imageBuffer
  } catch (error) {
    LogErr(
      'CdnIn',
      'middleware.js',
      `Failed to decode buffer from base64: ${error.message}. Aborting.`,
      { 'x-request-id': res?.locals?.correlationId }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer field contains invalid base64 encoding.',
          pid: process.pid
        }
      }
    })
  }

  return next()
}

/**
 * Validates that the decoded image buffer contains valid image file signatures
 * 
 * Ensures that the decoded Buffer (from res.locals.imageBuffer) contains valid image data
 * by checking magic bytes for supported formats (PNG, JPEG, GIF, WebP). This prevents
 * non-image files from being uploaded.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Buffer} res.locals.imageBuffer - Decoded image buffer (from preventInvalidBuffer)
 * 
 * @returns {void} Calls next() if image signature is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid image format (not PNG, JPEG, GIF, or WebP)
 * 
 * @sideeffects
 * - Reads from: res.locals.imageBuffer
 */
export function preventInvalidFileSignature(req, res, next)
{
  const imageBuffer = res.locals.imageBuffer

  // Validate image format by checking magic bytes
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  // JPEG: FF D8 FF
  // GIF: 47 49 46 38 (GIF8)
  // WebP: 52 49 46 46 ... 57 45 42 50 (RIFF...WEBP)
  const isValidImage = 
    // PNG signature
    (imageBuffer[0] === 0x89 && imageBuffer[1] === 0x50 && imageBuffer[2] === 0x4E && imageBuffer[3] === 0x47 &&
     imageBuffer[4] === 0x0D && imageBuffer[5] === 0x0A && imageBuffer[6] === 0x1A && imageBuffer[7] === 0x0A) ||
    // JPEG signature
    (imageBuffer[0] === 0xFF && imageBuffer[1] === 0xD8 && imageBuffer[2] === 0xFF) ||
    // GIF signature (GIF87a or GIF89a)
    (imageBuffer[0] === 0x47 && imageBuffer[1] === 0x49 && imageBuffer[2] === 0x46 && imageBuffer[3] === 0x38 &&
     (imageBuffer[4] === 0x37 || imageBuffer[4] === 0x39) && imageBuffer[5] === 0x61) ||
    // WebP signature (RIFF...WEBP)
    (imageBuffer.length >= 12 &&
     imageBuffer[0] === 0x52 && imageBuffer[1] === 0x49 && imageBuffer[2] === 0x46 && imageBuffer[3] === 0x46 &&
     imageBuffer[8] === 0x57 && imageBuffer[9] === 0x45 && imageBuffer[10] === 0x42 && imageBuffer[11] === 0x50)

  if (!isValidImage) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Buffer does not contain valid image data (PNG, JPEG, GIF, or WebP). Aborting.',
      { 'x-request-id': res?.locals?.correlationId, firstBytes: Array.from(imageBuffer.slice(0, 12)) }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          status: 'Error',
          message: 'Buffer must contain valid image data (PNG, JPEG, GIF, or WebP format).',
          pid: process.pid
        }
      }
    })
  }

  return next()
}

/**
 * Validates that the context header is valid
 * 
 * Ensures that the 'context' header is one of the permitted values: 'user' or 'card'.
 * Used to determine the type of content being uploaded.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Context value to validate ('user' or 'card')
 * 
 * @returns {void} Calls next() if context is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid context value
 * 
 * @sideeffects
 * - Reads from: req.headers.context
 */
export function preventInvalidContext(req, res, next)
{
  let { context=undefined } = req.headers, permittedContent = ['user','card']
  handleCheck(context, permittedContent, 'context', res, next)
}

/**
 * Validates that the file extension is supported
 * 
 * Ensures that the file extension in the request body is one of the permitted image
 * formats: 'jpg', 'jpeg', 'gif', 'png', or 'webp'.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.extension - File extension to validate
 * 
 * @returns {void} Calls next() if extension is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Unsupported file extension
 * 
 * @sideeffects
 * - Reads from: req.body.extension
 */
export function preventInvalidFileExtension(req,res,next)
{
  let { extension=undefined } = req.body, permittedContent = ['jpg', 'jpeg', 'gif', 'png', 'webp'] // add support for more in the future?
  handleCheck(extension, permittedContent, 'file extension', res, next)
}

/**
 * Validates that the content type is valid for the given context
 * 
 * Ensures that the 'type' field in the request body is valid for the context specified
 * in the headers. For 'user' context, valid types are 'avatar' or 'banner'. For 'card'
 * context, valid types are 'icon' or 'banner'.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Content context ('user' or 'card')
 * @param {string} req.body.type - Content type to validate
 * 
 * @returns {void} Calls next() if type is valid for context, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid content type for the given context
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.type
 */
export function preventInvalidContentType(req,res,next)
{
  let { context=undefined } = req.headers
  let { type=undefined } = req.body
  let permittedContent

  // TODO: CHANGE TO PRIMARY / SECONDARY - UNNEEDED HEADER DISCRIMINATION

  if (context === 'user')
    permittedContent = ['avatar', 'banner']
  
  if (context === 'card')
    permittedContent = ['icon', 'banner']

  handleCheck(type, permittedContent, 'content type', res, next)
}


/**
 * Prepares the directory path string for file uploads
 * 
 * Constructs the directory path string in format '{context}/{xuid}/{type}' and stores
 * it in res.locals.preppedDirectory. This path is used for organizing uploaded files
 * in the file system.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.headers.context - Content context ('user' or 'card')
 * @param {string} req.body.xuid - Extended user ID
 * @param {string} req.body.type - Content type ('avatar', 'banner', 'icon')
 * 
 * @returns {void} Calls next() after preparing directory string
 * 
 * @sideeffects
 * - Reads from: req.headers.context, req.body.xuid, req.body.type
 * - Writes to: res.locals.preppedDirectory
 * 
 * @example
 * // Creates: 'user/12345/avatar' or 'card/67890/icon'
 */
export function prepDirectoryString(req,res,next)
{
  const { context } = req.headers
  const { xuid, type } = req.body

  res.locals.preppedDirectory = `${context}/${xuid}/${type}`

  return next()
}

/**
 * Processes image buffer and prepares it for upload
 * 
 * Takes the validated Buffer from res.locals.imageBuffer (decoded from base64 by preventInvalidBuffer)
 * and converts it back to base64 string for transmission to CDN. Stores it in res.locals.assetsToUpload
 * as an array of payload objects. This prepares the image data for upload to CDN.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Buffer} res.locals.imageBuffer - Validated image buffer (from preventInvalidBuffer)
 * 
 * @returns {void} Calls next() if processing succeeds, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid image buffer
 * 
 * @sideeffects
 * - Reads from: res.locals.imageBuffer
 * - Writes to: res.locals.assetsToUpload
 */
export async function processImageAssets(req,res,next){
  const imageBuffer = res.locals.imageBuffer

  // Buffer validation and decoding is handled by preventInvalidBuffer middleware
  // Image signature validation is handled by preventInvalidFileSignature middleware
  // Convert Buffer back to base64 string for transmission to CDN
  const payload = {
    prepend: '',
    buffer: imageBuffer.toString('base64')
  }

  res.locals.assetsToUpload = [payload]

  return next()
}

/**
 * Handles file upload to local CDN node
 * 
 * Endpoint: POST /api/v1/cdnin/create
 * 
 * Uploads image files to the local CDN node by forwarding the request to the CDN
 * node's upload endpoint. The CDN node handles the actual file system write operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Array<Object>} res.locals.assetsToUpload - Array of image assets to upload
 * @param {string} res.locals.preppedDirectory - Directory path for file organization
 * @param {string} req.body.filename - Filename for uploaded image
 * @param {string} req.body.extension - File extension
 * 
 * @returns {void} Forwards request to CDN node
 * 
 * @throws {200} Success - File uploaded successfully (response from CDN node)
 * @throws {400} Bad Request - Upload failed
 * @throws {500} Internal Server Error - Failed to communicate with CDN node
 * 
 * @sideeffects
 * - Reads from: res.locals.assetsToUpload, res.locals.preppedDirectory, req.body, process.env (API_CDN_ADDR, API_CDN_PORT, API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: CDN node /api/v1/cdn/upload/image
 */
export async function handleCDNFileUpload(req,res){

  let imagePATHs = []
  let generationDate = getUniqueDate()
  let { assetsToUpload, preppedDirectory } = res.locals
  const { extension } = req.body // todo: consider using original filenames instead of generated filenames

  const { API_CDN_ADDR, API_CDN_PORT } = process.env

  const REQ_URI = `http://${API_CDN_ADDR}:${API_CDN_PORT}/api/v1/cdn/upload/image`
  const REQ_HDR = {
    maxBodyLength: Infinity,
    headers: {
      context: 'access-keys',
      'ms-secure-key': process.env.API_MS_SECURE_KEY,
      'x-request-id': res?.locals?.correlationId
    }
  }

  for (const asset of assetsToUpload){
    const REQ_BODY = {
      buffer: asset.buffer,
      filename: `${asset.prepend}${generationDate}.${extension}`,
      directory: preppedDirectory
    }

    try {
      let response = await axios.post(REQ_URI, REQ_BODY, REQ_HDR)
    
      const { absPath } = response?.data['PubSub Response']?.body

      if (response) { imagePATHs?.push(absPath) }
    } catch (err) {
      console.log('Failed to communicate to CDN for upload.', { 'x-request-id': res?.locals?.correlationId, error: err })
    }
  }

  if(imagePATHs.length !== 0){
    LogInfo(
      'CdnIn',
      'middleware.js',
      'Upload to local CDN Success!',
      { 'x-request-id': res?.locals?.correlationId, imagePATHs })
    // Response
    return res.status(200).send({
      'PubSub Response': {
        header: {
          status: 200,
          message: "Upload to local CDN Success!",
          pid: process.pid
        },
        payload: { imagePATHs }
      }
    })
  } else {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Failed to upload assets to local CDN!',
      { 'x-request-id': res?.locals?.correlationId })
    // Response
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 400,
          message: "Failed to upload assets to local CDN!",
          pid: process.pid
        }
      }
    })
  }
}

/**
 * Validates that an absolute file path follows the expected format
 * 
 * Ensures that the path in the request body follows the format: '{context}/{xuid}/{type}/{filename}'.
 * Validates that context is 'user' or 'card', xuid is a numeric string, type is 'avatar', 'banner',
 * or 'icon', and filename is non-empty. Used for file deletion operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.path - Absolute file path to validate (e.g., '/user/12345/avatar/image.png')
 * 
 * @returns {void} Calls next() if path is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid path format or validation checks failed
 * 
 * @sideeffects
 * - Reads from: req.body.path
 * - Writes to: res.locals.cdnReqBody (parsed directory and filename)
 * 
 * @example
 * // Valid: '/user/12345/avatar/image.png', '/card/67890/icon/icon.jpg'
 * // Invalid: '/invalid/12345/avatar/image.png' returns 400
 */
export function preventInvalidAbsolutePath(req,res,next) 
{
  const { path=undefined } = req.body
  const validation = validateAbsoluteCdnPath(path)

  // All is good! Continue processing...
  if (validation.isValid) {
    res.locals.cdnReqBody = {
      directory: validation.directory,
      filename: validation.filename,
    }
    return next()
  }

  LogErr(
    'CdnIn',
    'middleware.js',
    'Invalid path provided!',
    { 'x-request-id': res?.locals?.correlationId,
      path,
      ...validation.checks
    }
  )
  return res.status(400).send({
    'PubSub Response': {
      header: {
        code: 400,
        message: 'Path validation checks failed.'
      },
      body: {
        ...validation.checks,
        errors: validation.errors
      }
    }
  })
}

/**
 * Validates that an array of absolute file paths all follow the expected format
 * 
 * Validates each path in the paths array using the same rules as preventInvalidAbsolutePath.
 * Used for bulk file operations (e.g., sequestering multiple images). All paths must pass
 * validation for the request to proceed.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {Array<string>} req.body.paths - Array of absolute file paths to validate
 * 
 * @returns {void} Calls next() if all paths are valid, or sends 400 error with details
 * 
 * @throws {400} Bad Request - One or more paths failed validation
 * 
 * @sideeffects
 * - Reads from: req.body.paths
 * 
 * @example
 * // Valid: ['/user/12345/avatar/image1.png', '/user/12345/avatar/image2.png']
 * // Invalid: ['/invalid/12345/avatar/image.png'] returns 400 with error details
 */
export function preventInvalidAbsolutePathSet(req,res,next) 
{
  const { paths=undefined } = req.body

  if (!Array.isArray(paths) || paths.length === 0) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Missing or invalid path set provided for sequester action.',
      { 'x-request-id': res?.locals?.correlationId, paths }
    )
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 400,
          message: 'Missing or invalid path set provided for sequester action.'
        }
      }
    })
  }

  const errors = []

  for (const path of paths)
  {
    const validation = validateAbsoluteCdnPath(path)
    for (const message of validation.errors) {
      errors.push({ path, message })
    }
  }

  if (errors.length === 0) {
    LogInfo('CdnIn', 'middleware.js', 'All image paths provided passed validation for sequester action. Continuing.', { 'x-request-id': res?.locals?.correlationId, paths })
    return next()
  }

  LogErr(
    'CdnIn',
    'middleware.js',
    'Errors were present in sequester action.',
    { 'x-request-id': res?.locals?.correlationId, errors }
  )
  return res.status(400).send({
    'PubSub Response': {
      header: {
        status: 'Error',
        code: 400,
        message: 'Errors were present in sequester action.'
      },
      body: { errors }
    }
  })

}

/**
 * Handles file deletion by forwarding request to CDN node
 * 
 * Endpoint: POST /api/v1/cdnin/delete
 * 
 * Forwards a file deletion request to the CDN node's sequester endpoint. The CDN node
 * handles the actual file system deletion operation. This is used for removing files
 * from the CDN storage.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {string} res.locals.cdnReqBody.directory - Directory path (from preventInvalidAbsolutePath)
 * @param {string} res.locals.cdnReqBody.filename - Filename (from preventInvalidAbsolutePath)
 * 
 * @returns {void} Sends HTTP response indicating success or failure
 * 
 * @throws {200} Success - File deletion request forwarded successfully
 * @throws {500} Internal Server Error - Failed to communicate with CDN node
 * 
 * @sideeffects
 * - Reads from: res.locals.cdnReqBody, process.env (API_CDN_ADDR, API_CDN_PORT, API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: CDN node /api/v1/cdn/sequester
 * 
 * @example
 * POST /api/v1/cdnin/delete
 * Body: { path: '/user/12345/avatar/image.png' }
 * Response (200): { "PubSub Response": { header: { code: 200, message: "Successfully completed the delete request!" } } }
 */
export async function handleCDNFileDelete(req,res)
{
  const { API_CDN_ADDR, API_CDN_PORT } = process.env

  // Prepping Request
  const REQ_URI = `http://${API_CDN_ADDR}:${API_CDN_PORT}/api/v1/cdn/sequester`
  const REQ_BODY = { ...res.locals.cdnReqBody }
  const REQ_HDRS = {
    headers: {
      'ms-secure-key': process.env.API_MS_SECURE_KEY,
      'x-request-id': res?.locals?.correlationId
    }
  }

  // Attempting Request
  try {
    await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
    LogInfo(
      'CdnIn',
      'middleware.js',
      'Successfully completed the delete request!',
      { 'x-request-id': res?.locals?.correlationId })
    return res.status(200).send({
      'PubSub Response': {
        header: {
          code: 200,
          message: 'Successfully completed the delete request!'
        }
      }
    })
  } catch (err) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Failed to complete the delete request. CDN request rejection.',
      { 'x-request-id': res?.locals?.correlationId, error: err })
    // Response
    return res.status(500).send({
      'PubSub Response': {
        header: {
          code: 500,
          message: 'Failed to complete the delete request. CDN request rejection.'
        },
        err
      }
    })
  }
}

/**
* TODO: Add JSDOC here! IMPLEMENT
*/
/**
 * Performs AI-based image classification and CSAM detection
 * 
 * Analyzes an image buffer using two methods:
 * 1. PDQ (PhotoDNA) hashing for CSAM detection via hash matching
 * 2. AI-based NSFW detection for content classification
 * 
 * Returns a reportability score (0.0 to 1.0) indicating the likelihood that the image
 * should be reported to NCMEC (National Center for Missing & Exploited Children).
 * 
 * @param {Buffer} imageBuffer - Image buffer to analyze
 * 
 * @returns {Promise<Object>} Classification results object with:
 *   - pdq: { hashSuccess, hash, quality, search: { isMatch, distance, knownHash } }
 *   - ai: { label, score } (from NSFW detection)
 *   - ncmecReportScore: Number between 0.0 and 1.0 indicating reportability
 * 
 * @sideeffects
 * - Spawns Python processes: pdq_hash.py, ai_nsfw_detection.py
 * - Logs classification results
 * 
 * @example
 * const results = await performImageClassificationAndScoring(imageBuffer)
 * // Returns: { pdq: {...}, ai: { label: 'nsfw', score: 0.85 }, ncmecReportScore: 0.75 }
 */
export async function performImageClassificationAndScoring(imageBuffer, correlationId = null)
{
  async function performPDQAnalysis()
  {
    // Returns PDQ object
    function peformImagePdqHashing(buffer)
    {
      return new Promise((resolve, reject) => {
        // Make sure the image is available
        if (!buffer) {
          return reject({ success: false, message: 'Invalid image buffer.' })
        }

        // Convert the buffer to a base64 string
        const base64Image = buffer.toString('base64')

        // Spawn the Python process
        const pythonProcess = spawn('python3.10', ['pdq_hash.py'])
        // Output capture
        let stdoutData = ''
        // Error capture
        let stderrData = ''

        // HANDLER: Standard output and error.
        pythonProcess.stdout.on('data', (data) => { stdoutData += data.toString() })
        pythonProcess.stderr.on('data', (data) => { stderrData += data.toString() })
        // HANDLER: On close (exit), wrap up processing.
        pythonProcess.on('close', (code) => {
          // Bad code returned - handle it
          if (code !== 0) {
            LogErr('CdnIn', 'middleware.js', 'Something went wrong with python interaction. This should not happen! FIX!', { stderrData })
            return reject({ success: false, message: 'Something went wrong with python interaction.' })
          }

          // Returns PDQ object
          // { success, pdq_hash, quality }
          return resolve({ success: true, ...JSON.parse(stdoutData.trim()) })
        })

        // Initiate communication with the python script
        // Write the base64 image data to the Python process's stdin.
        pythonProcess.stdin.write(base64Image)
        pythonProcess.stdin.end()
      })
    }

    // Fetching the pdq hashing
    const { success, pdq_hash, quality } = await peformImagePdqHashing(imageBuffer)

    // Function to check for a match against known CSAM hashes
    const DISTANCE_THRESHOLD = 10 + 1
    function findMatchingHash(pdqHash, knownHashes, threshold = DISTANCE_THRESHOLD) {
      // Function to compute Hamming distance between two equal-length arrays
      function hammingDistance(hash1, hash2)
      {
        // Must be matching hash length
        if (hash1.length !== hash2.length)
        { return DISTANCE_THRESHOLD } // return MAX distance to error out (ignore)

        let distance = 0
        for (let i = 0; i < hash1.length; i++)
        {
          if (hash1[i] !== hash2[i])
          { distance++ }
        }

        return distance
      }

      for (const knownHash of knownHashes)
      {
        const distance = hammingDistance(pdqHash, knownHash)

        // Depending on 
        if (distance <= threshold)
        { return { match: true, distance, knownHash } }
      }

      return { match: false }
    }

    // Known illegal content PDQ hashes
    // TODO: Await response from NCMEC for known-hashes
    //       Create demo set for testing
    const knownCSAMHashes = [ [0, 1, 0 , 1, 1, 0] ]

    // Parsing the found hash match
    const { match, distance, knownHash } = findMatchingHash(pdq_hash, knownCSAMHashes, 10)

    // Creating return structure
    const RET = {
      pdq: {
        hashSuccess: success,
        hash: pdq_hash,
        quality
      },
      search: {
        isMatch: match,
        distance,
        knownHash,
      }
    }

    // Returning the PDQ structures
    return RET
  }

  async function performImageNSFWDetection()
  {
    return new Promise((resolve, reject) => {
      // Convert the buffer to a base64 string
      const base64Image = imageBuffer.toString('base64')

      // Spawn the Python process
      const pythonProcess = spawn('python3.10', ['ai_nsfw_detection.py'])
      // Output capture
      let stdoutData = ''
      // Error capture
      let stderrData = ''

      // HANDLER: Standard output and error.
      pythonProcess.stdout.on('data', (data) => { stdoutData += data.toString() })
      pythonProcess.stderr.on('data', (data) => { stderrData += data.toString() })
      // HANDLER: On close (exit), wrap up processing.
      pythonProcess.on('close', (code) => {
        // Bad code returned - handle it
        if (code !== 0) {
          LogErr('CdnIn', 'middleware.js', 'Python err:', stderrData)
          return reject({ success: false, message: 'Something went wrong with python interaction.' })
        }

        // Return AI analysis results
        // { label, score }
        return resolve(JSON.parse(stdoutData.trim()))
      })

      // Initiate communication with the python script
      // Write the base64 image data to the Python process's stdin.
      pythonProcess.stdin.write(base64Image)
      pythonProcess.stdin.end()
    })
  }

  // TODO: Routinely study and adjust thresholds to minimize false reports.
  function determineNCMECReportabilityScore(pdq_res, ai_res)
  {
    const MAX_SCORE = 1.0
    let score = 0.0

    // Check if image is immediately reportable
    // Is the image of reasonable enough hash quality and matching to a found hash?
    const isPdqHashHighMajorityQuality = pdq_res?.pdq?.quality > 50
    const isPdqMatchFound = pdq_res?.search?.isMatch

    // Check if image is found to be NSFW
    const isDeterminedLikelyNsfwByAi = ai_res?.score > 0.75 && ai_res?.label === 'nsfw'

    // ~~~ Figuring reportability score ~~~

    // Increase reportability odds to 100%
    if (isPdqMatchFound && isPdqHashHighMajorityQuality)
    { score += 1.0 }

    // Increase reportability odds by 50%
    if (isPdqMatchFound && !isPdqHashHighMajorityQuality)
    { score += 0.5 }

    // Increase reportability odds by 25% if AI detects NSFW nature
    if (isDeterminedLikelyNsfwByAi)
    { score += 0.25 }

    // Increase reportability odds by 1% per unique user report - capped at 5%
    const MAX_NUUR_SCORE = 0.05
    const numberUniqueOfUserReports = 0 // TODO: Fetch the number of reporting users
    let NUURscore = numberUniqueOfUserReports * 0.01
    score += NUURscore > MAX_NUUR_SCORE ? MAX_NUUR_SCORE : NUURscore  // Ensuring 5% cap

    // Return the final score - capped at 100%
    return score > MAX_SCORE ? MAX_SCORE : score
  }

  // Execute each of the defined functions
  const pdq_res = await performPDQAnalysis()
  const ai_res  = await performImageNSFWDetection()

  // Process the anticipated actions given results
  const ncmecReportScore = determineNCMECReportabilityScore(pdq_res, ai_res)

  // Create return structure
  const RET = {
    pdq: pdq_res,
    ai: ai_res,
    ncmecReportScore
  }

  // Log accordingly
  LogInfo('CdnIn', 'middleware.js', 'Image classification finished. Results:', correlationId ? { 'x-request-id': correlationId, results: RET } : RET)

  // Return results for further processing
  return RET
}

/**
 * Validates that the command is a supported sequester command
 * 
 * Ensures that the 'command' field in the request body is one of the permitted values:
 * 'restrict' or 'restrict_encrypt_log'. Used for file sequestering operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.command - Command to validate
 * 
 * @returns {void} Calls next() if command is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid command provided
 * 
 * @sideeffects
 * - Reads from: req.body.command
 */
export async function preventInvalidCommand(req,res,next)
{
  const { command } = req?.body

  const isValidCommand = command === 'restrict' || command === 'restrict_encrypt_log'

  if (!isValidCommand)
  {
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 400,
          message: 'Invalid command provided.'
        }
      }
    })
  }

  return next()
}

/**
 * Handles file sequestering by forwarding request to CDN node
 * 
 * Endpoint: POST /api/v1/cdnin/sequester
 * 
 * Forwards a file sequestering request to the CDN node. The CDN node handles archiving,
 * encrypting, and deleting files from public access. This is used for legal compliance
 * (NCMEC reporting) when content must be preserved in an encrypted archive.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {Array<string>} req.body.paths - Array of file paths to sequester
 * 
 * @returns {void} Sends HTTP response indicating success or failure
 * 
 * @throws {200} Success - Sequester request forwarded successfully
 * @throws {500} Internal Server Error - Failed to communicate with CDN node
 * 
 * @sideeffects
 * - Reads from: req.body.paths, process.env (API_CDN_ADDR, API_CDN_PORT, API_MS_SECURE_KEY)
 * - Makes HTTP POST request to: CDN node /api/v1/cdn/sequester/image
 * 
 * @example
 * POST /api/v1/cdnin/sequester
 * Body: { paths: ['/user/12345/avatar/image1.png', '/user/12345/avatar/image2.png'] }
 * Response (200): { "PubSub Response": { header: { code: 200, message: "Successfully completed the sequester request!" }, body: [...] } }
 */
export async function handleCDNSequester(req,res)
{
  // Prepping Request
  const { API_CDN_ADDR, API_CDN_PORT, API_MS_SECURE_KEY } = process.env
  const REQ_URI = `http://${API_CDN_ADDR}:${API_CDN_PORT}/api/v1/cdn/sequester/image`
  const REQ_BODY = { paths: req?.body?.paths }
  const REQ_HDRS = { headers: { 'ms-secure-key': API_MS_SECURE_KEY, 'x-request-id': res?.locals?.correlationId } }

  // Attempting Request
  try {
    let response = await axios.post(REQ_URI, REQ_BODY, REQ_HDRS)
    const payloadToReturn = response?.data['PubSub Response']?.body

    LogInfo('CdnIn', 'middleware.js', 'Successfully completed the sequester request!', { 'x-request-id': res?.locals?.correlationId })

    return res.status(200).send({
      'PubSub Response': {
        header: { code: 200, message: 'Successfully completed the sequester request!' },
        body: payloadToReturn
      }
    })
  } catch (err) {
    LogErr(
      'CdnIn',
      'middleware.js',
      'Failed to complete the sequester request. CDN request rejection.',
      { 'x-request-id': res?.locals?.correlationId, error: err })
    // Response
    return res.status(500).send({
      'PubSub Response': {
        header: {
          code: 500,
          message: 'Failed to complete the sequester request. CDN request rejection.'
        },
        err
      }
    })
  }
}

// ----- DEVELOPMENT ENDPOINTS FOR TESTING PURSPOSES -----

/**
 * Debug endpoint: Converts uploaded image to hex-encoded buffer string
 * 
 * Endpoint: POST /api/vX/cdnin/debug/imageToBuffer (development only)
 * 
 * Development-only endpoint for testing image buffer conversion. Converts the uploaded
 * image file to a hex-encoded string representation.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {Object} req.files.imageFile - Uploaded image file
 * @param {Buffer} req.files.imageFile.data - Image file buffer
 * 
 * @returns {void} Sends HTTP response with hex-encoded buffer
 * 
 * @throws {200} Success - Returns hex-encoded buffer string
 * 
 * @sideeffects
 * - Reads from: req.files.imageFile.data
 * 
 * @example
 * POST /api/vX/cdnin/debug/imageToBuffer
 * Response (200): { "PubSub Response": { debug: { image_buffer: "ffd8ffe0..." } } }
 */
export function debug_ImageToBuffer(req, res)
{
  // Parse the image file
  const { imageFile } = req?.files

  // Check if parsing worked ideally
  console.log({ 'x-request-id': res?.locals?.correlationId, imageFile })

  return res.status(200).send({
    'PubSub Response': {
      debug: {
        image_buffer: Buffer.from(imageFile.data).toString('hex')
      }
    }
  })
}

/**
 * Debug endpoint: Performs image classification and scoring
 * 
 * Endpoint: POST /api/vX/cdnin/debug/imageClassificationAndScoring (development only)
 * 
 * Development-only endpoint for testing image classification and CSAM detection.
 * Uploads an image and returns the full classification results including PDQ hashing,
 * AI-based NSFW detection, and NCMEC reportability score.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {Object} req.files.imageFile - Uploaded image file
 * @param {Buffer} req.files.imageFile.data - Image file buffer
 * 
 * @returns {void} Sends HTTP response with classification results
 * 
 * @throws {200} Success - Returns classification results
 * 
 * @sideeffects
 * - Reads from: req.files.imageFile.data
 * - Calls: performImageClassificationAndScoring
 * 
 * @example
 * POST /api/vX/cdnin/debug/imageClassificationAndScoring
 * Response (200): { "PubSub Response": { debug: { pdq: {...}, ai: {...}, ncmecReportScore: 0.75 } } }
 */
export async function debug_ImageClassificationAndScoring(req, res)
{
  // Parse request
  const imageFile = req?.files?.imageFile

  // Fetch results of classification and scoring
  const results = await performImageClassificationAndScoring(imageFile?.data, res?.locals?.correlationId)

  // Return results
  return res.status(200).send({
    'PubSub Response': {
      header: {
        stat: 'OK',
        message: 'Returning debug data'
      },
      data: {
        ...results
      }
    }
  })
}
