// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import http from 'http'
import express          from 'express'
import cors             from 'cors'
import { Server }       from 'socket.io'
import { LogInfo, LogErr, LogWarn } from './LogMessage_t.js'
import CommonSocketMiddleware_t from './CommonSocketMiddleware_t.js'
import * as EI_t from './EventIdentifier_t.js'
import { normalizeSnowflakeId } from './CommonHelperFuncs_t.js'

const __filename = 'Socketware_t.js'

/**
 * Socketware_t is the root of the PubSub socket-based applications.
 * It is intended to be inherited and implemented.
 */
export default
class Socketware_t {
  constructor (appConfig, ioOverride=undefined)
  {
    this.appConfig = appConfig
    this.middleware = new CommonSocketMiddleware_t(appConfig)

    // If not client override - configure server
    if (!ioOverride)
    {
      // If express is not defined, the application was not constructed properly.
      // Sockets cannot be constructed without APIware.
      if (appConfig?.drivers?.express === undefined)
      {
        LogErr(appConfig?.meta?.name, 'Socketware_t.js', 'Cannot construct Socketware_t (server) without express object as it is a dependency! Please construct APIware and then update application configuration to use it.')
        process.exit()
      }

      // Define http server if not defined
      if (appConfig?.drivers?.server === undefined)
      {
        appConfig.drivers.server = http.createServer(appConfig.drivers.express)
      }

      // Not a client, set global socket state
      appConfig.drivers.socket = new Server(appConfig.drivers.server, appConfig?.configs.socket)
      // Alias the Socket driver for ease-of-reference
      this.io = appConfig.drivers.socket
    } else {
      // IO (client) Overrides
      this.ioOverride = ioOverride
      // Alias the Socket driver for ease-of-reference
      this.io         = ioOverride
    }

    // Alias express and server regardless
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
    const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
    if (!isProd) {
      return // Skip checks in development
    }

    // Check ms-secure-key is not a placeholder
    const msSecureKey = process.env.API_MS_SECURE_KEY
    if (!msSecureKey || msSecureKey === 'REPLACE' || msSecureKey.trim().length === 0) {
      LogErr(this.appConfig?.meta?.name || 'Socketware', __filename, 'CRITICAL: API_MS_SECURE_KEY is not set or is a placeholder value. Application cannot start in production.')
      process.exit(1)
    }
  }

  initialize()
  {
    const app = this.express
    const isProd = process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate'
    const allowedAddresses = (process.env.CORS_ORIGINS || '')
      .split(',').map(s=>s.trim()).filter(Boolean) // e.g. "https://pubsubapp.com" (release) or "https://rc.pubsubapp.com" (release-candidate)

    // Trust the reverse proxy only; it forwards a canonical client IP (see proxy/nginx.conf.template.hybrid.strict and proxy/nginx.conf.template.hybrid.relaxed)
    app.set('trust proxy', 1)
    app.use(express.json({ limit: '50mb' }))

    const corsMw = cors({
      origin (origin, cb) {
        if (!origin) return cb(null, true)                                  // curl/postman
        if (!isProd || allowedAddresses.length === 0) return cb(null, true) // dev: allow all
        return cb(null, allowedAddresses.includes(origin))                  // prod: only allow
      },
      methods: ['GET','POST'],
      credentials: true, // send/accept cookies
      maxAge: 600
    })
    app.use(corsMw)
    app.options('*', corsMw) // handle preflights
  }

  /**
   * TODO:
   */
  listen(options)
  {
    if (!options?.isClient) {
      this.io.on('connection',       socket=>this.connection_callbacks(this, socket))
      this.io.on('connection-error', error=>LogErr(this.appConfig.meta.name, __filename, 'There was an error on connection.', error))
  
      if (this.ioOverride) {
        // Standalone Client Listener via Socket.io
        this.io.listen(this?.appConfig?.meta?.port)
      } else {
        // Secured HTTPS server attaching Socket.io
        // using 0.0.0.0 address for all interface binding (WSL test)
        this.server.listen(this?.appConfig?.meta?.port, this?.appConfig?.meta?.ip)
      }
  
      LogInfo(this.appConfig.meta.name, __filename, `${this.appConfig?.meta?.name} node started on port: ${this?.appConfig?.meta?.port}`)
    } else {
      // The client should have overwrode the io with the client type
      // given the established connection to a node therefore this.io
      // is equivalent to io(...options) from socket.io-client.
      this.connection_callbacks(this, this.io)
      LogInfo(this.appConfig.meta.name, __filename, `${this.appConfig?.meta?.name} client callback registration complete!`)
    }
  }

  /**
   * TODO:
   */
  registerEvent(callback)
  {
    this.appConfig.registrations.events = [
      ...this.appConfig.registrations.events,
      callback
    ]
  }

  /**
   * TODO:
   */
  // registerPeriodic(callback)
  // {
  //   this.appConfig.registrations.periodics = [
  //     ...this.appConfig.registrations.periodics,
  //     callback
  //   ]
  // }

  /**
   * TODO:
   */
  connection_callbacks(app, socket) { app.appConfig.registrations.events.map(reg => reg(socket)) }

  /* ~~~ */

  /**
   * TODO:
   */
  determineStorage()
  {
    const useParentCompState = this.appConfig?.flags?.useParentState && this?.appConfig?.parentComp?.storage
    if (!useParentCompState)
      return this.appConfig?.storage
    else
      return this.appConfig?.parentComp?.storage
  }

  /**
   * TODO:
   */
  determineStorageKey(context)
  {
    switch(context){
    case 'card': return 'Cards'
    case 'user': return 'Users'
    case 'sbd':  return 'SessionBatchData'
    case 'aic':  return 'AppInviteCodeSets'
    default:     return undefined
    }
  }

  /**
   * TODO:
   * - Accesses the context data point within data structure
   * - Sets it to itself including the added data
   */
  handle_Create(socket, contentCtx, emitData, callback=()=>{})
  {
    // Necessary endpoints
    const resEventName = `create#${contentCtx}-ack`
    const detStoKey    = this.determineStorageKey(contentCtx)

    // Reject duplicate requests.
    const itemExists = this.determineStorage()[detStoKey].filter(item => item._id === emitData._id)?.length > 0

    if (itemExists)
    {
      LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
      LogWarn(this.appConfig.meta.name, __filename, `${contentCtx} with ID (${emitData._id}) already exists in local storage. Ignoring request...`)
      socket.emit(resEventName, `${contentCtx} with ID (${emitData._id}) already exists in local storage. Ignoring request...`)
      return socket.locals.processingStatus = 'FAIL'
    }

    LogInfo(this?.appConfig?.meta?.name, __filename, 'Updating state for ')
    this.determineStorage()[detStoKey] = [
      ...this.determineStorage()[detStoKey],
      emitData
    ]

    LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
    LogInfo(this.appConfig.meta.name, __filename, `${contentCtx} with ID (${emitData._id}) does not pre-exist. Adding to local cache.`)

    socket.emit(resEventName, `${contentCtx} with ID (${emitData._id}) added to local storage!`)
    return callback({ status: 'OK' })
  }

  /**
   * TODO:
   */
  handle_Query(socket, contentCtx, emitData, callback=()=>{})
  {
    // Flattens arrays to be that of only its last element throughout a nested object
    function getLastElements (obj) {
      if (Array.isArray(obj)) {
        return obj.length > 0 ? obj[obj.length - 1] : undefined // return last element or undefined if empty
      } else if (typeof obj === 'object' && obj !== null) {
        return Object.fromEntries(
          Object.entries(obj).map(([key, value]) => [key, getLastElements(value)])
        )
      }
      return obj // return as is if not an object or array
    }
    // Checks if user is op or mod
    // NOTE: used to check if arrayFlatten can be disabled
    function isOPorModerator ({ doc }) {
      const selfDocRef = socket?.locals?.references?.db?.userDocRef
      let isSelfContent
      if (contentCtx === 'user') isSelfContent = normalizeSnowflakeId(selfDocRef?._id) === normalizeSnowflakeId(doc?._id)
      if (contentCtx === 'card') isSelfContent = normalizeSnowflakeId(selfDocRef?._id) === normalizeSnowflakeId(doc?.meta?.poster?.uuid)
      const isSelfModerator = selfDocRef?.status?.permissions?.at(-1)?.level > 0
      return isSelfContent || isSelfModerator
    }
        
    // Parsing query
    const { query, modes = { arrayFlatten: true } } = emitData
    const resEventName = `query#${contentCtx}-ack`

    // Fetching / assigning ID if username was provided instead of _id
    if (query?.username && contentCtx === 'user')
    {
      query._id = this.appConfig.storage.Users.find(doc => doc.identifier.username.at(-1).content === query.username)?._id
      query._id = normalizeSnowflakeId(query?._id)
    }

    // Fetching queried item
    const detStoKey = this.determineStorageKey(contentCtx)
    let queriedItem = structuredClone( // deep copy of located queried object
      this.determineStorage()[detStoKey].find(doc => {
        const docId   = normalizeSnowflakeId(doc?._id)
        const queryId = normalizeSnowflakeId(query?._id)
        return docId === queryId
      })
    )

    // Nothing found? Stop here
    if (!queriedItem)
    {
      LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
      LogWarn(this.appConfig.meta.name, __filename, `Queried ${contentCtx} not found!`)
      return socket.emit(resEventName, [])
    }

    // Inform user of status
    LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
    LogInfo(this.appConfig.meta.name, __filename, `Queried ${contentCtx} found! Returning acknowledgment.`)

    // Self user check
    // If self: include details
    // If not:  omit misc. details
    if (contentCtx === 'user')
    {
      // Determines if the _id of the document matches the tokens UUID
      const socketUUID       = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      const queryIDConverted = normalizeSnowflakeId(queriedItem?._id)
      const isSelfQuery = (socketUUID === queryIDConverted)
  
      // OMIT PREFERENCES - If not self & is a user query
      if (!isSelfQuery && contentCtx === 'user') {
        queriedItem.preferences = undefined
      }
    // perform content normalization to prevent too much data return
    }

    // MODE: Reduce arrays to single element (last)
    const isSelfOPorMOD = isOPorModerator({ doc: queriedItem })
    modes.arrayFlatten = isSelfOPorMOD ? modes.arrayFlatten : true // enforces only self or mod can disable arrayFlatten upon req
    if (modes.arrayFlatten) {
      queriedItem = getLastElements(queriedItem) // recursive call to flatten object of arrays
    }

    // Always apply normalization to IDs for consistency sake
    {
      // shared fields
      if (queriedItem?._id) queriedItem._id = normalizeSnowflakeId(queriedItem._id)
      // card fields
      if (queriedItem?.meta?.expirationEpoch) queriedItem.meta.expirationEpoch = Number(normalizeSnowflakeId(queriedItem?.meta?.expirationEpoch))
    }

    // Emitting as -ack message
    socket.emit(resEventName, queriedItem)

    // Provide via callback if defined
    callback && callback(queriedItem)

    return 
  }

  /**
   * TODO:
   */
  handle_QueryAll(socket, contentCtx, _)
  {
    const resEventName = `query.all#${contentCtx}-ack`
    const detStoKey    = this.determineStorageKey(contentCtx)
    const queriedItems = this.determineStorage()[detStoKey]

    if (queriedItems?.length > 0) {
      LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
      LogInfo(this.appConfig.meta.name, __filename, `Queried ${contentCtx}s populated! Returning acknowledgment.`)
      return socket.emit(resEventName, queriedItems)
    } else {
      LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
      LogWarn(this.appConfig.meta.name, __filename, `Local queried ${contentCtx} cache is empty!`)
      return socket.emit(resEventName, [])
    }
  }

  /**
   * TODO:
   */
  handle_Delete(socket, contentCtx, id)
  {
    const resEventName = `delete#${contentCtx}-ack`
    const detStoKey    = this.determineStorageKey(contentCtx)

    this.determineStorage()[detStoKey] = this.determineStorage()[detStoKey].filter(item => item._id !== id)

    LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
    LogInfo(this.appConfig.meta.name, __filename, `Deleted ${contentCtx} with id (${id})`)
    socket.emit(resEventName, `Deleted ${contentCtx} with id (${id})`)
  }

  /**
   * TODO:
   */
  handle_DeleteAll(socket, contentCtx)
  {
    const resEventName = `delete.all#${contentCtx}-ack`
    const detStoKey    = this.determineStorageKey(contentCtx)

    this.determineStorage()[detStoKey] = []

    LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
    LogInfo(this.appConfig.meta.name, __filename, `Deleted all ${contentCtx}s from local storage!`)
    socket.emit(resEventName, `Deleted all ${contentCtx}s from local storage!`)
  }

  /**
   * TODO:
   */
  handle_Update(socket, contentCtx, emitData)
  {
    const resEventName   = `update#${contentCtx}-ack`
    const storageKey     = this.determineStorageKey(contentCtx)
    const useParentState = this?.appConfig?.flags?.useParentState
    const storageRef     = useParentState ? this.appConfig.parentComp.storage : this.appConfig.storage
    const ctxStorageRef  = storageRef[storageKey]
    
    // Update storage while ensuring references are retained
    try {
      const docRef = ctxStorageRef.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(emitData._id))
      Object.assign(docRef, emitData)
    } catch (err) {
      LogErr(this.appConfig.meta.name, __filename, 'Error updating document within local storage.', err)
      return socket.emit(resEventName, `Failed to update ${contentCtx} with id (${emitData._id}) within local storage!`)
    }

    LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
    LogInfo(this.appConfig.meta.name, __filename, `Updated ${contentCtx} with id (${emitData._id}) within local storage!`)
    socket.emit(resEventName, `Updated ${contentCtx} with id (${emitData._id}) within local storage!`)
  }

  /**
   * TODO:
   */
  handle_UpdateAll(socket, contentCtx, itemSet)
  {
    const resEventName = `update.all#${contentCtx}-ack`
    const detStoKey = this.determineStorageKey(contentCtx)
    
    this.determineStorage()[detStoKey] = itemSet

    LogInfo(this.appConfig.meta.name, __filename, `Emitting event: ${resEventName}`)
    LogInfo(this.appConfig.meta.name, __filename, `Updated all ${contentCtx}s within local storage!`)
    socket.emit(resEventName, `Updated all ${contentCtx}s within local storage!`)
  }

  /**
   * 
   * @param {*} socket 
   */
  handle_Disconnect(socket)
  {
    // Log
    LogInfo(this.appConfig.meta.name, __filename, `Socket (${socket.id}) disconnected. Performing cleanup operations...`)

    // Remove User from Connections storage
    const selfUserId = normalizeSnowflakeId(socket?.locals?.connection?.ids?.user)
    const indexToRemove = this.appConfig?.storage?.Connections?.findIndex(conn => normalizeSnowflakeId(conn?.ids?.user) === selfUserId)

    // Checking if findIndex is not an err (-1)
    if (indexToRemove >= 0)
    {
      LogInfo(this.appConfig.meta.name, __filename, 'User found within Connections object; removing due to disconnect event.')
      this.appConfig?.storage?.Connections?.splice(indexToRemove, 1)
    } else {
      LogWarn(this.appConfig.meta.name, __filename, 'User was not found within Connections object. Ignoring...')
    }

    socket.disconnect(true)
  }

  /**
   * TODO:
   */
  // handle_Periodics(socket, contextCtx, data)
  // {
  //   this.appConfig?.periodicRegistrations?.map(periodicCallback => periodicCallback())
  // }

  /* ~~~ */

  /**
   * This can be repurposed by inheriting classes
   */
  configure_Middleware()
  {
    // NOTE: Do NOT re-order these as they are order-specific.
    if (this.io.use)
    {
      // Socket Object Management
      this.io.use((socket, next) => this.middleware.prepLocalsObject(socket, next))
      this.io.use((socket, next) => this.middleware.setAJWTData(socket, next))
      this.io.use((socket, next) => this.middleware.setUserData(socket, next))
      this.io.use((socket, next) => this.middleware.setSocketData(socket, next))
      // Socket Flag Sets
      this.io.use((socket, next) => this.middleware.setTrustedSourceFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setActivelySuspendedFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setAjwtDataSetFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setUserDataSetFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setConnectionLimitReachedFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setUserIsModOrAdminFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setSessionBatchHashValidFlag(socket, next))
      this.io.use((socket, next) => this.middleware.setVPNConnectedFlag(socket, next))
      // Prevent Invalid Connections
      this.io.use((socket, next) => this.middleware.preventInvalidConnection(socket, next))
      // Track validated connections (used by duplicate-connection prevention)
      this.io.use((socket, next) => this.middleware.storeConnectionRecord(socket, next))
      // Perform Room Joins
      this.io.use((socket, next) => this.middleware.performSelfRoomJoin(socket, next))
    }
  }

  /**
   * This can be repurposed by inheriting classes
   */
  perform_EventRegistrations()
  {
    // (Protected) General Registrations
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('create#user',     (data,callback)=>this.handle_Create    (socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('create#card',     (data,callback)=>this.handle_Create    (socket, EI_t.SPEC_CRD, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('update#user',     (data,callback)=>this.handle_Update    (socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('update#card',     (data,callback)=>this.handle_Update    (socket, EI_t.SPEC_CRD, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('update.all#user', (data,callback)=>this.handle_UpdateAll (socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('update.all#card', (data,callback)=>this.handle_UpdateAll (socket, EI_t.SPEC_CRD, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('query.all#user',       (data,callback)=>this.handle_QueryAll  (socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('query.all#card',       (data,callback)=>this.handle_QueryAll  (socket, EI_t.SPEC_CRD, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('query.all#report',     (data,callback)=>this.handle_QueryAll  (socket, EI_t.SPEC_REP, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('query.all#suggestion', (data,callback)=>this.handle_QueryAll  (socket, EI_t.SPEC_SUG, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('delete#user',     (data,callback)=>this.handle_Delete    (socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('delete#card',     (data,callback)=>this.handle_Delete    (socket, EI_t.SPEC_CRD, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('delete.all#user', (data,callback)=>this.handle_DeleteAll (socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.locals.flags.isTrustedSource && socket.on('delete.all#card', (data,callback)=>this.handle_DeleteAll (socket, EI_t.SPEC_CRD, data, callback)))
    // (Un-protected) General Registrations
    this.registerEvent(socket=>socket.on('query#user', (data,callback)=>this.handle_Query(socket, EI_t.SPEC_USR, data, callback)))
    this.registerEvent(socket=>socket.on('query#card', (data,callback)=>this.handle_Query(socket, EI_t.SPEC_CRD, data, callback)))
    
    // Meta Event Subscriptions
    // this.registerEvent(socket=>socket.on('task#periodics', (data,callback)=>this.handle_Periodics  (socket, EI_t.SPEC_NIL, data))) // TODO: Reimplement in the future (possibly mvp3)
    this.registerEvent(socket=>!socket.locals.flags.isTrustedSource && socket.on('disconnect', (data,callback)=>this.handle_Disconnect (socket, EI_t.SPEC_NIL, data, callback)))
  }
}
