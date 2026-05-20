// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogInfo, LogWarn, LogErr } from './LogMessage_t.js'
import axios                        from 'axios'
import PubSubClock_t                from './PubSubClock_t.js'
import crypto                       from 'crypto'

import { normalizeSnowflakeId } from './CommonHelperFuncs_t.js'

const __filename = 'CommonSocketMiddleware_t.js'

// VPN subnet configuration for moderation access control
// Release: 10.100.0.0/24, Release-Candidate: 10.200.0.0/24
const VPN_SUBNETS = {
  'release': '10.100.0.',           // Release VPN subnet prefix
  'release-candidate': '10.200.0.'  // RC VPN subnet prefix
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
 * TODO:
 */
export default
class CommonSocketMiddleware_t {
  /**
   *
   * @param {*} appConfig
   */
  constructor(appConfig)
  {
    this.appConfig = appConfig
  }

  /* ~ PREP ~ */

  /**
   *
   * @param {*} socket
   * @param {*} next
   * @returns
   */
  prepLocalsObject(socket, next)
  {
    // Attaching Data to Socket Connection for Ease-of-Reference
    socket.locals = {
      flags: {
        isTrustedSource:        false, // Determine if the connection is from a PubSub node.
        isAjwtDataSet:          false, // Determine if the ajwt token was successfully retrieved, parsed, and decrypted.
        isUserDataSet:          false, // Determine if the user exists in application storage and can be located via provided ajwt.
        isActivelySuspended:    false, // Determine if user is suspended/banned (disconnect).
        isConnectionLimitReached: false, // Determine if user has reached their connection limit for this node.
        isUserModOrAdmin:       false, // Determine if the user has elevated priviledges to register additional endpoint handlers.
        isSessionBatchHashValid:false, // Determine if token belongs to active session batch.
        isVPNConnected:         false  // Determine if connection originates from VPN subnet (for moderation actions).
      },
      authentication: { // TODO: create periodic to loop over socket.locals and check token contents for expiration - disconnect them if so
        ajwt:      undefined, // Access Json-Web-Token (JWT).
        ajwtData:  {},        // Contents
      },
      references: { // Object References
        db: {
          userDocRef: undefined,
          contentDocRef: undefined,
        },
        chat: {
          chatRef:       undefined,
          impressionRef: undefined
        },
        stream: {
          streamRef:     undefined,
          impressionRef: undefined
        },
        socket: {
          socketRef: undefined,
          streamRef: undefined,
          peerRef:   undefined
        }
      },
      meta: {} // Used for misc. metadata
    }

    return next()
  }

  /**
   * Sets the isVPNConnected flag based on socket client IP
   *
   * Checks if the socket connection originates from the WireGuard VPN subnet
   * for the current environment (release or release-candidate). This flag is
   * used to gate moderation/admin actions to VPN-only access.
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Function} next - Socket.IO next middleware function
   *
   * @returns {void} Calls next() after setting flag
   *
   * @sideeffects
   * - Reads from: socket.handshake.address, process.env.NODE_ENV
   * - Writes to: socket.locals.flags.isVPNConnected
   */
  setVPNConnectedFlag(socket, next)
  {
    const env = process.env.NODE_ENV
    const vpnSubnetPrefix = VPN_SUBNETS[env]

    // Fail CLOSED by default in prod envs; dev stays permissive
    socket.locals.flags.isVPNConnected = false

    // Only enforce VPN gating in release / release-candidate
    if (!vpnSubnetPrefix) {
      socket.locals.flags.isVPNConnected = true
      return next()
    }

    // Peer IP (immediate TCP peer) is usually the reverse-proxy container
    const peerIpRaw =
      socket?.conn?.remoteAddress ||
      socket?.request?.connection?.remoteAddress ||
      socket?.handshake?.address ||
      ''
    const peerIp = String(peerIpRaw).replace('::ffff:', '')

    // Only trust forwarded headers if the peer is internal (reverse proxy / docker / loopback)
    const isInternalPeer = isTrustedInternalIp(peerIp)

    let clientIp = peerIp
    if (isInternalPeer) {
      const headers = socket?.handshake?.headers || {}
      const cfConnectingIp = (headers['cf-connecting-ip'] || '').toString().trim()
      const xff = (headers['x-forwarded-for'] || '').toString().trim()

      if (cfConnectingIp) {
        clientIp = cfConnectingIp
      } else if (xff) {
        clientIp = xff.split(',')[0].trim()
      }
    }

    clientIp = (clientIp || '').replace('::ffff:', '')
    const isFromVPN = clientIp.startsWith(vpnSubnetPrefix)
    socket.locals.flags.isVPNConnected = isFromVPN

    if (!isFromVPN) {
      LogWarn(
        this?.appConfig?.meta?.name,
        __filename,
        'Socket connection not from VPN subnet (moderation locked)',
        { peerIp, clientIp, expectedSubnet: vpnSubnetPrefix, env }
      )
    }

    return next()
  }

  /**
   * Description: Performs a set of validation checks against Content within storage
   * @param {*} contentId
   * @param {*} storageKey
   */
  isContentAccessibleCheck(contentId, storageKey='Chats', opts={ validityCheck: true, capacityCheck: true })
  {
    const { validityCheck, capacityCheck, userId } = { validityCheck: true, capacityCheck: true, ...opts }

    let errors = []

    // Find the content index (chat/voice)
    const roomRef = this.appConfig.storage[storageKey]?.find(chatRef => {
      const docId   = normalizeSnowflakeId(chatRef?.meta?.contentRef?._id)
      const queryId = normalizeSnowflakeId(contentId)
      return docId === queryId
    })

    // Assign to temp storage for referencing of contents
    // This is how the content document is referenced within Chat state
    const contentRef = roomRef?.meta?.contentRef

    // Confirm existence
    const isChatAndContentValidRef = !!roomRef && !!contentRef
    if (!isChatAndContentValidRef && validityCheck)
    { errors.push({ code: 'invalid-content-ref', message: 'Invalid Chat or Content reference present.' }) }

    // Note: Content should not exist without preference data!
    // Retrieve Content capacity from the latest preferences snapshot.
    const latestPreference       = contentRef?.preferences?.at(-1)
    const maxConnectionCountRaw  = Number(latestPreference?.content?.capacity?.max)
    const maxConnectionCount     = Number.isFinite(maxConnectionCountRaw) ? maxConnectionCountRaw : Infinity
    const connectedUuids         = roomRef?.impressions?.uuids
    const isUserAlreadyCounted   = userId !== undefined && connectedUuids?.has?.(normalizeSnowflakeId(userId))
    const currentConnectionCountBase = Number.isFinite(Number(roomRef?.impressions?.count))
      ? Number(roomRef?.impressions?.count)
      : Number(connectedUuids?.size || 0)
    const currentConnectionCount = Math.max(0, currentConnectionCountBase - (isUserAlreadyCounted ? 1 : 0))

    // Check if at capacity
    const isAtCapacity = currentConnectionCount >= maxConnectionCount
    if (capacityCheck && isAtCapacity)
    { errors.push({ code: 'at-capacity', message: 'Content is at capacity. Cannot join.' }) }

    // Determine flag
    const isAccessible = errors.length === 0

    return { isAccessible, roomRef, contentRef, errors }
  }

  isUserPermissableCheck(socket, contentRef, options)
  {
    const opts = {
      alreadyConnCheck: true,
      invalidDataCheck: true,
      suspensionCheck: true,
      accessCheck: true,
      watchSecondsCheck: false,
      ...options
    }

    const {
      alreadyConnCheck,
      invalidDataCheck,
      suspensionCheck,
      accessCheck,
      watchSecondsCheck
    } = opts

    let errors = []

    // Useful references
    const userRef        = socket?.locals?.references?.db?.userDocRef
    const currentContentRef = socket?.locals?.references?.db?.contentDocRef

    // ## User already connected to a Content?
    if (alreadyConnCheck) {
      const isUserAlreadyConnected = currentContentRef !== undefined
      if (isUserAlreadyConnected)
      { errors.push({ code: 'already-connect', message: 'User is already connected.' }) }
    }


    // ## Is there a corresponding user document?
    if (invalidDataCheck) {
      const isUserDataInvalid = userRef === undefined
      if (isUserDataInvalid)
      { errors.push({ code: 'invalid-user-ref', message: 'No data found for specified user.' }) }
    }

    // ## Is the user suspended?
    if (suspensionCheck) {
      const NO_PERMS_ENUM           = -1
      const currentPermissionsLevel = userRef?.status?.permissions?.at(-1)?.level
      const isUserSuspended         = currentPermissionsLevel === NO_PERMS_ENUM
      if (isUserSuspended)
      { errors.push({ code: 'user-suspended', message: 'User is suspended.' }) }
    }

    // ## Does user have proper access level?
    if (accessCheck) {
      const currentAccessLevel                  = userRef?.status?.access?.level
      const contentAccessLevel                     = contentRef?.status?.access?.at(-1)?.level
      const isAccessLevelRequirementUnsatisfied = currentAccessLevel < contentAccessLevel
      if (isAccessLevelRequirementUnsatisfied)
      { errors.push({ code: 'invalid-access-level', message: 'User does not have proper access level.' }) }
    }

    // ## Does user have watch-seconds?
    if (watchSecondsCheck) {
      const currentWatchSeconds = userRef?.status?.balances?.watchSeconds || {}
      const hasWatchSeconds     = Object.values(currentWatchSeconds).some(s=>s>5) // does user have at least 5 seconds remaining in some quality bucket?
      const isOP                = normalizeSnowflakeId(userRef?._id) === normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)
      if (!isOP && !hasWatchSeconds) // only check watch seconds if the user is not OP
      { errors.push({ code: 'depleted-watch-seconds', message: 'User does not have sufficient watch-seconds.' }) }
    }

    const isAvail = errors.length === 0

    return { isAvail, errors }
  }


  /* ~ SETS ~ */

  /**
   * @description Communciate to Crpyto node for ajwt decryption.
   * @param {*} socket
   * @param {*} next
   * @returns
   */
  async setAJWTData(socket, next)
  {
    function getCookie (token) {
      const cookies = socket?.handshake?.headers?.cookie?.replace(/\s/g, '')?.split(';') || []
      const cookiesPairs = cookies?.map(cookie => cookie.split('='))
      for (const cookie of cookiesPairs) {
        const [key, value] = cookie
        if (key === token) return value
      }
    }

    const ajwt_token = getCookie('ajwt') // Retrieving (short-term) Access Token
    if (!ajwt_token)
    {
      LogInfo(this.appConfig.meta.name, __filename, `AJWT not provided. Skipping AJWT data set!`)
      return next()
    }

    // Requesting Crypto to decrypt given Session JSON Web-token.
    const { API_PROTO, API_MS_SECURE_KEY, API_CRYPTO_ADDR, API_CRYPTO_PORT } = process.env

    LogInfo(this.appConfig?.meta?.name, __filename, 'Sending request to Crypto to decrypt provided JWT...')

    // Defining request information
    const API_CRYPTO_URI = `${API_PROTO}://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/v1/crypto/decrypt`
    const PAYLOAD = { array: [ajwt_token] }
    const CONFIG  = { headers: { context: 'jwts', 'ms-secure-key': API_MS_SECURE_KEY } }

    // Confirm this approach even works
    await axios.post(API_CRYPTO_URI, PAYLOAD, CONFIG)
      .then(response => {
        LogInfo(this.appConfig.meta.name, __filename, 'Response received from crypto node. Parsing response.')
        const ajwtResponsePayload = response.data['PubSub Response'].payload[0]

        // Ideally, this should not be needed as crypto should return poor status upon decryption failure.
        // Leaving this hear as a fail-safe
        if (ajwtResponsePayload?.type !== 'ajwt')
        {
          LogErr(this.appConfig.meta.name, __filename, 'Failed to parse access token.')
          return next(new Error('Unauthorized'))
        }

        // Populate locals accordingly
        socket.locals.authentication.ajwt     = ajwt_token
        socket.locals.authentication.ajwtData = ajwtResponsePayload
        return next()
      })
      .catch(err => {
        LogInfo(this.appConfig.meta.name, __filename, 'Failed to communicate with the Crypto node. Closing connection.')
        LogErr(this.appConfig.meta.name, __filename, `Crypto Responded with Error: ${err?.response?.status === 400 ? 'Invalid token provided' : 'Error Status: ' + err?.response?.status}.`)
        return next(new Error('Failed to communicate with the internal node.')) // Forcing disconnect
      })
  }

  /**
   *
   * @param {*} socket
   * @param {*} next
   * @returns
   */
  setUserData(socket, next)
  {
    // Fetching ID
    const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    // Ignore if secure connection
    if (socket?.handshake?.headers?.ms_secure_key === process.env.API_MS_SECURE_KEY)
    {
      LogInfo(this.appConfig.meta.name, __filename, 'Secure connection - skipping user data processing.')
      return next()
    }

    // Safety check
    if (!uuid)
    { LogInfo(this.appConfig.meta.name, __filename, 'AJWT (data) not set in locals. Cannot determine User in storage. Defaulting to fail.') }

    // Locate user in local storage mirroring database
    const userWithinStorge = this.appConfig?.storage?.Users?.find(user => {
      const userId = normalizeSnowflakeId(user._id)
      const selfId = normalizeSnowflakeId(uuid)
      return userId === selfId
    })

    // Updating locals
    socket.locals.references.db.userDocRef = userWithinStorge

    // Continuing processing
    return next()
  }

  /**
   *
   * @param {*} socket
   * @param {*} next
   */
  setSocketData(socket, next)
  {
    // Seemingly redundant, the connection object is cached in storage in the future!
    socket.locals.references.socket.socketRef = socket

    return next()
  }

  /* ~ CHECKS ~ */

  /**
   *
   * @param {*} socket
   * @param {*} next
   * @returns
   */
  setTrustedSourceFlag(socket, next)
  {
    // Retrieve micro-service secure key from env file
    const { API_MS_SECURE_KEY } = process.env

    // Retrieve micro-service secure key from handshake object
    const { ms_secure_key } = socket?.handshake?.headers

    // Network-level validation (peer only; no hops)
    const peerIpRaw =
      socket?.conn?.remoteAddress ||
      socket?.request?.connection?.remoteAddress ||
      socket?.handshake?.address ||
      ''
    const peerIp = String(peerIpRaw).replace('::ffff:', '')
    const isFromTrustedNetwork = isTrustedInternalIp(peerIp)

    // Constant-time compare for the key (never log the key)
    const a = Buffer.from((ms_secure_key || '').toString())
    const b = Buffer.from((API_MS_SECURE_KEY || '').toString())
    const keyMatches = a.length === b.length && crypto.timingSafeEqual(a, b)

    socket.locals.flags.isTrustedSource = isFromTrustedNetwork && keyMatches

    LogInfo(
      this.appConfig?.meta?.name,
      __filename,
      `Connection ${socket.locals.flags.isTrustedSource ? 'is' : 'is not'} from a trusted source.`,
      { ip: peerIp }
    )

    return next()
  }

  /**
   *
   * @param {*} socket
   * @param {*} next
   */
  setAjwtDataSetFlag(socket, next)
  {
    const tokenAvailable = socket.locals.authentication.ajwt     !== undefined
    const dataAvailable  = socket.locals.authentication.ajwtData !== undefined
    socket.locals.flags.isAjwtDataSet = tokenAvailable && dataAvailable
    return next()
  }

  /**
   *
   * @param {*} socket
   * @param {*} next
   */
  setUserDataSetFlag(socket, next)
  {
    socket.locals.flags.isUserDataSet = socket?.locals?.references?.db?.userDocRef !== undefined
    return next()
  }

  /**
   *
   * @param {*} socket
   * @param {*} next
   * @returns
   */
  setActivelySuspendedFlag(socket, next)
  {
    const userDoc = socket?.locals?.references?.db?.userDocRef
    const latestPermission = userDoc?.status?.permissions?.at(-1)

    // Retrieve clock in prep of checking against time
    const psClock = new PubSubClock_t(this.appConfig)

    // Suspension convention across the repo:
    // - negative permission "level" means suspended/banned
    // - expirationEpoch defines whether that status is still active (or -1 for indefinite)
    const permissionLevel = Number(latestPermission?.level)
    const expirationEpoch = Number(normalizeSnowflakeId(latestPermission?.expirationEpoch))
    const nowEpoch = psClock.getDateTimeAsEpoch()

    const isNegativeLevel = Number.isFinite(permissionLevel) && permissionLevel < 0
    const isWithinTimeFrame = expirationEpoch === -1 || (Number.isFinite(expirationEpoch) && expirationEpoch >= nowEpoch)
    socket.locals.flags.isActivelySuspended = isNegativeLevel && isWithinTimeFrame

    return next()
  }

  setSessionBatchHashValidFlag(socket, next)
  {
    const sbhInJWT = socket?.locals?.authentication?.ajwtData?.sessionBatchHash
    const sessionBatchDataRef = this?.appConfig?.cache?.SessionBatchData
    const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const suid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
    const sessionBatchData = sessionBatchDataRef?.[uuid]
    const sbhInStorage = sessionBatchData?.hash
    const isKnownDevice = !!(suid && sessionBatchData?.devices?.[suid])
    socket.locals.flags.isSessionBatchHashValid = sbhInStorage === sbhInJWT && isKnownDevice
    return next()
  }

  /**
   *
   * @param {*} socket
   * @param {*} next
   */
  setConnectionLimitReachedFlag(socket, next)
  {
    // Note: Trusted sources are not subject to connection limits.
    const isTrustedSource = socket?.locals?.flags?.isTrustedSource
    if (isTrustedSource) return next()

    const userId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    const connectionLimit = this.appConfig?.configs?.socket?.connectionsAmountLimit || 1

    // Check actual connected Socket.IO sockets for this user
    const userSockets = Array.from(this.appConfig.drivers.socket.sockets.sockets.values()).filter(sock => {
      const isConnected = sock.connected // Note: Disconnected sockets are cleaned up periodically and should not be considered.
      const isUserId = normalizeSnowflakeId(sock?.locals?.authentication?.ajwtData?.ids?.uuid) === userId
      return isConnected && isUserId
    })

    socket.locals.flags.isConnectionLimitReached = userSockets.length >= connectionLimit

    if (socket.locals.flags.isConnectionLimitReached) {
      LogWarn(this.appConfig.meta.name, __filename, `User ${userId} has reached connection limit (${connectionLimit}) for ${this.appConfig.meta.name} node. Rejecting connection.`)
    }

    return next()
  }

  /**
   * Persist a validated user connection for duplicate-connection prevention.
   * Must run AFTER preventInvalidConnection to avoid storing rejected sockets.
   */
  storeConnectionRecord(socket, next)
  {
    if (socket?.locals?.flags?.isTrustedSource) return next()

    // Defensive: Don't store connections that failed validation
    // (preventInvalidConnection should prevent this, but this is a safety measure)
    if (socket.locals?.flags?.isConnectionLimitReached ||
        socket.locals?.flags?.isActivelySuspended ||
        !socket.locals?.flags?.isAjwtDataSet ||
        !socket.locals?.flags?.isUserDataSet) {
      return next()
    }

    const userId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    if (!userId) return next()

    // Ensure `socket.locals.connection` exists for disconnect cleanup.
    socket.locals.connection = { ids: { user: userId } }

    const connectionsRef = this.appConfig?.storage?.Connections
    if (!Array.isArray(connectionsRef)) return next()

    const alreadyStored = connectionsRef.some(conn => normalizeSnowflakeId(conn?.ids?.user) === userId)
    if (!alreadyStored) {
      connectionsRef.push({ ids: { user: userId }, socketId: socket.id, connectedAt: Date.now() })
    }

    return next()
  }

  setUserIsModOrAdminFlag(socket, next)
  {
    const selfPermissionLevel      = socket.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.level
    let selfPermLvlExpirationEpoch = normalizeSnowflakeId(socket.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.expirationEpoch)
    selfPermLvlExpirationEpoch     = Number(selfPermLvlExpirationEpoch)

    const isValidPermissionLevel = selfPermissionLevel > 0
    const isStillActive = selfPermLvlExpirationEpoch > Date.now() || selfPermLvlExpirationEpoch === -1
    const isValidAndActive = isValidPermissionLevel && isStillActive

    socket.locals.flags.isUserModOrAdmin = isValidAndActive

    return next()
  }


  /* ~ PREVENTIONS ~ */

  /**
   *
   * @param {*} socket
   * @param {*} next
   * @returns
   */
  preventInvalidConnection(socket, next)
  {
    // This is populated from super.configure_Middleware
    // Checking if connection is from another node - if so, ignore user auth.
    const {
      isTrustedSource,
      isAjwtDataSet,
      isUserDataSet,
      isActivelySuspended,
      isConnectionLimitReached,
      isSessionBatchHashValid
    } = socket.locals.flags

    const connectionLimit = this.appConfig?.configs?.socket?.connectionsAmountLimit || 1

    if (isTrustedSource)
    {
      LogWarn(this.appConfig?.meta?.name, __filename, 'Trusted connection (node). Bypassing User auth requirements...')
      return next()
    }

    if (!isAjwtDataSet)
    {
      LogWarn(this.appConfig.meta.name, __filename, 'AJWT could not be parsed nor decrypted. Rejecting connection.')
      return next(new Error('Unauthorized')) // Forcing disconnect
    }

    if (!isUserDataSet)
    {
      LogWarn(this.appConfig.meta.name, __filename, 'User was not found in local storage. Rejecting connection.')
      return next(new Error('User Data Missing In Storage')) // Forcing disconnect
    }

    if (isActivelySuspended)
    {
      LogWarn(this.appConfig.meta.name, __filename, 'User is actively suspended... Rejecting connection.')
      return next(new Error('Suspended')) // Forcing disconnect
    }

    if (!isSessionBatchHashValid)
    {
      LogWarn(this.appConfig.meta.name, __filename, 'Provided token is part of an expired session batch. Rejecting connection.')
      return next(new Error('Invalid Session Batch')) // Forcing disconnect
    }

    if (isConnectionLimitReached)
    {
      LogWarn(this.appConfig.meta.name, __filename, `Connection limit (${connectionLimit}) exceeded for this node. Rejecting connection.`)
      return next(new Error('Connection Limit Exceeded')) // Forcing disconnect
    }

    LogInfo(this.appConfig.meta.name, __filename, 'User was found in local storage and has active status on Session node.')
    return next()
  }

  /* ~ JOINS ~ */

  /**
   *
   * @param {*} socket
   * @returns
   */
  performSelfRoomJoin(socket, next)
  {
    // specific connection variables
    const _id      = socket?.locals?.authentication?.ajwtData?.ids?.uuid // only present for user socket connections
    const nodeName = socket.handshake?.headers?.tag                      // only present for pubsub node socket connections

    const performUserRoomsJoin = () => {
      let roomToJoin = ''

      // Generic self-room join
      LogInfo('Session', __filename, `Joining user-specific room (${normalizeSnowflakeId(_id, 'string')})`)
      roomToJoin = `user_id:${normalizeSnowflakeId(_id, 'string')}`
      socket.join(roomToJoin)

      // Permission-level room join
      const currentUserPermissionLevel = socket?.locals?.references?.db?.userDocRef?.status?.permissions?.at(-1)?.level
      LogInfo('Session', __filename, `Joining permission-specific room (${currentUserPermissionLevel}) for user (${normalizeSnowflakeId(_id, 'string')})`)
      roomToJoin = `permission_level:${currentUserPermissionLevel}`
      socket.join(roomToJoin)
    }

    const performNodeRoomsJoin = () => {
      const isValidNodeName = (() => {
        const regex = /^pubsub:([a-zA-Z]{3,8})$/
        return nodeName.match(regex)
      })()

      // don't join node-specific rooms if the connection is not from a trusted source
      if (!socket.locals.flags.isTrustedSource) {
        LogWarn('Session', __filename, 'Untrusted node connection... Skipping node-specific room joins.')
        return next()
      }

      if (isValidNodeName) {
        LogInfo('Session', __filename, `Valid node name provided. Node joining node-specific room (${nodeName})`)
        socket.join(nodeName)
      } else {
        LogWarn('Session', __filename, 'Invalid tag provided... Logging activity.')
      }
    }

    // perform connection type socket rooms joins
    _id      && performUserRoomsJoin()
    nodeName && performNodeRoomsJoin()

    return next()
  }
}
