// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import crypto from 'crypto'
import { LogInfo, LogErr, LogDebug } from './ps_modules/LogMessage_t.js'

/**
 * @name getCustomEpochTime
 * @memberOf api.v1.dba.get
 * @function
 * @param {Object} res - Returns response status code and JSON objects.
 * @description Returns whether or not the access_jwt exists. Expiration verification should be performed by EPC.
 * @returns {Object} {
 *     'PubSub Response': {
 *         header: {
 *            status: Number,
 *            message: String,
 *            pid: Number
 *         }
 *     }
 * }
 */
export function getDateAndTimeAsString() {
  const estDateAsString = new Date().toLocaleString('en-US', {timeZone: 'America/New_York'})
  LogDebug(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', `EST Timezone Date String Generated Value: ${estDateAsString}`)
  return estDateAsString
}

/**
 * TODO: Complete JSDoc
 * @returns {number}
 */
export function getDateAsCustomEpoch() {
  const customEpoch = Date.now() - process.env.API_META_EPOCH
  LogDebug(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', `Custom Epoch Generated Value: ${customEpoch}`)
  return customEpoch
}

/**
 * TODO: Add JSDoc
 */
export function handleAppListen(err) {
  if (err) {
    LogErr(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', 'Node failed to start.', {
      name: process.env.API_META_NAME,
      ip: process.env.API_CDNIN_ADDR,
      port: process.env.API_CDNIN_PORT,
      pid: process.pid,
      err
    })
  } else {
    LogInfo(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', 'Node started successfully!', {
      name: process.env.API_META_NAME,
      ip: process.env.API_CDNIN_ADDR,
      port: process.env.API_CDNIN_PORT,
      pid: process.pid
    })
  }
}

const DEFAULT_TRUSTED_INTERNAL_CIDRS = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']

function parseTrustedInternalCidrs() {
  const override = String(process.env.API_TRUSTED_INTERNAL_CIDRS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)

  return override.length > 0 ? override : DEFAULT_TRUSTED_INTERNAL_CIDRS
}

function ipv4ToUint32(ip) {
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

function isIpv4InCidr(ip, cidr) {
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

function isTrustedInternalIp(rawIp) {
  const ip = String(rawIp || '').replace('::ffff:', '').trim()
  if (ip === '127.0.0.1' || ip === '::1') return true
  return parseTrustedInternalCidrs().some(cidr => isIpv4InCidr(ip, cidr))
}

/**
 * TODO: Add JSDoc
 */
export function isTrustedSource(req, res, next) {
  const msSecureKey = req.headers['ms-secure-key']
  const peerIpRaw = req?.socket?.remoteAddress || req?.connection?.remoteAddress || ''
  const peerIp = String(peerIpRaw).replace('::ffff:', '')
  const isFromTrustedNetwork = isTrustedInternalIp(peerIp)

  if (!isFromTrustedNetwork) {
    LogErr(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', 'Request was not from a trusted internal network!', {
      code: 401,
      worker: process.pid,
      ip: peerIp
    })
    return res.status(401).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 401,
          response: 'Request was not from a trusted internal network!',
          node: process.env.API_META_NAME,
          worker: process.pid
        }
      }
    })
  }

  // Confirming the provided token matches what is stored on all nodes
  // Using constant-time comparison to prevent timing attacks
  const a = Buffer.from(msSecureKey || '')
  const b = Buffer.from(process.env.API_MS_SECURE_KEY || '')
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    LogErr(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', 'Request was not from a trusted internal node source!', {
      code: 401,
      worker: process.pid
    })
    return res.status(401).send({
      'PubSub Response': {
        header: {
          status: 'Error',
          code: 401,
          response: 'Request was not from a trusted internal node source!',
          node: process.env.API_META_NAME,
          worker: process.pid
        }
      }
    })
  }

  LogInfo(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', 'Trusted internal node request.', { isTrustedSource: true })

  return next()
}

/**
 * Basic node healthcheck for CDNIN.
 *
 * - Always responds with HTTP 200 when the node is reachable.
 * - Encodes readiness in payload.status ('READY' | 'DEGRADED') for Core aggregation.
 */
export function handleHealthCheck(req, res) {
  LogDebug(process.env.API_META_NAME || 'CDNIN', 'global.middleware.js', 'Healthcheck: READY', { status: 'READY', code: 200 })

  return res.status(200).send({
    'PubSub Response': {
      header: {
        status:   'Success',
        code:     200,
        response: 'Request is responsive!',
        node:     process.env.API_META_NAME,
        worker:   process.pid
      },
      payload: {
        status:  'READY',
        message: 'Node ready for requests!'
      }
    }
  })
}
