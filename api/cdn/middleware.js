// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// OS Dep
import fs from 'fs'
import path from 'path'
import os from 'os'
import crypto from 'crypto'
import { spawnSync } from 'child_process'
import readline from 'readline'
import dotenv from 'dotenv/config' // eslint-disable-line no-unused-vars
// Module Dep
import { LogErr, LogInfo } from './ps_modules/LogMessage_t.js'

// Filesystem roots (container paths)
// - MEDIA_ROOT: user-generated content (writable, mounted volume in deploy)
// - ASSETS_ROOT: default/static assets (baked into the image)
// - SEALED_ROOT: encrypted/sequestered archives (writable, mounted volume)
const MEDIA_ROOT  = '/pubsub-ugc'
const ASSETS_ROOT = '/usr/src/app/default_assets'
const SEALED_ROOT = '/pubsub-ugc-sequestered'
const LOG_ROOT    = `${SEALED_ROOT}/logs`
const MAX_XUID = 18446744073709551615n

function isAbsPath(p) {
  return String(p || '').startsWith('/')
}

function mustBeUnder(abs, root) {
  return abs === root || abs.startsWith(root + path.sep)
}

function normalizeAbs(p) {
  return path.normalize(String(p || ''))
}

function isUnsigned64BitInteger(value) {
  const normalized = String(value || '').trim()
  if (!/^\d+$/.test(normalized)) return false

  try {
    const parsed = BigInt(normalized)
    return parsed >= 0n && parsed <= MAX_XUID
  } catch {
    return false
  }
}

function parseRelativeDirectoryTokens(directory) {
  if (typeof directory !== 'string') return null

  const tokens = directory.split('/').filter(token => token.length > 0)
  if (tokens.length !== 3) return null

  const [context, xuid, type] = tokens
  return { context, xuid, type }
}

function resolveAbsDestinationForLink(destinationAbs) {
  const abs = normalizeAbs(destinationAbs)
  // CDN is a raw FS op surface: it must only WRITE links under the UGC mount.
  if (!isAbsPath(abs) || !mustBeUnder(abs, MEDIA_ROOT)) throw new Error('invalid destination')
  return abs
}

function resolveAbsSourceForLink(sourceAbs) {
  const abs = normalizeAbs(sourceAbs)
  // CDN may READ from UGC or baked assets.
  if (!isAbsPath(abs)) throw new Error('invalid source')
  const ok = mustBeUnder(abs, MEDIA_ROOT) || mustBeUnder(abs, ASSETS_ROOT)
  if (!ok) throw new Error('invalid source')
  return abs
}

/**
 * CDN middleware functions for file system operations
 * 
 * This module provides middleware functions for the CDN node, handling file uploads,
 * symbolic link creation, file deletion, permission management, and image sequestering
 * for legal compliance (NCMEC reporting).
 * 
 * @module cdn/middleware
 */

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
 * 
 * @example
 * // Valid: Both source and destination provided
 * // Invalid: Missing either field returns 400
 */
export function preventMissingFields(req,res,next) {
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

// TODO: Consider implementing default return images on fail (question mark or something similar)
// export function retrieveLatestImage(req, res) {
//   const { xuid, context, type } = req?.params
//   // const userImageDir = context === 'user' && path.join('/', 'pubsub-media', 'user', xuid, 'avatar')
//   // const cardImageDir = context === 'card' && path.join('/', 'pubsub-media', 'card', xuid, 'icon')
//   const imageDir = path.join('/', 'pubsub-media', context, xuid, type)

//   try {
//     const files = fs.readdirSync(imageDir)

//     // Check if any files were returned given the specified directory path
//     if (!files.length) {
//       return res.status(404).send({
//         'PubSub Response': {
//           header: {
//             status: 'Error',
//             code: 404,
//             message: `No files found for specified ${context} ID.`
//           }
//         }
//       })
//     }

//     // Fetch latest image for specified content
//     const latestFile = files
//       .map(fileName => ({
//           name: fileName,
//           time: fs.statSync(path.join(imageDir, fileName)).mtime.getTime()
//       }))
//       .sort((a, b) => b.time - a.time)[0]

//     // Return the data to complete the request
//     return res.sendFile(path.join(imageDir, latestFile.name))

//   } catch (err) {
//     LogErr('CDN', 'middleware.js', 'Something went wrong looking for user-specified image content.', err)
//     return res.status(500).send({
//       'PubSub Response': {
//         header: {
//           status: 'Error',
//           code: 500,
//           message: 'Something went wrong attempting to fetch images.'
//         }
//       }
//     })
//   }
// }

// function with default behavior (latest file)
// export function performSymbolicLink(req, res) {
//   const { xuid, context, type } = req?.params
//   const imageDir = path.join('/', 'pubsub-media', context, xuid, type)

//   try {
//     const files = fs.readdirSync(imageDir)

//     // Check if any files were returned given the specified directory path
//     if (!files.length) {
//       return res.status(404).send({
//         'PubSub Response': {
//           header: {
//             status: 'Error',
//             code: 404,
//             message: `No files found for specified ${context} ID.`
//           }
//         }
//       })
//     }

//     // Fetch latest image for specified content
//     const latestFile = files
//       .map(fileName => ({
//           name: fileName,
//           time: fs.statSync(path.join(imageDir, fileName)).mtime.getTime()
//       }))
//       .sort((a, b) => b.time - a.time)[0]

//     // Once the latest file is found, update the symbolic link for it
//     const linkPath = path.join('/', 'pubsub-media', context, xuid, type, 'latest.png')
//     const filePath = path.join(imageDir, latestFile.name)

//     // Establish symbolic link
//     fs.symlinkSync(filePath, linkPath, 'file'); // updates "latest" link to the newest image

//   } catch (err) {
//     LogErr('CDN', 'middleware.js', 'Something went wrong looking for user-specified image content.', err)
//     return res.status(500).send({
//       'PubSub Response': {
//         header: {
//           status: 'Error',
//           code: 500,
//           message: 'Something went wrong attempting to fetch images.'
//         }
//       }
//     })
//   }
// }

/**
 * Ensures the destination directory exists before creating symbolic links
 * 
 * Checks if the directory for the destination path exists. If not, creates it
 * recursively. This ensures symbolic links can be created without errors.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.destination - Destination path for symbolic link
 * 
 * @returns {void} Calls next() after ensuring directory exists
 * 
 * @sideeffects
 * - Reads from: req.body.destination
 * - Writes to: File system (creates directory recursively if missing)
 * 
 * @example
 * // Creates /pubsub-media/user/12345/avatar if it doesn't exist
 */
export function ensureDirectoryExists (req, res, next) {
  const { destination } = req?.body

  let filePath
  try {
    filePath = resolveAbsDestinationForLink(destination)
  } catch (error) {
    LogErr('CDN', 'middleware::preventMissingDirectory', `Invalid destination path.`, { 'x-request-id': res?.locals?.correlationId, error })
    return res.status(400).send({
      'PubSub Response': {
        header: {
          code: 400,
          message: 'Invalid destination path.'
        }
      }
    })
  }
  const directoryPath = path.dirname(filePath)
  const isDirExist = fs.existsSync(directoryPath)

  // If directory does not exist, create it so that symbolic link can be established 
  if (!isDirExist) {
    try {
      fs.mkdirSync(directoryPath, { recursive: true })
      LogInfo('CDN', 'middleware::preventMissingDirectory', `Directory did not exist - created it.`, { 'x-request-id': res?.locals?.correlationId })
    } catch (error) {
      LogErr('CDN', 'middleware::preventMissingDirectory', `Failed to create directory due to system error.`, { 'x-request-id': res?.locals?.correlationId, error })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code: 500,
            message: 'Failed to create directory due to system error.'
          },
          error
        }
      })
    }
  }

  // Directory exists, continue per ususal
  return next()
}

/**
 * Removes an existing symbolic link at the destination path if it exists
 * 
 * Checks if a symbolic link already exists at the destination path and removes it
 * to allow creation of a new link. Silently handles the case where no link exists.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.destination - Destination path for symbolic link
 * 
 * @returns {void} Calls next() after clearing existing link (if any)
 * 
 * @sideeffects
 * - Reads from: req.body.destination
 * - Writes to: File system (removes existing symbolic link)
 * 
 * @example
 * // Removes existing /pubsub-media/user/12345/avatar/latest.png if it exists
 */
export function clearAlreadyExistingSymbolicLink (req, _, next) {
  const { destination } = req?.body
  const destinationPath = resolveAbsDestinationForLink(destination)

  try {
    fs.lstatSync(destinationPath)
    fs.rmSync(destinationPath, { force: true })
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }

  return next()
}

/**
 * Creates a symbolic link from source to destination path
 * 
 * Endpoint: POST /api/v1/cdn/create/link
 * 
 * Creates a symbolic link in the file system pointing from the source file to the
 * destination path. This is used to create "latest" links (e.g., latest.png) that
 * point to the most recent uploaded image.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {string} req.body.source - Source file path (absolute path within /pubsub-media)
 * @param {string} req.body.destination - Destination path for symbolic link
 * 
 * @returns {void} Sends HTTP response indicating success or failure
 * 
 * @throws {200} Success - Symbolic link created successfully
 * @throws {500} Internal Server Error - Failed to create symbolic link
 * 
 * @sideeffects
 * - Reads from: req.body.source, req.body.destination
 * - Writes to: File system (creates symbolic link)
 * 
 * @example
 * POST /api/v1/cdn/create/link
 * Body: { source: '/user/12345/avatar/image123.png', destination: '/user/12345/avatar/latest.png' }
 * Response (200): { "PubSub Response": { header: { status: "OK", code: 200, message: "Symbolic link established!" } } }
 */
export function performSymbolicLink(req, res) {
  const { source, destination } = req?.body

  let sourcePath, destinationPath
  try {
    // CDN is intentionally dumb: it expects absolute filesystem paths for link ops.
    sourcePath = resolveAbsSourceForLink(source)
    destinationPath = resolveAbsDestinationForLink(destination)
  } catch (error) {
    LogErr('CDN', 'middleware.js::performSymbolicLink', 'Invalid source/destination for link.', { 'x-request-id': res?.locals?.correlationId, error })
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 400,
          message: 'Invalid source/destination for link.'
        }
      }
    })
  }
  
  try {
    // Atomic-ish replace to avoid EEXIST and avoid a "missing latest" window:
    // - create temp symlink in same directory
    // - rename it over destination (on Linux, rename replaces)
    // - fallback to rm + rename if the platform won't replace
    const destDir = path.dirname(destinationPath)
    const tmpPath = path.join(destDir, `.tmp-link-${process.pid}-${Date.now()}`)

    try { fs.rmSync(tmpPath, { force: true }) } catch {}
    fs.symlinkSync(sourcePath, tmpPath, 'file')

    try {
      fs.renameSync(tmpPath, destinationPath)
    } catch (_e) {
      try { fs.rmSync(destinationPath, { force: true }) } catch {}
      fs.renameSync(tmpPath, destinationPath)
    }

    LogInfo('CDN', 'middleware.js::performSymbolicLink', 'Symbolic link success!')
    return res.status(200).send({
      'PubSub Response': {
        header: {
          status: 'OK',
          code: 200,
          message: 'Symbolic link established!'
        }
      }
    })
  } catch (error) {
    LogErr('CDN', 'middleware.js::performSymbolicLink', 'Could not create symbolic-link.', { 'x-request-id': res?.locals?.correlationId, error })
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: 'Symbolic link could not be established.'
        }
      }
    })
  }
}

/**
 * Validates directory path structure for CDN operations
 * 
 * Validates that the directory path follows the expected format: `{context}/{xuid}/{type}`.
 * Ensures context is valid ('card', 'user', 'attachment'), xuid is a valid integer within
 * range (0 to 18446744073709551615), and type is valid ('icon', 'avatar', 'banner', 'attachment').
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.directory - Directory path to validate (e.g., 'user/12345/avatar')
 * 
 * @returns {void} Calls next() if directory is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Invalid context, xuid, or type in directory path
 * 
 * @sideeffects
 * - Reads from: req.body.directory
 * 
 * @example
 * // Valid: 'user/12345/avatar', 'card/67890/icon'
 * // Invalid: 'invalid/12345/avatar' returns 400
 */
export function preventInvalidReqDirectory(req, res, next) {
  const { directory } = req?.body
  const parsedDirectory = parseRelativeDirectoryTokens(directory)
  const acceptableContext = ['card', 'user', 'attachment']
  const acceptableTypes = ['icon', 'avatar', 'banner', 'attachment']

  const directoryValid = acceptableContext.includes(parsedDirectory?.context)
  const xuidValid = isUnsigned64BitInteger(parsedDirectory?.xuid)
  const typeValid = acceptableTypes.includes(parsedDirectory?.type)

  if (!directoryValid || !xuidValid || !typeValid) {
    // Log
    LogErr(
      'CDN',
      'middleware.js',
      'Invalid context/xuid/type was provided. Rejecting request.',
      { 'x-request-id': res?.locals?.correlationId })
    // Response
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 400,
          message: 'Invalid context/xuid/type was provided. Rejecting request.',
          pid: process.pid
        }
      }
    })
  }
  next()
}

/**
 * Validates that a filename is provided in the request body
 * 
 * Ensures that the `filename` field is present in the request body. This is used
 * for file upload and file operation endpoints.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} [req.body.filename] - Filename to validate
 * 
 * @returns {void} Calls next() if filename is present, or sends 400 error
 * 
 * @throws {400} Bad Request - Missing filename in request body
 * 
 * @sideeffects
 * - Reads from: req.body.filename
 * 
 * @example
 * // Valid: filename provided
 * // Invalid: filename undefined returns 400
 */
export function preventInvalidReqFilename(req, res, next) {
  // Retrieving file name
  const { filename = undefined } = req?.body

  const normalizedFilename = typeof filename === 'string' ? filename.trim() : ''
  const isFilenameValid = normalizedFilename.length > 0
    && !normalizedFilename.includes('/')
    && !normalizedFilename.includes('\\')

  if (!isFilenameValid) {
    // Log
    LogErr(
      'CDN',
      'middleware.js',
      'Invalid filename provided. Rejecting the request.')
    // Response
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 400,
          message: 'Invalid filename provided. Rejecting the request.',
          pid: process.pid
        }
      }
    })
  }

  // let errors = []
  // filename === undefined && errors.push('No filename provided!') // In the future, update with more requirements

  return next()
}

/**
 * Validates that an image buffer is provided in the request body
 * 
 * Ensures that the `buffer` field is present and not empty. Currently performs
 * basic existence check; future implementation should validate buffer structure
 * and format.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string|Buffer} [req.body.buffer] - Image buffer to validate
 * 
 * @returns {void} Calls next() if buffer is valid, or sends 400 error
 * 
 * @throws {400} Bad Request - Missing or empty buffer
 * 
 * @todo Implement buffer structure validation (magic bytes, format checks)
 * 
 * @sideeffects
 * - Reads from: req.body.buffer
 * 
 * @example
 * // Valid: buffer provided and not empty
 * // Invalid: buffer undefined or empty string returns 400
 */
export function preventInvalidBuffer(req, res, next) {
  const {
    buffer = undefined
  } = req?.body
  // TODO: Check if null...
  if (buffer === undefined || buffer === "") {
    // Log
    LogErr(
      'CDN',
      'middleware.js',
      'Invalid image buffer provided. Rejecting the request.',
      { 'x-request-id': res?.locals?.correlationId })
    // Response
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 400,
          message: 'Invalid image buffer provided. Rejecting the request.',
          pid: process.pid
        }
      }
    })
  }
  next()
}

/**
 * Converts base64-encoded image buffer to Buffer
 * 
 * Converts the base64-encoded buffer string from the request body into a Buffer
 * and stores it in res.locals.ImageBuffer for subsequent file system operations.
 * Buffer extends Uint8Array and works directly with fs.writeFileSync.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.buffer - Base64-encoded image buffer string
 * 
 * @returns {void} Calls next() after conversion
 * 
 * @sideeffects
 * - Reads from: req.body.buffer
 * - Writes to: res.locals.ImageBuffer (Buffer object, compatible with fs.writeFileSync)
 * 
 * @example
 * // Converts base64 string to Buffer
 */
export function imageBufferUint8Conversion(req, res, next) {
  const { buffer } = req?.body
  // Buffer extends Uint8Array and works directly with fs.writeFileSync
  // No need to convert to Uint8Array
  res.locals.ImageBuffer = Buffer.from(buffer, 'base64')
  return next()
}

/**
 * Writes image buffer to the file system
 * 
 * Endpoint: POST /api/v1/cdn/upload/image
 * 
 * Writes the image buffer (from res.locals.ImageBuffer) to the file system at the
 * specified directory and filename. Creates the directory recursively if it doesn't
 * exist. Returns the absolute path and HTTP/HTTPS links to the uploaded file.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {string} req.body.filename - Filename for the uploaded image
 * @param {string} req.body.directory - Directory path (e.g., 'user/12345/avatar')
 * 
 * @param {Buffer} res.locals.ImageBuffer - Image buffer to write (from imageBufferUint8Conversion)
 * 
 * @returns {void} Sends HTTP response with file path and links, or error
 * 
 * @throws {200} Success - Image written successfully, returns file path and links
 * @throws {400} Bad Request - File write failed or file doesn't exist after write
 * @throws {500} Internal Server Error - Failed to create directory or write file
 * 
 * @sideeffects
 * - Reads from: req.body.filename, req.body.directory, res.locals.ImageBuffer, process.env (API_CDN_ADDR, API_CDN_PORT)
 * - Writes to: File system (creates directory if needed, writes image file)
 * 
 * @example
 * POST /api/v1/cdn/upload/image
 * Body: { filename: 'image123.png', directory: 'user/12345/avatar', buffer: 'ffd8ffe0...' }
 * Response (200): { "PubSub Response": { header: { status: 200, message: "Image upload success!" }, body: { domain: "...", directory: "...", filename: "...", absPath: "/..." } } }
 */
export function writeToFileSystem(req, res) {
  const {
    filename = undefined,
    directory = undefined
  } = req?.body

  const normalizedDirectory = String(directory || '').replace(/^\/+/, '')
  const directoryComplete = normalizeAbs(path.join(MEDIA_ROOT, normalizedDirectory))
  const filePath = normalizeAbs(path.join(directoryComplete, String(filename || '')))

  if (!mustBeUnder(directoryComplete, MEDIA_ROOT) || !mustBeUnder(filePath, directoryComplete)) {
    LogErr('CDN', 'middleware::writeToFileSystem', 'Invalid directory or filename provided.', { 'x-request-id': res?.locals?.correlationId, directory, filename })
    return res.status(400).send({
      'PubSub Response': {
        header: {
          status: 400,
          message: 'Invalid directory or filename provided.',
          pid: process.pid
        }
      }
    })
  }

  // If the directory does not exist, create it!
  if (!fs.existsSync(directoryComplete))
  {
    try {
      fs.mkdirSync(directoryComplete, { recursive: true })
      LogInfo(
        'CDN',
        'middleware.js',
        'Successfully created directory.',
        { 'x-request-id': res?.locals?.correlationId }
      )
    } catch (error) {
      LogErr(
        'CDN',
        'middleware.js',
        'Failed to create directory.',
        error
      )
      return res.status(500).send({
        'PubSub Response': {
          header: {
            status: 500,
            message: 'Failed to create directory.',
            pid: process.pid
          },
          payload: error
        }
      })
    }
  }

  // Synchronously write to file system
  try {
    fs.writeFileSync(filePath, res?.locals?.ImageBuffer)
    LogInfo(
      'CDN',
      'middleware.js',
      'Successfully written image to CDN.',
      { 'x-request-id': res?.locals?.correlationId }
    )
  } catch (err) {
    LogErr(
      'CDN',
      'middleware.js',
      'Failed to write to filesystem.',
      err
    )
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 500,
          message: 'Failed to write to filesystem.',
          pid: process.pid
        },
        payload: err
      }
    })
  }

  // Return status
  if (fs.existsSync(filePath)) {
    const { API_CDN_ADDR, API_CDN_PORT } = process.env
    const logData = {
      domain: API_CDN_ADDR,
      directory,
      filename,
      absPath: '/' + directory + '/' + filename,
      httpLink: `http://${API_CDN_ADDR}:${API_CDN_PORT}/${directory}/${filename}`,
      httpsLink: `https://${API_CDN_ADDR}:${API_CDN_PORT}/${directory}/${filename}`
    }
    LogInfo('CDN', 'middleware::writeToFileSystem', 'Success output data.', logData)
    res.status(200).send({
      'PubSub Response': {
        header: {
          status: 200,
          message: 'Image upload success!',
          pid: process.pid
        },
        body: {
          domain: API_CDN_ADDR,
          directory,
          filename,
          absPath: '/' + directory + '/' + filename
        }
      }
    })
  } else {
    LogErr('CDN', 'middleware::writeToFileSystem', 'Image upload failed!', { 'x-request-id': res?.locals?.correlationId })
    res.status(400).send({
      'PubSub Response': {
        header: {
          status: 400,
          message: 'Image upload failed!',
          pid: process.pid
        }
      }
    })
  }
}

/**
 * Updates file permissions on the file system
 * 
 * Changes file permissions for a single file or recursively for all files in a directory.
 * Supports two permission modes: restricted (0o000) or public (0o777). If filename is '*',
 * applies permissions recursively to all files in the directory.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {string} req.body.filename - Filename to update, or '*' for recursive update
 * @param {string} req.body.directory - Directory path
 * @param {boolean} [req.body.restrict] - If true, sets permissions to 0o000 (restricted), otherwise 0o777 (public)
 * 
 * @returns {void} Sends HTTP response indicating success or failure
 * 
 * @throws {200} Success - Permissions updated successfully
 * @throws {500} Internal Server Error - Failed to update permissions
 * 
 * @sideeffects
 * - Reads from: req.body.filename, req.body.directory, req.body.restrict
 * - Writes to: File system (updates file permissions)
 * 
 * @example
 * // Restrict single file: { filename: 'image.png', directory: 'user/12345/avatar', restrict: true }
 * // Restrict directory: { filename: '*', directory: 'user/12345/avatar', restrict: true }
 */
export function chmodFileOnSystem (req, res)
{
  // Guaranteed populated given prior req middleware
  const { filename, directory, restrict } = req?.body

  // Helpful variables
  const chmod = restrict ? 0o000 : 0o777
  const isRecursiveUpdate     = filename === '*'
  const directoryAbsolutePath = path.join(MEDIA_ROOT, directory) // resolved absolute path to directory

  // Defining functions
  const handleRecursiveFileUpdates = () => {
    // Define recursive update
    const chmodRecursiveSync = (dirPath, mode) => {
      // Change the mode for the current directory
      fs.chmodSync(dirPath, mode)
  
      // Read all items in the directory
      const files = fs.readdirSync(dirPath)
  
      let update_errors = []
      files.forEach(file => {
        const filePath = path.join(dirPath, file)
        const stats    = fs.statSync(filePath)
  
        if (stats.isDirectory()) {
          // If it's a directory, recurse into it
          chmodRecursiveSync(filePath, mode)
        } else {
          // If it's a file, change its mode
          try { fs.chmodSync(filePath, mode) } catch (err) { update_errors.push(err) }
        }
      })

      const isSuccess = update_errors.length === 0
      return isSuccess
    }

    // Resurive update strategy
    const isSuccess = chmodRecursiveSync(directoryAbsolutePath, chmod)

    // Handle status
    if (!isSuccess) {
      throw 'Failed to recursively update files within a directory.'
    }
  }

  const handleNonResursiveFileUpdates = () => {
    // Getting the absolute path for updating
    const filePath = path.join(path.resolve('/'), directoryAbsolutePath, filename)

    // Perform actions
    try
    { fs.chmodSync(filePath, chmod) } 
    catch (err)
    { throw 'Failed to update file permissions.', err }
  }

  // Executing & handling thrown exceptions
  try {
    // Do stuff
    if (isRecursiveUpdate)
      handleRecursiveFileUpdates()
    else
      handleNonResursiveFileUpdates()

    // Assume chill and return
    return res.status(200).send({
      'PubSub Response': {
        header: {
          status: 'Success',
          code: 200,
          message: `Permissions updated successfully for (${directoryAbsolutePath + '/' + filename}) to (0o${chmod.toString(8)})`
        }
      }
    })
  } catch (err) {
    return res.status(500).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 500,
          message: err
        }
      }
    })
  }
}

/**
 * Deletes files or directories from the file system
 * 
 * Endpoint: POST /api/v1/cdn/delete
 * 
 * Deletes a single file or recursively deletes all files in a directory. If filename
 * is '*', recursively deletes the entire directory. Validates that the directory exists
 * before attempting deletion.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {string} req.body.filename - Filename to delete, or '*' for recursive directory deletion
 * @param {string} req.body.directory - Directory path
 * 
 * @returns {void} Sends HTTP response indicating success or failure
 * 
 * @throws {200} Success - File(s) deleted successfully
 * @throws {400} Bad Request - Errors occurred during deletion
 * @throws {500} Internal Server Error - Directory does not exist
 * 
 * @sideeffects
 * - Reads from: req.body.filename, req.body.directory
 * - Writes to: File system (deletes file or directory)
 * 
 * @example
 * // Delete single file: { filename: 'image.png', directory: 'user/12345/avatar' }
 * // Delete directory: { filename: '*', directory: 'user/12345/avatar' }
 */
export function deleteFromFilesystem(req, res) {
  // Guaranteed populated given prior req middleware
  const { filename, directory } = req?.body

  // Determining actual path relative to file system
  const directoryAbsolutePath = path.join(MEDIA_ROOT, directory)

  { // Phase 1: Reject non-existent dir requests
    // Reject non-existent dir requests
    const isDirExist = fs.existsSync(directoryAbsolutePath)
    if (!isDirExist) {
      LogErr(
        'CDN',
        'middleware.js',
        'Directory specified does not exist. Rejecting request.')
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code: 500,
            message: 'Directory specified does not exist. Rejecting request.'
          }
        }
      })
    }
  }

  const errors = []

  { // Phase 2: Handle recursive deletions first
    if (filename === '*') {
      // Forcibly delete the directory recursivly
      fs.rmSync(directoryAbsolutePath, { recursive: true, force: true })

      // Get existence
      const isSuccess = !fs.existsSync(directoryAbsolutePath)

      // Handle status
      if (!isSuccess) {
        LogInfo(
          'CDN',
          'middleware.js',
          'Failed to delete directory contents recursively!',
          { 'x-request-id': res?.locals?.correlationId }
        )
        errors.push('Failed to recursively delete directory...')
      }
    }
  }

  { // Phase 3: Handle regular files
    if (filename !== '*') {
      // Forcibly delete the directory recursivly
      fs.rmSync(directoryAbsolutePath + `/${filename}`)

      // Get existence
      const isSuccess = !fs.existsSync(directoryAbsolutePath + `/${filename}`)

      // Handle status
      if (!isSuccess) {
        LogInfo(
          'CDN',
          'middleware.js',
          'Failed to delete file!'
        )
        errors.push('Failed to delete file!')
      }
    }
  }

  { // Phase 4: Handle error checks
    // Prep response
    const errorsPresent = errors.length > 0
    const statCode = errorsPresent ? 500 : 200
    const header = {
      code: statCode,
      message: statCode === 200 ? 'Success' : 'Fail'
    }
    const body = { errors }
    // Send
    return res.status(statCode).send({
      'PubSub Response': {
        header,
        body
      }
    })
  }
}

/**
 * Validates that the specified directory exists on the file system
 * 
 * Ensures that the directory path specified in the request body exists before
 * performing operations on it. Used for file deletion and permission operations.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.directory - Directory path to validate
 * 
 * @returns {void} Calls next() if directory exists, or sends 500 error
 * 
 * @throws {500} Internal Server Error - Directory does not exist
 * 
 * @sideeffects
 * - Reads from: req.body.directory
 * 
 * @example
 * // Valid: Directory exists
 * // Invalid: Directory missing returns 500
 */
export function preventMissingDirectory (req,res,next)
{
  // Guaranteed populated given prior req middleware
  const { directory } = req?.body

  // Determining actual path relative to file system
  const directoryAbsolutePath = path.join(MEDIA_ROOT, directory)

  { // Phase 1: Reject non-existent dir requests
    // Reject non-existent dir requests
    const isDirExist = fs.existsSync(directoryAbsolutePath)
    if (!isDirExist) {
      LogErr(
        'CDN',
        'middleware.js',
        'Directory specified does not exist. Rejecting request.')
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code: 500,
            message: 'Directory specified does not exist. Rejecting request.'
          }
        }
      })
    }
  }
  
  return next()
}

/**
 * Validates that the specified file exists on the file system
 * 
 * Ensures that the file specified in the request body exists before performing
 * operations on it. Skips validation if filename is '*' (recursive operations).
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.body.filename - Filename to validate, or '*' to skip
 * @param {string} req.body.directory - Directory path
 * 
 * @returns {void} Calls next() if file exists or filename is '*', or sends 500 error
 * 
 * @throws {500} Internal Server Error - File does not exist
 * 
 * @sideeffects
 * - Reads from: req.body.filename, req.body.directory
 * 
 * @example
 * // Valid: File exists or filename is '*'
 * // Invalid: File missing returns 500
 */
export function preventMissingFile (req,res,next)
{
  // Guaranteed populated given prior req middleware
  const { filename, directory } = req?.body

  // recursive filenames are legitamate for recursive directory operations
  if (filename === '*')
    return next()

  // Determining actual path relative to file system
  const fileAbsolutePath = path.join(MEDIA_ROOT, directory + filename)

  { // Phase 1: Reject non-existent dir requests
    // Reject non-existent dir requests
    const isFileExist = fs.existsSync(fileAbsolutePath)

    if (!isFileExist) {
      LogErr(
        'CDN',
        'middleware.js',
        'File specified does not exist. Rejecting request.',
        { 'x-request-id': res?.locals?.correlationId })
      return res.status(500).send({
        'PubSub Response': {
          header: {
            code: 500,
            message: 'File specified does not exist. Rejecting request.'
          }
        }
      })
    }
  }
  
  return next()
}

/**
 * Prevents access to restricted files based on file permissions
 * 
 * Middleware for GET requests that checks file permissions. If a file has permissions
 * set to 0o000 (restricted), it returns a 404 error to prevent unauthorized access.
 * This is used to hide restricted content from public access.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.method - HTTP method (only applies to GET)
 * @param {string} req.path - Request path (relative to /pubsub-media)
 * 
 * @returns {void} Calls next() if file is accessible, or sends 404 for restricted files
 * 
 * @throws {404} Not Found - File is restricted (permissions 0o000) or doesn't exist
 * 
 * @sideeffects
 * - Reads from: req.method, req.path
 * - Reads from: File system (checks file permissions)
 * 
 * @example
 * // Valid: File has public permissions (not 0o000)
 * // Invalid: File has restricted permissions (0o000) returns 404
 */
export function preventInvalidPermissionToView (req,res,next)
{
  // Only GET should have this check
  if (req.method !== 'GET') return next()

  // Resolve request paths against known roots and reject any escape attempts.
  const relPath = String(req?.path || '/')
  const ugcPath = normalizeAbs(path.join(MEDIA_ROOT, relPath))
  const defPath = normalizeAbs(path.join(ASSETS_ROOT, relPath))

  if (!mustBeUnder(ugcPath, MEDIA_ROOT) || !mustBeUnder(defPath, ASSETS_ROOT)) {
    return res.status(404).send('404 - Not found.')
  }

  let filePath = null
  try {
    if (fs.existsSync(ugcPath)) filePath = ugcPath
    else if (fs.existsSync(defPath)) filePath = defPath
    else return next() // allow downstream static middleware to 404
  } catch {
    return next()
  }

  try {
    const stats = fs.statSync(filePath)
    const mode = stats.mode & 0o777 // extract permission bits
    if (mode === 0) return res.status(404).send('404 - Not found.')
  } catch {
    return res.status(404).send('404 - Not found.')
  }

  // Continue
  next()
}

// ############## SEQUESTER SECTION START ##############
// System-level Helpers
const ensureDir = (p) => { if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true }) }
const safeAbs = (imgPath) => {
  const p = path.normalize(path.join(MEDIA_ROOT, imgPath))
  if (!p.startsWith(MEDIA_ROOT + path.sep)) throw new Error('refusing to read outside MEDIA_ROOT')
  return p
}
const removeFile = (abs) => { try { fs.rmSync(abs) } catch {} return !fs.existsSync(abs) }

// Action Helpers
function logFilePathFor (date = new Date()) {
  const y = date.getUTCFullYear(), m = String(date.getUTCMonth()+1).padStart(2,'0'), d = String(date.getUTCDate()).padStart(2,'0')
  return path.join(LOG_ROOT, `access-${y}${m}${d}.jsonl`)
}
// PULL view records for a specific file (since file birthdate)
// kept for sequester/audit workflows (not always referenced directly)
// eslint-disable-next-line no-unused-vars
async function fetchMetaDataFromLogFile(absPath, { limit = Infinity } = {}) {
  if (!fs.existsSync(LOG_ROOT)) return []

  const dateKey = d => d.toISOString().slice(0,10).replace(/-/g,'')
  const startKey = dateKey(fs.statSync(absPath).birthtime)

  const files = fs.readdirSync(LOG_ROOT)
    .filter(f => /^access-\d{8}\.jsonl$/.test(f) && f.slice(7,15) >= startKey)
    .sort()

  const out = []
  for (const f of files) {
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(LOG_ROOT, f), { encoding: 'utf8' }), crlfDelay: Infinity })
    for await (const line of rl) {
      if (!line) continue
      try {
        const j = JSON.parse(line)
        if (j.path === absPath && (out.push(j), out.length >= limit)) { rl.close(); return out }
      } catch {}
    }
  }
  return out
}
// tar + AES-256-GCM encrypt a file; write sealed archive under SEALED_ROOT
function archiveAndEncryptFile(absPath, { returnBytes = true } = {}) {
  if (!absPath.startsWith(MEDIA_ROOT + path.sep)) throw new Error('refusing to read outside MEDIA_ROOT')

  const tmpDir  = fs.mkdtempSync(path.join(os.tmpdir(), 'ps-'))
  const tarPath = path.join(tmpDir, path.basename(absPath) + '.tar')

  try {
    // Fetch when the file was written to the CDN file-system
    const st = fs.statSync(absPath)
    const uploadedAt = st.birthtime.toISOString()

    // tar
    const rel = path.relative(MEDIA_ROOT, absPath)
    const tarRes = spawnSync('tar', ['-cf', tarPath, '-C', path.join(MEDIA_ROOT, path.dirname(rel)), path.basename(rel)], { stdio: 'ignore' })
    if (tarRes.status !== 0) throw new Error(`tar failed for ${absPath}`)

    // encrypt (AES-256-GCM)
    const plain  = fs.readFileSync(tarPath)
    const key    = crypto.randomBytes(32)
    const iv     = crypto.randomBytes(12)
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
    const enc    = Buffer.concat([cipher.update(plain), cipher.final()])
    const sealed = Buffer.concat([enc, cipher.getAuthTag()])

    // size cap (protect memory/payloads)
    const MAX_BYTES = Number(process.env.MAX_ARCHIVE_BYTES || 50*1024*1024) // 50MB default
    if (sealed.length > MAX_BYTES) throw new Error('archive too large')

    // ensure sealed/log dirs
    try { fs.mkdirSync(SEALED_ROOT, { recursive: true }) } catch {}
    try { fs.mkdirSync(LOG_ROOT,   { recursive: true }) } catch {}

    // unique name + atomic write
    const stamp  = Date.now().toString(36)
    const outName = `${path.basename(absPath)}.${stamp}.tar.enc`
    const outPath = path.join(SEALED_ROOT, outName)
    const tmpOut  = outPath + '.tmp'
    fs.writeFileSync(tmpOut, sealed, { mode: 0o600 })
    fs.renameSync(tmpOut, outPath)

    // hashes: sealed (transport) + original tar (for /fileinfo)
    const sealedMd5    = crypto.createHash('md5').update(sealed).digest('hex')
    const sealedSha256 = crypto.createHash('sha256').update(sealed).digest('hex')
    const tarMd5       = crypto.createHash('md5').update(plain).digest('hex')
    const tarSha256    = crypto.createHash('sha256').update(plain).digest('hex')

    // payload
    const encryptedArchiveData = {
      archive: {
        path: outPath,
        fileName: outName,
        uploadedAt,
        sizes: { tar: plain.length, encrypted: sealed.length },
        encBytesBase64: returnBytes ? sealed.toString('base64') : undefined
      },
      hashes: {
        original: { md5: tarMd5, sha256: tarSha256 }, // plaintext tar
        sealed: { md5: sealedMd5, sha256: sealedSha256 } // encrypted blob
      },
      crypto: {
        algorithm: 'AES',
        mode: 'GCM',
        keyB64: key.toString('base64'),
        ivB64: iv.toString('base64')
      }
    }

    // wipe
    try { plain.fill(0); enc.fill(0); sealed.fill(0); key.fill(0); iv.fill(0) } catch {}
    return encryptedArchiveData
  } finally {
    try { fs.rmSync(tarPath, { force: true }) } catch {}
    try { fs.rmSync(tmpDir, { recursive: true, force: true }) } catch {}
  }
}

/**
 * Logs file access metadata to JSONL log files
 * 
 * Middleware that logs file access information (timestamp, IP, user-agent, referer, path)
 * to daily JSONL log files. Used for audit trails and legal compliance (NCMEC reporting).
 * Logs are stored in the sequestered logs directory with format: `access-YYYYMMDD.jsonl`.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @param {string} req.path - Request path (relative to /pubsub-media)
 * @param {string} req.ip - Client IP address
 * @param {string} req.headers['x-forwarded-for'] - Forwarded IP (if behind proxy)
 * @param {string} req.headers['user-agent'] - Client User-Agent string
 * @param {string} req.headers['referer'] - HTTP Referer header
 * 
 * @returns {void} Calls next() after logging (errors are silently ignored)
 * 
 * @sideeffects
 * - Reads from: req.path, req.ip, req.headers
 * - Writes to: File system (appends to daily JSONL log file)
 * 
 * @example
 * // Logs: { ts: "2024-12-25T12:00:00.000Z", ip: "192.168.1.1", ua: "Mozilla/5.0...", referer: "...", path: "/pubsub-media/user/12345/avatar/image.png" }
 */
// Application-wide Middleware
export function pushMetaDataToLogFile(req, res, next) {
  try {
    ensureDir(LOG_ROOT) // make sure before append

    // Only log GET requests (downloads / pulls)
    if (req.method !== 'GET') return next()

    const rel = (req.path || '/').replace(/^\/+/, '')

    // Basic traversal guard (static should not allow escapes)
    if (rel.includes('..')) return next()

    // Privacy: store only salted hashes (no raw IP/UA/referer in logs)
    const salt = (process.env.API_DATA_SALT || '').toString()
    const h = (v) => crypto.createHmac('sha256', salt).update((v || '').toString()).digest('hex')

    const candidates = [
      { root: 'ugc',      abs: path.join(MEDIA_ROOT, rel) },
      { root: 'defaults', abs: path.join(ASSETS_ROOT, rel) }
    ]

    const chosen = candidates.find(c => {
      try { return fs.existsSync(c.abs) } catch { return false }
    })

    // If nothing exists in either root, don't log (avoids noisy 404 analytics).
    if (!chosen) return next()

    const ipRaw = (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0].trim()
    const uaRaw = req.get('user-agent') || ''
    const refererRaw = req.get('referer') || ''

    const entry = {
      ts: new Date().toISOString(),
      root: chosen.root,
      reqPath: req.path,
      absPath: chosen.abs,
      ipHash: h(ipRaw),
      uaHash: h(uaRaw),
      refererHash: h(refererRaw)
    }

    fs.appendFileSync(logFilePathFor(), JSON.stringify(entry)+'\n', 'utf8')
    LogInfo('CDN', 'middleware.js::pushMetaDataToLogFile', 'Asset accessed.', { 'x-request-id': res?.locals?.correlationId, ...entry })
  } catch {}
  return next()
}

/**
 * Sequester & Encrypt File on File-system
 *
 * Purpose:
 *   Immediately remove suspected illegal images from the live CDN, encrypt the
 *   originals into evidence archives, and return minimal, necessary metadata for
 *   lawful reporting and one-year preservation.
 *
 * Legal Basis:
 *   - 18 U.S.C. §2258A (REPORT Act, 2024): providers must report to NCMEC and
 *     preserve submitted materials for 1 year post-submission.
 *
 * Behavior:
 *   - Ensures required directories (SEALED_ROOT, LOG_ROOT).
 *   - For each path in `req.body.paths`:
 *       • Resolves a safe absolute path (`safeAbs`).
 *       • Fetches access metadata from logs (`fetchMetaDataFromLogFile`).
 *       • Archives + encrypts the file (`archiveAndEncryptFile`).
 *       • Removes the original file (`removeFile`).
 *     Returns per-item status and data in a unified response.
 *
 * Data Minimization:
 *   - Returns only per-item result objects: { path, status, imageAccessMetaData, encryptedArchiveData }.
 *   - Avoids unrelated user data/PII not tied to the incident.
 *
 * Security Controls:
 *   - Encryption at rest delegated to `archiveAndEncryptFile`.
 *   - Source bytes are deleted from the live path after archiving.
 *   - Symlink cleanup prevents stale “latest.*” pointers to removed content.
 *
 * Retention:
 *   - Archives include creation time (by the archiver). A separate janitor enforces purge ≥1 year
 *     in compliance with §2258A; this function prepares the package for that lifecycle.
 *
 * Response Contract:
 *   - Always responds 200 with:
 *     {
 *       "PubSub Response": {
 *         header: { status: "Success", code: 200, message: "Processed image paths accordingly." },
 *         body: Array<{
 *           path: string,
 *           status: { isSuccess: boolean, message: string },
 *           imageAccessMetaData?: any,
 *           encryptedArchiveData?: any
 *         }>
 *       }
 *     }
 *   - Per-item failures are captured in `status.message`; processing continues for remaining items.
 *
 * Update Policy:
 *   - If statutory retention changes, update accompanying janitor constants/comments; this function’s
 *     data-minimization and encryption duties remain the same.
 *
 * @async
 * @function sequesterImagesOnFilesystem
 * @param {import('express').Request} req - Express request; expects `req.body.paths: string[]`.
 * @param {import('express').Response} res - Express response; sends the unified result payload.
 * @returns {Promise<void>}
 * @throws {never} Errors are handled per-item; the function always completes with a 200 response.
 */
/**
 * Sequesters (archives, encrypts, and deletes) images from the file system
 * 
 * Endpoint: POST /api/v1/cdn/sequester
 * 
 * Processes a list of image paths for legal compliance (NCMEC reporting). For each path:
 * 1. Archives and encrypts the file using AES-256-GCM
 * 2. Removes the original file from the public file system
 * 3. Stores encrypted archive in the sequestered directory
 * 
 * This is used when content is reported for legal violations and must be preserved
 * in an encrypted archive for law enforcement while being removed from public access.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * 
 * @param {Array<string>} req.body.paths - Array of image file paths to sequester (relative to /pubsub-media)
 * 
 * @returns {void} Sends HTTP response with processing results for each path
 * 
 * @throws {200} Success - Returns array of results, each indicating success/failure per path
 * 
 * @sideeffects
 * - Reads from: req.body.paths, process.env (SEALED_ROOT, LOG_ROOT)
 * - Writes to: File system (creates sequestered directories, archives/encrypts files, deletes originals)
 * 
 * @example
 * POST /api/v1/cdn/sequester
 * Body: { paths: ['/user/12345/avatar/image.png', '/card/67890/icon/icon.jpg'] }
 * Response (200): { "PubSub Response": { header: { status: "Success", code: 200 }, body: [{ path: "...", status: { isSuccess: true }, encryptedArchiveData: {...} }, ...] } }
 */
export async function sequesterImagesOnFilesystem(req, res) {
  const { paths } = req?.body
  const payloadToReturn = []

  ensureDir(SEALED_ROOT)
  ensureDir(LOG_ROOT)

  for (const imgPath of paths) {
    try {
      const absPath = safeAbs(imgPath)
      // const imageAccessMetaData = await fetchMetaDataFromLogFile(absPath)
      const encryptedArchiveData = archiveAndEncryptFile(absPath)
      const removalSuccess = removeFile(absPath)

      const isSuccess = !!encryptedArchiveData && removalSuccess // && !!imageAccessMetaData

      payloadToReturn.push({
        path: imgPath, 
        status: { isSuccess, message: isSuccess ? '' : 'one or more steps failed' }, 
        // imageAccessMetaData, 
        encryptedArchiveData
      })
    } catch (err) {
      payloadToReturn.push({
        path: imgPath,
        status: { isSuccess: false, message: String(err?.message || err) },
        // imageAccessMetaData: undefined,
        encryptedArchiveData: undefined
      })
    }
  }

  return res.status(200).send({
    'PubSub Response': {
      header: { status: 'Success', code: 200, message: 'Processed image paths accordingly.' },
      body: payloadToReturn
    }
  })
}
// ############## SEQUESTER SECTION END ##############
