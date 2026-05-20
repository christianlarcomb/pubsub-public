// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import Socketware_t  from './ps_modules/Socketware_t.js'
import { LogInfo, LogWarn, LogErr } from './ps_modules/LogMessage_t.js'
import PubSubClock_t from './ps_modules/PubSubClock_t.js'
import axios         from 'axios'
import { getSocketObjectsInRoom, normalizeSnowflakeId, detectAndSanitize } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Chat_Socketware_t.js'

/**
 * Chat Socketware - Socket.IO event handlers for Chat node
 *
 * This class extends Socketware_t to provide Socket.IO event handlers for the Chat microservice.
 * It handles chat room management (join/leave), message creation/deletion, user moderation,
 * and content filtering.
 *
 * @class Chat_Socketware_t
 * @extends {Socketware_t}
 *
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Content, Chats, Users, etc.)
 * @param {Object} appConfig.cache - In-memory cache
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.middleware - Common socket middleware instance
 *
 * @example
 * const chatSocketware = new Chat_Socketware_t({
 *   meta: { name: 'Chat', ip: '127.0.0.1', port: 3003, rootDir: '/path/to/chat' },
 *   storage: { Content: [], Chats: [], Users: [] },
 *   cache: {},
 *   drivers: { socket: io },
 *   middleware: commonSocketMiddleware
 * })
 */
export default
class Chat_Socketware_t extends Socketware_t {
  /**
   * Creates an instance of Chat_Socketware_t
   *
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig){
    super(appConfig)
    // Perform preflight checks before initialization
    this.preflightChecks()
  }

  /**
   * Initializes the Chat Socketware
   *
   * Configures middleware and registers all socket event handlers.
   *
   * @returns {void}
   *
   * @sideeffects
   * - Configures socket middleware via super.configure_Middleware()
   * - Registers event handlers via perform_EventRegistrations()
   */
  initialize()
  {
    super.configure_Middleware()
    this.perform_EventRegistrations()

    super.initialize()
  }

  /**
   * Registers socket event handlers for Chat node
   *
   * Registers the following events:
   * - `join#chat`: User joins a chat room (Content)
   * - `leave#chat`: User leaves a chat room
   * - `moderate#user`: Moderator actions (mute, suspend, mod)
   * - `create#message`: User sends a message
   * - `delete#message`: Moderator deletes a message
   * - `fetch#message`: Fetch a message by ID
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers socket event listeners via super.registerEvent()
   * - Logs registration start and completion
   * - Calls super.perform_EventRegistrations() for base handlers
   */
  perform_EventRegistrations()
  {
    LogInfo('Chat', __filename, 'Performing Chat socket.on event registrations...')

    // User-specific Event Handler Registrations
    super.registerEvent(socket=>socket.on('join#chat',   (data,cb)=>this.handle_JoinChat(socket, data, cb)))
    super.registerEvent(socket=>socket.on('leave#chat',  (data,cb)=>this.handle_LeaveChat(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#user:search',    (data,cb)=>this.handle_SearchDmUsers(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#request:list',   (data,cb)=>this.handle_ListDmRequests(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#request:create', (data,cb)=>this.handle_CreateDmRequest(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#request:accept', (data,cb)=>this.handle_AcceptDmRequest(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#request:dismiss',(data,cb)=>this.handle_DismissDmRequest(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#crypto:bundle:publish', (data,cb)=>this.handle_PublishSignalBundle(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#crypto:bundle:fetch',   (data,cb)=>this.handle_FetchSignalBundle(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#thread:list',  (data,cb)=>this.handle_ListDmThreads(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#thread:open',  (data,cb)=>this.handle_OpenDmThread(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#message:send', (data,cb)=>this.handle_SendDmMessage(socket, data, cb)))
    super.registerEvent(socket=>socket.on('dm#message:delete', (data,cb)=>this.handle_DeleteDmMessage(socket, data, cb)))

    super.registerEvent(socket=>socket.on('moderate#user', (data,cb)=>this.handle_UpdateUser(socket, data, cb)))

    // Engagement-specific Event Handler Registrations
    super.registerEvent(socket=>socket.on('create#message', (data,cb)=>this.handle_CreateMessage(socket, data, cb)))
    super.registerEvent(socket=>socket.on('pulse#chat-typing', (data,cb)=>this.handle_PulseChatTyping(socket, data, cb)))
    super.registerEvent(socket=>socket.on('pulse#dm-typing', (data,cb)=>this.handle_PulseDmTyping(socket, data, cb)))
    super.registerEvent(socket=>socket.on('delete#message', (data,cb)=>this.handle_RedactMessage(socket, data, cb)))
    super.registerEvent(socket=>socket.on('fetch#message', (data,cb)=>this.handle_FetchMessage(socket, data, cb)))

    // Registering the disconnect event to just leave a chat if part of one
    super.registerEvent(socket=>socket.on('disconnect', ()=> this.handle_LeaveChat(socket)))

    LogInfo('Chat', __filename, 'Chat socket.on event registrations complete.')

    // Perform all other traditional request subscription.
    super.perform_EventRegistrations()
  }

  /**
   * Handles query requests with array flattening
   *
   * Overrides parent handle_Query to add array flattening and ID normalization modes.
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {string} contentCtx - Content context (EI_t.SPEC_CNT, EI_t.SPEC_USR, etc.)
   * @param {Object} emitData - Query parameters
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Calls super.handle_Query() with custom query modes
   */
  handle_Query(socket, contentCtx, emitData, callback)
  {
    // Flatten array on query
    const custom_query = { ...emitData, modes: { arrayFlatten: true, normalizeIds: true }}
    super.handle_Query(socket, contentCtx, custom_query, callback)
  }

  getNormalizedSelfId(socket)
  {
    return normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
  }

  async appendDurableMessageEvent(eventName, payload, callback)
  {
    try {
      const mdbinUri = `http://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}`
      await axios.post(`${mdbinUri}/api/v1/mdbin/messages/enqueue`, {
        eventName,
        payload
      }, {
        headers: {
          'ms-secure-key': process.env.API_MS_SECURE_KEY
        }
      })
      return true
    } catch (err) {
      LogErr('Chat', __filename, 'Failed to queue durable message event before socket ack.', {
        eventName,
        error: err?.message || String(err)
      })
      callback && callback({ success: false, message: 'Message persistence is temporarily unavailable. Try again shortly.' })
      return false
    }
  }

  getReducedUserDoc(userDoc)
  {
    if (!userDoc?._id) return undefined

    const usernameRef = Array.isArray(userDoc?.identifier?.username)
      ? userDoc?.identifier?.username?.at(-1)
      : userDoc?.identifier?.username
    const titleRef = Array.isArray(userDoc?.identifier?.title)
      ? userDoc?.identifier?.title?.at(-1)
      : userDoc?.identifier?.title
    const bioRef = Array.isArray(userDoc?.identifier?.bio)
      ? userDoc?.identifier?.bio?.at(-1)
      : userDoc?.identifier?.bio
    const avatarRef = Array.isArray(userDoc?.media?.avatar)
      ? userDoc?.media?.avatar?.at(-1)
      : userDoc?.media?.avatar
    const bannerRef = Array.isArray(userDoc?.media?.banner)
      ? userDoc?.media?.banner?.at(-1)
      : userDoc?.media?.banner
    const colorsRef = Array.isArray(userDoc?.media?.colors)
      ? userDoc?.media?.colors?.at(-1)
      : userDoc?.media?.colors
    const permissionsRef = Array.isArray(userDoc?.status?.permissions)
      ? userDoc?.status?.permissions?.at(-1)
      : userDoc?.status?.permissions
    const preferencesRef = Array.isArray(userDoc?.preferences)
      ? userDoc?.preferences?.at(-1)?.content
      : userDoc?.preferences?.content || userDoc?.preferences

    return {
      _id: normalizeSnowflakeId(userDoc?._id),
      identifier: {
        username: { content: usernameRef?.content || userDoc?.username || 'unknown' },
        title: { content: titleRef?.content || '' },
        bio: { content: bioRef?.content || '' }
      },
      media: {
        avatar: { cdnPath: avatarRef?.cdnPath || userDoc?.primaryImagePath || '' },
        banner: { cdnPath: bannerRef?.cdnPath || userDoc?.secondaryImagePath || '' },
        colors: {
          primaryColorHex: colorsRef?.primaryColorHex || userDoc?.primaryColor || '#8B5CF6',
          secondaryColorHex: colorsRef?.secondaryColorHex || userDoc?.secondaryColor || '#334155',
          nameColorHex: colorsRef?.nameColorHex || userDoc?.nameColor || '#FFFFFF'
        }
      },
      status: {
        access: {
          level: userDoc?.status?.access?.level ?? userDoc?.accessLevel ?? 0
        },
        permissions: {
          level: permissionsRef?.level ?? userDoc?.permissionsLevel ?? 0
        }
      },
      preferences: preferencesRef || {}
    }
  }

  getDmThreadId(userAId, userBId)
  {
    return [normalizeSnowflakeId(userAId), normalizeSnowflakeId(userBId)]
      .filter(Boolean)
      .sort()
      .join(':')
  }

  getDmRequestId(senderId, recipientId)
  {
    return [normalizeSnowflakeId(senderId), normalizeSnowflakeId(recipientId)]
      .filter(Boolean)
      .join('->')
  }

  getDmThreadByParticipants(userAId, userBId)
  {
    const threadId = this.getDmThreadId(userAId, userBId)
    return this.appConfig.storage.DmThreads.find(thread => thread?._id === threadId)
  }

  getDmRequestByParticipants(senderId, recipientId)
  {
    const requestId = this.getDmRequestId(senderId, recipientId)
    return this.appConfig.storage.DmRequests.find(request => request?._id === requestId)
  }

  getSignalBundleByUser(userId, deviceId = 1)
  {
    return (this.appConfig.storage.SignalBundles || []).find(bundle =>
      normalizeSnowflakeId(bundle?.userId) === normalizeSnowflakeId(userId) &&
      Number(bundle?.deviceId) === Number(deviceId || 1)
    )
  }

  isValidSignalKeyRef(keyRef)
  {
    return Boolean(
      keyRef &&
      Number.isInteger(Number(keyRef?.id)) &&
      String(keyRef?.publicKey || '').length > 20
    )
  }

  normalizeSignalBundle(bundleRef, selfId)
  {
    const deviceId = Number(bundleRef?.deviceId || 1)
    const registrationId = Number(bundleRef?.registrationId)
    const oneTimePreKeys = Array.isArray(bundleRef?.oneTimePreKeys)
      ? bundleRef.oneTimePreKeys.slice(0, 100)
      : []

    if (!Number.isInteger(deviceId) || deviceId < 1 || deviceId > 127) return undefined
    if (!Number.isInteger(registrationId) || registrationId < 1) return undefined
    if (String(bundleRef?.identityKey || '').length < 20) return undefined
    if (!this.isValidSignalKeyRef(bundleRef?.signedPreKey)) return undefined
    if (!this.isValidSignalKeyRef(bundleRef?.kyberPreKey)) return undefined

    const normalizedPreKeys = oneTimePreKeys
      .filter(preKey => this.isValidSignalKeyRef(preKey))
      .map(preKey => ({
        id: Number(preKey.id),
        publicKey: String(preKey.publicKey)
      }))

    if (!normalizedPreKeys.length) return undefined

    return {
      userId: normalizeSnowflakeId(selfId),
      deviceId,
      registrationId,
      identityKey: String(bundleRef.identityKey),
      signedPreKey: {
        id: Number(bundleRef.signedPreKey.id),
        publicKey: String(bundleRef.signedPreKey.publicKey),
        signature: String(bundleRef.signedPreKey.signature || ''),
        timestamp: Number(bundleRef.signedPreKey.timestamp || 0)
      },
      kyberPreKey: {
        id: Number(bundleRef.kyberPreKey.id),
        publicKey: String(bundleRef.kyberPreKey.publicKey),
        signature: String(bundleRef.kyberPreKey.signature || ''),
        timestamp: Number(bundleRef.kyberPreKey.timestamp || 0)
      },
      oneTimePreKeys: normalizedPreKeys,
      updatedEpoch: new PubSubClock_t().getDateTimeAsEpoch()
    }
  }

  getEncryptedDmContents(data)
  {
    const encrypted = data?.contents?.encrypted || data?.encrypted
    if (!encrypted) return undefined

    const ciphertext = String(encrypted?.ciphertext || '')
    const messageType = Number(encrypted?.messageType)
    const senderDeviceId = Number(encrypted?.senderDeviceId || 1)
    const recipientDeviceId = Number(encrypted?.recipientDeviceId || 1)
    const clientMessageId = String(encrypted?.clientMessageId || '')

    if (!ciphertext || ciphertext.length > 65536) return undefined
    if (![2, 3].includes(messageType)) return undefined
    if (!Number.isInteger(senderDeviceId) || senderDeviceId < 1 || senderDeviceId > 127) return undefined
    if (!Number.isInteger(recipientDeviceId) || recipientDeviceId < 1 || recipientDeviceId > 127) return undefined

    return {
      encrypted: {
        protocol: 'signal',
        version: Number(encrypted?.version || 1),
        ...(clientMessageId ? { clientMessageId: clientMessageId.slice(0, 128) } : {}),
        ciphertext,
        messageType,
        senderDeviceId,
        recipientDeviceId
      }
    }
  }

  isDmMessageEncrypted(messageRef)
  {
    return Boolean(messageRef?.contents?.encrypted?.ciphertext)
  }

  createDmThread(userAId, userBId)
  {
    const psClock = new PubSubClock_t()
    const currentTime = psClock.getDateTimeAsEpoch()
    const participantIds = [normalizeSnowflakeId(userAId), normalizeSnowflakeId(userBId)]
      .filter(Boolean)
      .sort()
    const thread = {
      _id: this.getDmThreadId(userAId, userBId),
      participants: participantIds,
      meta: {
        createdEpoch: currentTime,
        updatedEpoch: currentTime
      },
      messages: []
    }

    this.appConfig.storage.DmThreads.push(thread)
    return thread
  }

  ensureDmThread(userAId, userBId)
  {
    return this.getDmThreadByParticipants(userAId, userBId) || this.createDmThread(userAId, userBId)
  }

  getUserDocById(userId)
  {
    return this.appConfig.storage.Users.find(userDoc => normalizeSnowflakeId(userDoc?._id) === normalizeSnowflakeId(userId))
  }

  getDmCounterpartyDoc(threadRef, selfId)
  {
    const targetUserId = threadRef?.participants?.find(participantId => normalizeSnowflakeId(participantId) !== normalizeSnowflakeId(selfId))
    return this.getUserDocById(targetUserId)
  }

  getFallbackDmCounterpartyMember(threadRef, selfId)
  {
    const targetUserId = threadRef?.participants?.find(participantId => normalizeSnowflakeId(participantId) !== normalizeSnowflakeId(selfId))
    const normalizedTargetUserId = normalizeSnowflakeId(targetUserId)
    if (!normalizedTargetUserId) return undefined

    const counterpartyMessage = [...(threadRef?.messages || [])]
      .reverse()
      .find(messageRef => normalizeSnowflakeId(messageRef?.meta?.poster?.uuid) === normalizedTargetUserId)
    const posterRef = counterpartyMessage?.meta?.poster || {}
    const username = posterRef?.username?.content || `user-${normalizedTargetUserId}`

    return {
      _id: normalizedTargetUserId,
      identifier: {
        username: { content: username },
        title: { content: `@${username}` },
        bio: { content: '' }
      },
      media: {
        avatar: { cdnPath: '' },
        banner: { cdnPath: '' },
        colors: {
          primaryColorHex: '#8B5CF6',
          secondaryColorHex: '#334155',
          nameColorHex: posterRef?.nameColorHex || '#FFFFFF'
        }
      },
      status: {
        access: {
          level: 0
        },
        permissions: {
          level: 0
        }
      },
      preferences: {}
    }
  }

  getDmThreadReduced(threadRef, selfId)
  {
    const counterpartyDoc = this.getDmCounterpartyDoc(threadRef, selfId)
    const reducedMember = this.getReducedUserDoc(counterpartyDoc) || this.getFallbackDmCounterpartyMember(threadRef, selfId)
    const latestMessage = threadRef?.messages?.at(-1)

    return {
      threadId: threadRef?._id,
      participantIds: [...(threadRef?.participants || [])],
      member: reducedMember,
      messages: [...(threadRef?.messages || [])],
      lastMessage: latestMessage,
      lastActive: latestMessage?.meta?.postedEpoch || threadRef?.meta?.updatedEpoch || threadRef?.meta?.createdEpoch || 0,
      isEncrypted: Boolean(threadRef?.messages?.some(messageRef => this.isDmMessageEncrypted(messageRef))),
      isBeta: true
    }
  }

  getReducedDmRequest(requestRef, selfId)
  {
    const senderDoc = this.getUserDocById(requestRef?.senderId)
    const recipientDoc = this.getUserDocById(requestRef?.recipientId)
    const direction = normalizeSnowflakeId(requestRef?.recipientId) === normalizeSnowflakeId(selfId) ? 'incoming' : 'outgoing'

    return {
      requestId: requestRef?._id,
      direction,
      createdEpoch: requestRef?.createdEpoch || requestRef?.message?.meta?.postedEpoch || 0,
      sender: this.getReducedUserDoc(senderDoc),
      recipient: this.getReducedUserDoc(recipientDoc),
      member: this.getReducedUserDoc(direction === 'incoming' ? senderDoc : recipientDoc),
      message: requestRef?.message,
      isEncrypted: this.isDmMessageEncrypted(requestRef?.message),
      isBeta: true
    }
  }

  async generateSnowflakeId()
  {
    const CRYPTO_COMPOSED_URI = 'http://' + process.env.API_CRYPTO_ADDR + ':' + process.env.API_CRYPTO_PORT
    const REQ_HDR = {
      headers: {
        context: 'snowflake',
        'ms-secure-key': process.env.API_MS_SECURE_KEY
      }
    }

    const snowflakeRes = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', undefined, REQ_HDR)
    return snowflakeRes?.data['PubSub Response']?.payload?.snowflake
  }

  createDmMessageObject({ socket, posterId, posterDoc, message, contents, postedEpoch, messageId })
  {
    return {
      _id: messageId,
      meta: {
        postedEpoch,
        poster: {
          uuid: normalizeSnowflakeId(posterId),
          suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid),
          username: {
            content: Array.isArray(posterDoc?.identifier?.username)
              ? posterDoc?.identifier?.username?.at(-1)?.content
              : posterDoc?.identifier?.username?.content || posterDoc?.username || 'unknown'
          },
          nameColorHex: Array.isArray(posterDoc?.media?.colors)
            ? posterDoc?.media?.colors?.at(-1)?.nameColorHex
            : posterDoc?.media?.colors?.nameColorHex || posterDoc?.nameColor || '#FFFFFF'
        }
      },
      contents: contents || {
        text: message
      }
    }
  }

  searchDmUsers(query, selfId, limit = 6)
  {
    const normalizedQuery = String(query || '').trim().toLowerCase()
    if (!normalizedQuery) return []

    return this.appConfig.storage.Users
      .filter(userDoc => normalizeSnowflakeId(userDoc?._id) !== normalizeSnowflakeId(selfId))
      .map(userDoc => {
        const reduced = this.getReducedUserDoc(userDoc)
        const username = String(reduced?.identifier?.username?.content || '').toLowerCase()
        const title = String(reduced?.identifier?.title?.content || '').toLowerCase()
        const bio = String(reduced?.identifier?.bio?.content || '').toLowerCase()

        let score = -1
        if (username === normalizedQuery) score = 100
        else if (username.startsWith(normalizedQuery)) score = 80
        else if (username.includes(normalizedQuery)) score = 60
        else if (title.startsWith(normalizedQuery)) score = 30
        else if (title.includes(normalizedQuery)) score = 20
        else if (bio.includes(normalizedQuery)) score = 10

        return score > -1 ? { score, member: reduced } : undefined
      })
      .filter(Boolean)
      .sort((left, right) => right.score - left.score || String(left?.member?._id).localeCompare(String(right?.member?._id)))
      .slice(0, limit)
      .map(result => result.member)
  }

  emitDmRequestAck(action, requestRef)
  {
    const senderRoomId = `user_id:${normalizeSnowflakeId(requestRef?.senderId)}`
    const recipientRoomId = `user_id:${normalizeSnowflakeId(requestRef?.recipientId)}`
    const senderPayload = {
      data: {
        action,
        request: this.getReducedDmRequest(requestRef, requestRef?.senderId)
      }
    }
    const recipientPayload = {
      data: {
        action,
        request: this.getReducedDmRequest(requestRef, requestRef?.recipientId)
      }
    }

    this.appConfig.drivers.socket.to(senderRoomId).emit('dm#request:ack', senderPayload)
    this.appConfig.drivers.socket.to(recipientRoomId).emit('dm#request:ack', recipientPayload)
  }

  emitDmMessageAck({ threadRef, senderDoc, recipientDoc, messageObj, senderId, recipientId, currentTime })
  {
    const senderRoomId = `user_id:${normalizeSnowflakeId(senderId)}`
    const recipientRoomId = `user_id:${normalizeSnowflakeId(recipientId)}`

    this.appConfig.drivers.socket.to(senderRoomId).emit('dm#message:ack', {
      data: {
        threadId: threadRef?._id,
        member: this.getReducedUserDoc(recipientDoc),
        message: messageObj,
        lastActive: currentTime,
        isEncrypted: this.isDmMessageEncrypted(messageObj),
        isBeta: true
      }
    })

    this.appConfig.drivers.socket.to(recipientRoomId).emit('dm#message:ack', {
      data: {
        threadId: threadRef?._id,
        member: this.getReducedUserDoc(senderDoc),
        message: messageObj,
        lastActive: currentTime,
        isEncrypted: this.isDmMessageEncrypted(messageObj),
        isBeta: true
      }
    })
  }

  emitDmMessageDeleteAck({ threadRef, messageId })
  {
    for (const participantId of threadRef?.participants || []) {
      this.appConfig.drivers.socket.to(`user_id:${normalizeSnowflakeId(participantId)}`).emit('dm#message:delete', {
        data: {
          threadId: threadRef?._id,
          messageId
        }
      })
    }
  }

  async handle_PublishSignalBundle(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to publish Signal keys.' })
      return
    }

    const bundle = this.normalizeSignalBundle(data?.bundle || data, selfId)
    if (!bundle) {
      callback && callback({ success: false, message: 'Signal key bundle is invalid.' })
      return
    }

    if (!Array.isArray(this.appConfig.storage.SignalBundles)) this.appConfig.storage.SignalBundles = []

    const existingIndex = this.appConfig.storage.SignalBundles.findIndex(bundleRef =>
      normalizeSnowflakeId(bundleRef?.userId) === selfId &&
      Number(bundleRef?.deviceId) === Number(bundle.deviceId)
    )
    const existingBundle = existingIndex === -1 ? undefined : this.appConfig.storage.SignalBundles[existingIndex]

    if (existingIndex === -1) this.appConfig.storage.SignalBundles.push(bundle)
    else this.appConfig.storage.SignalBundles[existingIndex] = bundle

    const durableOk = await this.appendDurableMessageEvent(
      'signal.bundle.published',
      {
        userId: selfId,
        deviceId: bundle.deviceId || 1,
        bundle
      },
      callback
    )
    if (!durableOk) {
      if (existingIndex === -1) this.appConfig.storage.SignalBundles.pop()
      else this.appConfig.storage.SignalBundles[existingIndex] = existingBundle
      return
    }

    callback && callback({
      success: true,
      message: 'Signal key bundle published.',
      data: {
        bundle: {
          ...bundle,
          oneTimePreKeyCount: bundle.oneTimePreKeys.length
        }
      }
    })
  }

  handle_FetchSignalBundle(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    const targetUserId = normalizeSnowflakeId(data?.targetUserId)
    const deviceId = Number(data?.deviceId || 1)
    const unavailableResponse = { success: false, message: 'User\'s inbox is currently unavailable.' }

    if (!selfId) {
      LogWarn(this.appConfig.meta.name, __filename, 'Signal bundle fetch rejected: unauthenticated socket.', { socketId: socket?.id })
      callback && callback(unavailableResponse)
      return
    }
    if (!targetUserId) {
      LogWarn(this.appConfig.meta.name, __filename, 'Signal bundle fetch rejected: missing target user.', { requesterId: selfId, deviceId })
      callback && callback(unavailableResponse)
      return
    }
    if (targetUserId === selfId) {
      LogWarn(this.appConfig.meta.name, __filename, 'Signal bundle fetch rejected: requester targeted self.', { requesterId: selfId, deviceId })
      callback && callback(unavailableResponse)
      return
    }

    const targetUserDoc = this.getUserDocById(targetUserId)
    if (!targetUserDoc) {
      LogWarn(this.appConfig.meta.name, __filename, 'Signal bundle fetch rejected: target user not found.', { requesterId: selfId, targetUserId, deviceId })
      callback && callback(unavailableResponse)
      return
    }

    const bundle = this.getSignalBundleByUser(targetUserId, deviceId)
    if (!bundle) {
      LogWarn(this.appConfig.meta.name, __filename, 'Signal bundle fetch rejected: target bundle not found.', { requesterId: selfId, targetUserId, deviceId })
      callback && callback(unavailableResponse)
      return
    }

    callback && callback({
      success: true,
      message: 'Resolved Signal key bundle.',
      data: {
        bundle: {
          ...bundle,
          oneTimePreKey: bundle.oneTimePreKeys?.[0]
        }
      }
    })
  }

  handle_SearchDmUsers(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    const { query = '', limit = 6 } = data || {}

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to search users.' })
      return
    }

    callback && callback({
      success: true,
      message: 'Resolved matching users.',
      data: {
        members: this.searchDmUsers(query, selfId, limit)
      }
    })
  }

  handle_ListDmRequests(socket, _, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to list direct-message requests.' })
      return
    }

    const reducedRequests = this.appConfig.storage.DmRequests
      .filter(requestRef => normalizeSnowflakeId(requestRef?.senderId) === selfId || normalizeSnowflakeId(requestRef?.recipientId) === selfId)
      .map(requestRef => this.getReducedDmRequest(requestRef, selfId))
      .filter(Boolean)
      .sort((left, right) => (right?.createdEpoch || 0) - (left?.createdEpoch || 0))

    callback && callback({
      success: true,
      message: 'Resolved direct-message requests.',
      data: {
        requests: reducedRequests
      }
    })
  }

  async handle_CreateDmRequest(socket, data, callback)
  {
    let { message, targetUserId } = data || {}
    const encryptedContents = this.getEncryptedDmContents(data)

    const selfId = this.getNormalizedSelfId(socket)
    const selfUserDoc = socket?.locals?.references?.db?.userDocRef || this.getUserDocById(selfId)
    const psClock = new PubSubClock_t()
    const currentTime = psClock.getDateTimeAsEpoch()

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to create direct-message requests.' })
      return
    }

    targetUserId = normalizeSnowflakeId(targetUserId)
    if (!targetUserId) {
      callback && callback({ success: false, message: 'A target user is required.' })
      return
    }
    if (targetUserId === selfId) {
      callback && callback({ success: false, message: 'You cannot message yourself.' })
      return
    }

    const targetUserDoc = this.getUserDocById(targetUserId)
    if (!targetUserDoc) {
      callback && callback({ success: false, message: 'The requested user is unavailable.' })
      return
    }

    const existingThreadRef = this.getDmThreadByParticipants(selfId, targetUserId)
    if (existingThreadRef) {
      callback && callback({ success: false, message: 'A direct-message thread already exists with this user.' })
      return
    }

    let cleaned
    if (encryptedContents) {
      cleaned = undefined
    } else {
      message = String(message || '').trim()
      if (!message) {
        callback && callback({ success: false, message: 'Message cannot be empty.' })
        return
      }

      const sanitizedMessage = detectAndSanitize({ text: message, maxLen: 2500 })
      if (!sanitizedMessage.ok) {
        callback && callback({ success: false, message: 'Message does not meet application standards.' })
        return
      }
      cleaned = sanitizedMessage.cleaned
    }

    let messageId
    try {
      messageId = await this.generateSnowflakeId()
    } catch (_) {
      callback && callback({ success: false, message: 'Something went wrong with internal processing! Try again later!' })
      return
    }

    const messageObj = this.createDmMessageObject({
      socket,
      posterId: selfId,
      posterDoc: selfUserDoc,
      message: cleaned,
      contents: encryptedContents,
      postedEpoch: currentTime,
      messageId
    })

    const requestId = this.getDmRequestId(selfId, targetUserId)
    const existingRequestIndex = this.appConfig.storage.DmRequests.findIndex(requestRef => requestRef?._id === requestId)
    const existingRequestRef = existingRequestIndex === -1 ? undefined : this.appConfig.storage.DmRequests[existingRequestIndex]
    const requestRef = {
      _id: requestId,
      threadId: this.getDmThreadId(selfId, targetUserId),
      senderId: selfId,
      recipientId: targetUserId,
      createdEpoch: currentTime,
      message: messageObj
    }

    if (existingRequestIndex === -1) this.appConfig.storage.DmRequests.push(requestRef)
    else this.appConfig.storage.DmRequests[existingRequestIndex] = requestRef

    const durableOk = await this.appendDurableMessageEvent(
      'dm.request.upserted',
      {
        request: requestRef,
        status: 'pending'
      },
      callback
    )
    if (!durableOk) {
      if (existingRequestIndex === -1) this.appConfig.storage.DmRequests.pop()
      else this.appConfig.storage.DmRequests[existingRequestIndex] = existingRequestRef
      return
    }

    this.emitDmRequestAck(existingRequestIndex === -1 ? 'created' : 'updated', requestRef)

    callback && callback({
      success: true,
      message: 'Direct-message request sent.',
      data: {
        request: this.getReducedDmRequest(requestRef, selfId)
      }
    })
  }

  handle_ListDmThreads(socket, _, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to list direct messages.' })
      return
    }

    const dmThreads = this.appConfig.storage.DmThreads
    const participantThreads = dmThreads.filter(threadRef => threadRef?.participants?.some(participantId => normalizeSnowflakeId(participantId) === selfId))
    const reducedParticipantThreads = participantThreads.map(threadRef => this.getDmThreadReduced(threadRef, selfId))
    const validReducedThreads = reducedParticipantThreads.filter(threadRef => threadRef?.threadId && threadRef?.member?._id)
    const reducedThreads = validReducedThreads.sort((left, right) => (right?.lastActive || 0) - (left?.lastActive || 0))

    callback && callback({
      success: true,
      message: 'Resolved direct-message threads.',
      data: {
        threads: reducedThreads
      }
    })
  }

  handle_OpenDmThread(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    const targetUserId = normalizeSnowflakeId(data?.targetUserId)

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to open direct messages.' })
      return
    }
    if (!targetUserId) {
      callback && callback({ success: false, message: 'A target user is required.' })
      return
    }
    if (targetUserId === selfId) {
      callback && callback({ success: false, message: 'You cannot direct-message yourself.' })
      return
    }

    const targetUserDoc = this.getUserDocById(targetUserId)
    if (!targetUserDoc) {
      callback && callback({ success: false, message: 'The requested user is unavailable.' })
      return
    }

    const threadRef = this.getDmThreadByParticipants(selfId, targetUserId)
    if (!threadRef) {
      callback && callback({ success: false, message: 'No direct-message thread exists with this user yet.' })
      return
    }

    callback && callback({
      success: true,
      message: 'Resolved direct-message thread.',
      data: {
        thread: this.getDmThreadReduced(threadRef, selfId)
      }
    })
  }

  async handle_SendDmMessage(socket, data, callback)
  {
    let { message, targetUserId } = data || {}
    const encryptedContents = this.getEncryptedDmContents(data)

    const selfId = this.getNormalizedSelfId(socket)
    const selfUserDoc = socket?.locals?.references?.db?.userDocRef || this.getUserDocById(selfId)
    const psClock = new PubSubClock_t()
    const currentTime = psClock.getDateTimeAsEpoch()

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to send direct messages.' })
      return
    }

    targetUserId = normalizeSnowflakeId(targetUserId)
    if (!targetUserId) {
      callback && callback({ success: false, message: 'A target user is required.' })
      return
    }
    if (targetUserId === selfId) {
      callback && callback({ success: false, message: 'You cannot direct-message yourself.' })
      return
    }

    const targetUserDoc = this.getUserDocById(targetUserId)
    if (!targetUserDoc) {
      callback && callback({ success: false, message: 'The requested user is unavailable.' })
      return
    }

    const threadRef = this.getDmThreadByParticipants(selfId, targetUserId)
    if (!threadRef) {
      callback && callback({ success: false, message: 'Message requests must be accepted before you can chat here.' })
      return
    }

    let cleaned
    if (encryptedContents) {
      cleaned = undefined
    } else {
      message = String(message || '').trim()
      if (!message) {
        callback && callback({ success: false, message: 'Message cannot be empty.' })
        return
      }

      const sanitizedMessage = detectAndSanitize({ text: message, maxLen: 2500 })
      if (!sanitizedMessage.ok) {
        callback && callback({ success: false, message: 'Message does not meet application standards.' })
        return
      }
      cleaned = sanitizedMessage.cleaned
    }

    let snowflakeID
    try {
      snowflakeID = await this.generateSnowflakeId()
    } catch (_) {
      callback && callback({ success: false, message: 'Something went wrong with internal processing! Try again later!' })
      return
    }

    const messageObj = this.createDmMessageObject({
      socket,
      posterId: selfId,
      posterDoc: selfUserDoc,
      message: cleaned,
      contents: encryptedContents,
      postedEpoch: currentTime,
      messageId: snowflakeID
    })

    const previousThreadUpdatedEpoch = threadRef.meta.updatedEpoch
    threadRef.messages.push(messageObj)
    threadRef.meta.updatedEpoch = currentTime

    const durableOk = await this.appendDurableMessageEvent(
      'dm.message.created',
      {
        threadId: threadRef._id,
        participantIds: threadRef.participants || [selfId, targetUserId],
        message: messageObj
      },
      callback
    )
    if (!durableOk) {
      threadRef.messages = threadRef.messages.filter(messageRef => String(messageRef?._id) !== String(messageObj?._id))
      threadRef.meta.updatedEpoch = previousThreadUpdatedEpoch
      return
    }

    this.emitDmMessageAck({ threadRef, senderDoc: selfUserDoc, recipientDoc: targetUserDoc, messageObj, senderId: selfId, recipientId: targetUserId, currentTime })

    callback && callback({
      success: true,
      message: 'Direct message sent!',
      data: {
        threadId: threadRef._id,
        message: messageObj
      }
    })
  }

  async handle_DeleteDmMessage(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    const threadId = String(data?.threadId || '')
    const messageId = String(data?.messageId || '')

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to delete direct messages.' })
      return
    }
    if (!threadId || !messageId) {
      callback && callback({ success: false, message: 'A thread and message are required.' })
      return
    }

    const threadRef = this.appConfig.storage.DmThreads.find(thread => thread?._id === threadId)
    if (!threadRef) {
      callback && callback({ success: false, message: 'The requested direct-message thread could not be found.' })
      return
    }
    if (!threadRef?.participants?.some(participantId => normalizeSnowflakeId(participantId) === selfId)) {
      callback && callback({ success: false, message: 'You do not have access to this direct-message thread.' })
      return
    }

    const messageIndex = threadRef.messages.findIndex(messageRef => String(messageRef?._id) === messageId)
    if (messageIndex === -1) {
      callback && callback({ success: false, message: 'The requested message could not be found.' })
      return
    }
    if (normalizeSnowflakeId(threadRef.messages[messageIndex]?.meta?.poster?.uuid) !== selfId) {
      callback && callback({ success: false, message: 'You can only delete your own direct messages.' })
      return
    }

    const removedMessage = threadRef.messages[messageIndex]
    const previousThreadUpdatedEpoch = threadRef.meta.updatedEpoch
    threadRef.messages.splice(messageIndex, 1)
    threadRef.meta.updatedEpoch = threadRef.messages.at(-1)?.meta?.postedEpoch || threadRef.meta.createdEpoch || Date.now()

    const durableOk = await this.appendDurableMessageEvent(
      'dm.message.deleted',
      {
        threadId: threadRef._id,
        participantIds: threadRef.participants || [],
        messageId,
        deletedEpoch: Date.now()
      },
      callback
    )
    if (!durableOk) {
      threadRef.messages.splice(messageIndex, 0, removedMessage)
      threadRef.meta.updatedEpoch = previousThreadUpdatedEpoch
      return
    }

    this.emitDmMessageDeleteAck({ threadRef, messageId })

    callback && callback({
      success: true,
      message: 'Direct message deleted.',
      data: {
        threadId,
        messageId
      }
    })
  }

  async handle_AcceptDmRequest(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    const requestId = String(data?.requestId || '')
    const requestIndex = this.appConfig.storage.DmRequests.findIndex(requestRef => requestRef?._id === requestId)
    const requestRef = this.appConfig.storage.DmRequests[requestIndex]

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to accept direct-message requests.' })
      return
    }
    if (!requestRef) {
      callback && callback({ success: false, message: 'The specified request could not be found.' })
      return
    }
    if (normalizeSnowflakeId(requestRef?.recipientId) !== selfId) {
      callback && callback({ success: false, message: 'Only the recipient can accept this request.' })
      return
    }

    const senderDoc = this.getUserDocById(requestRef?.senderId)
    const recipientDoc = this.getUserDocById(requestRef?.recipientId)
    const threadRef = this.ensureDmThread(requestRef?.senderId, requestRef?.recipientId)
    const previousThreadUpdatedEpoch = threadRef.meta.updatedEpoch
    const hadAcceptedMessage = threadRef.messages.some(messageRef => String(messageRef?._id) === String(requestRef?.message?._id))
    threadRef.messages.push(requestRef.message)
    threadRef.meta.updatedEpoch = requestRef?.message?.meta?.postedEpoch || requestRef?.createdEpoch || Date.now()

    this.appConfig.storage.DmRequests.splice(requestIndex, 1)

    const requestDurableOk = await this.appendDurableMessageEvent(
      'dm.request.accepted',
      {
        request: requestRef,
        status: 'accepted'
      },
      callback
    )
    if (!requestDurableOk) {
      if (!hadAcceptedMessage) threadRef.messages = threadRef.messages.filter(messageRef => String(messageRef?._id) !== String(requestRef?.message?._id))
      threadRef.meta.updatedEpoch = previousThreadUpdatedEpoch
      this.appConfig.storage.DmRequests.splice(requestIndex, 0, requestRef)
      return
    }

    const messageDurableOk = await this.appendDurableMessageEvent(
      'dm.message.created',
      {
        threadId: threadRef._id,
        participantIds: threadRef.participants || [requestRef?.senderId, requestRef?.recipientId],
        message: requestRef.message
      },
      callback
    )
    if (!messageDurableOk) {
      if (!hadAcceptedMessage) threadRef.messages = threadRef.messages.filter(messageRef => String(messageRef?._id) !== String(requestRef?.message?._id))
      threadRef.meta.updatedEpoch = previousThreadUpdatedEpoch
      this.appConfig.storage.DmRequests.splice(requestIndex, 0, requestRef)
      return
    }

    this.emitDmRequestAck('accepted', requestRef)
    this.emitDmMessageAck({
      threadRef,
      senderDoc,
      recipientDoc,
      messageObj: requestRef.message,
      senderId: requestRef?.senderId,
      recipientId: requestRef?.recipientId,
      currentTime: threadRef.meta.updatedEpoch
    })

    callback && callback({
      success: true,
      message: 'Direct-message request accepted.',
      data: {
        thread: this.getDmThreadReduced(threadRef, selfId)
      }
    })
  }

  async handle_DismissDmRequest(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    const requestId = String(data?.requestId || '')
    const requestIndex = this.appConfig.storage.DmRequests.findIndex(requestRef => requestRef?._id === requestId)
    const requestRef = this.appConfig.storage.DmRequests[requestIndex]

    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to dismiss direct-message requests.' })
      return
    }
    if (!requestRef) {
      callback && callback({ success: false, message: 'The specified request could not be found.' })
      return
    }
    if (![normalizeSnowflakeId(requestRef?.senderId), normalizeSnowflakeId(requestRef?.recipientId)].includes(selfId)) {
      callback && callback({ success: false, message: 'You do not have access to this request.' })
      return
    }

    this.appConfig.storage.DmRequests.splice(requestIndex, 1)

    const durableOk = await this.appendDurableMessageEvent(
      'dm.request.dismissed',
      {
        request: requestRef,
        status: 'dismissed'
      },
      callback
    )
    if (!durableOk) {
      this.appConfig.storage.DmRequests.splice(requestIndex, 0, requestRef)
      return
    }

    this.emitDmRequestAck('dismissed', requestRef)

    callback && callback({
      success: true,
      message: 'Direct-message request dismissed.'
    })
  }

  /**
   * Handles user joining a chat room (Content)
   *
   * Validates user permissions, checks for suspensions, updates impression tracking,
   * and joins the socket to the Content room. Returns chat metadata to the user.
   *
   * Socket Event: `join#chat`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Join request data
   * @param {string} data.contentId - Content ID to join
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Content, this.appConfig.storage.Chats, socket.locals
   * - Writes to: chatRef.impressions (count, uuids Set), socket.locals.references
   * - Emits socket events: 'join#content-ack' to other users in the room
   * - Joins socket to Content room
   *
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string, data: Object } - Success
   *
   * @note
   * - Validates Content accessibility and user permissions
   * - Checks for chat-level suspensions (separate from Content-level)
   * - Prevents double connection (idempotent)
   * - Updates impression tracking (unique user count)
   */
  handle_JoinChat(socket, data, callback)
  {
    // Grab current time object
    const psClock     = new PubSubClock_t()
    const currentTime = psClock?.getDateTimeAsEpoch()

    // Useful vars
    const { contentId=undefined } = data
    const selfId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    // Check join readiness flag
    const readinessFlag = this.appConfig.cache.JoinReadinessFlags?.[selfId]
    if (!readinessFlag || readinessFlag.expiresAt < currentTime || readinessFlag.contentId !== contentId)
    {
      callback && callback({ success: false, message: 'Join not authorized. Please join via Session first.' })
      return
    }

    // # Content validation(s)
    const { isAccessible, roomRef: chatRef, contentRef, errors: content_errs } = this.middleware.isContentAccessibleCheck(contentId, 'Chats', { userId: selfId })
    if (!isAccessible)
    {
      callback && callback({ success: false, message: content_errs.join('|') })
      return
    }

    // # User Validation(s)
    // ## Application Level
    const { isAvail: isPermissable, errors: user_errs }  = this.middleware.isUserPermissableCheck(socket, contentRef)
    if (!isPermissable)
    {
      callback && callback({ success: false, message: user_errs.join('|') })
      return
    }
    // ## Content Level
    const userExpirationRef = chatRef?.meta?.member_statuses?.suspended?.find(usr => normalizeSnowflakeId(usr?.uuid) === normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id))
    const isUserSuspendedFromChat = userExpirationRef?.expiration === -1 || userExpirationRef?.expiration >= currentTime
    if (isUserSuspendedFromChat)
    {
      callback && callback({ success: false, message: 'You cannot join content you have been suspended from!' })
      return
    }

    // ~~~ VALIDATION COMPLETE - Continue... ~~~

    // 0. Useful vars

    // Update impression tracking
    const isImpressionNotAccountedFor = !chatRef.impressions.uuids.has(selfId)
    if (isImpressionNotAccountedFor) {
      chatRef.impressions.uuids.add(selfId)
      chatRef.impressions.count = [...chatRef.impressions.uuids].length
    }

    // 3.) Update Socket Locals
    socket.locals.references.db.contentDocRef = chatRef?.meta?.contentRef
    socket.locals.references.chat.chatRef  = chatRef

    // 4.) Create reduced copy of data to return
    const chatRefReduced = structuredClone(chatRef)
    chatRefReduced.impressions.uuids = [...chatRefReduced.impressions.uuids]
    delete chatRefReduced.meta.contentRef

    // 5. Join room
    const isAlreadyWithinRoom = socket?.rooms?.has(contentId)
    !isAlreadyWithinRoom && socket?.join(contentId)

    // 6.) Craft reduced user doc.
    const selfDocRef = socket?.locals?.references?.db?.userDocRef
    const selfDocNormalized = {
      _id: normalizeSnowflakeId(selfDocRef._id),
      identifier: {
        bio:      selfDocRef?.identifier?.bio?.at(-1),
        title:    selfDocRef?.identifier?.title?.at(-1),
        username: selfDocRef?.identifier?.username?.at(-1)
      },
      media: {
        avatar: selfDocRef?.media?.avatar?.at(-1),
        banner: selfDocRef?.media?.banner?.at(-1),
        colors: selfDocRef?.media?.colors?.at(-1)
      },
      preferences: selfDocRef?.preferences?.at(-1),
      status: {
        access: selfDocRef?.status?.access,
        permissions: selfDocRef?.status?.permissions?.at(-1)
      }
    }

    // 7.) OTHERS SEND - chat meta data updated + user document who joined
    this?.io?.to(contentId)?.emit('join#content-ack', { chat: chatRefReduced, user: selfDocNormalized})

    // 8.) Remove readiness flag
    delete this.appConfig.cache.JoinReadinessFlags[selfId]

    // 9.) SELF RETURN - chat information
    callback && callback({ success: true, message: 'Successfully joined the Content.', data: chatRefReduced })
  }


  /**
   * Handles user leaving a chat room (Content)
   *
   * Removes user from impression tracking, leaves the socket room, and notifies
   * other users in the room.
   *
   * Socket Event: `leave#chat`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} _ - Unused data parameter
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Chats
   * - Writes to: chatRef.impressions (count, uuids Set), socket.locals.references (clears)
   * - Emits socket events: 'leave#content-ack' to other users in the room
   * - Leaves socket from Content room
   *
   * @throws {callback} { success: false, message: string } - Validation failed or nothing to do
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Validates Content accessibility and user permissions
   * - Disables capacity check for leave operations
   * - Disables already-connected check for leave operations
   */
  handle_LeaveChat(socket, _, callback)
  {
    // Assumed to be populated.
    let contentId = normalizeSnowflakeId(socket?.locals?.references?.db?.contentDocRef?._id)
    let selfId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    if (!contentId) { return callback && callback({ success: false, message: 'Nothing to do.' }) }

    // # Content validation(s)
    const { isAccessible, roomRef: chatRef, contentRef, errors: content_errs } = this.middleware.isContentAccessibleCheck(contentId, 'Chats', { capacityCheck: false }) // opt: disable cap check
    if (!isAccessible)
    {
      callback && callback({ success: false, message: content_errs.join('|') })
      return
    }

    // # User Validation(s)
    const { isAvail: isPermissable, errors: user_errs } = this.middleware.isUserPermissableCheck(socket, contentRef, { alreadyConnCheck: false }) // opt: disable already conn check
    if (!isPermissable)
    {
      callback && callback({ success: false, message: user_errs.join('|') })
      return
    }

    // ~~~ VALIDATION COMPLETE - Continue... ~~~

    // 1.) Leave Room
    socket.leave(contentId)

    // 2.) Purge self from connected UUIDs set
    chatRef?.impressions?.uuids?.delete(selfId)
    chatRef.impressions.count = [...chatRef.impressions.uuids].length

    // 3.) Update socket locals Content document reference
    socket.locals.references.db.contentDocRef  = undefined
    socket.locals.references.chat.chatRef   = undefined

    // 4.) Emit self-user id to others in chat (room)
    this.io.to(contentId).emit('leave#content-ack', { status: 'OK', message: 'User has left', data: { _id: selfId, connected_uuids: [...chatRef.impressions.uuids] }})

    // 5.) Send success ack
    callback && callback({ success: true, message: 'Successfully left the Content!' })
  }

  /**
   * Handles message creation in a chat room
   *
   * Validates user permissions, checks message content against community standards,
   * validates chat preferences (access, mode, slow-seconds), generates message ID,
   * and broadcasts message to all users in the room.
   *
   * Socket Event: `create#message`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Message creation data
   * @param {string} data.message - Message text content
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Content, this.appConfig.storage.Chats
   * - Makes HTTP requests to: Crypto node (snowflake ID generation)
   * - Writes to: chatRef.messages (pushes new message), socket.locals.meta.lastMessageEpoch
   * - Emits socket events: 'create#message-ack' to all users in the Content room
   *
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Validates user is connected to a Content
   * - Checks for suspensions and mutes (chat-level)
   * - Applies content filtering (detectAndSanitize) based on Content preferences
   * - Validates chat access (open, self, verified), mode (normal, emote, silent), and slow-seconds
   * - Generates snowflake ID via Crypto node
   * - Message max length: 250 characters for streams, 2500 for groups
   */
  async handle_CreateMessage(socket, data, callback)
  {
    // 0. Parse Request
    let { message } = data

    // 1. Define useful variables
    const userRef     = socket?.locals?.references?.db?.userDocRef
    const contentRef     = socket?.locals?.references?.db?.contentDocRef
    const chatRef     = socket?.locals?.references?.chat?.chatRef
    const contentId      = normalizeSnowflakeId(contentRef?._id)
    const psClock     = new PubSubClock_t()
    const currentTime = psClock?.getDateTimeAsEpoch()

    // 2. Check if user is even connected to a Content
    const isChatJoined = chatRef !== undefined
    if (!isChatJoined)
    {
      callback && callback({ success: false, message: 'You are not currently connected to a Content.' })
      return
    }

    // 3. Check Content (still) exists within Content storage
    //     Note: Assumed to be populated
    //     Note: If not present - Content was never available or has since been removed
    const isContentAvail = this.appConfig?.storage?.Content?.find(doc => {
      const docIdNormalized = normalizeSnowflakeId(doc._id)
      return docIdNormalized === contentId
    })
    // Performing check
    if (!isContentAvail)
    {
      callback && callback({ success: false, message: 'Content within locals storage is no-longer available.' })
      return
    }

    // 4. Determine user is in good status (not muted, not banned).
    //     Banned users should not be reaching this logic as they should
    //     have undefined locals but adding the check here just in case.

    // Search Chat Meta lists
    const suspensionRef = chatRef?.meta?.member_statuses?.suspended?.find(sus => normalizeSnowflakeId(sus.uuid) === normalizeSnowflakeId(userRef?._id))
    const muteRef       = chatRef?.meta?.member_statuses?.muted?.find(mute => normalizeSnowflakeId(mute.uuid) === normalizeSnowflakeId(userRef?._id))
    // Check against found references if found
    const isSuspended   = suspensionRef?.expiration === -1 || suspensionRef?.expiration >= currentTime
    const isMuted       = muteRef?.expiration       === -1 || muteRef?.expiration >= currentTime
    // Overall check
    const isNotPermitted = isSuspended || isMuted
    if (isNotPermitted)
    {
      callback && callback({ success: false, message: 'Your communication permissions have been restricted. Rejecting send...' })
      return
    }

    // 5. Checking if message meets community standards
    const automodLevel = contentRef?.preferences?.at(-1)?.content?.safety?.automodLevel
    const linkPolicy = contentRef?.preferences?.at(-1)?.content?.safety?.linkPolicy
    const contentType = contentRef?.preferences?.at(-1)?.content?.type
    const maxLen = contentType === 'stream' ? 250 : 2500
    const { ok, cleaned } = detectAndSanitize({ text: message, maxLen, automodLevel, linkPolicy })
    if (!ok) {
      callback && callback({ success: false, message: 'Message does not meet community and/or configured Content standards.' })
      return
    }
    message = cleaned // ensuring filtered (or not) message prevails given community/content standards

    // 6. Validate chat preferences (access, mode, slow-seconds)
    const chatPrefs = contentRef?.preferences?.at(-1)?.content?.chat
    const chatAccess = chatPrefs?.access || 'open'
    const chatMode = chatPrefs?.mode || 'normal'
    const slowSeconds = chatPrefs?.slowSeconds || 0

    // 6a. Access control validation
    if (chatAccess === 'self') {
      const contentPosterUuid = normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)
      const selfUuid = normalizeSnowflakeId(userRef?._id)
      if (contentPosterUuid !== selfUuid) {
        callback && callback({ success: false, message: 'Chat access restricted to content owner only.' })
        return
      }
    } else if (chatAccess === 'verified') {
      // TODO: Implement verified email check when available
      // For now, allow all users (verified access not yet implemented)
      // const isVerified = userRef?.secured?.credentials?.email?.verified || false
      // if (!isVerified) {
      //   callback && callback({ success: false, message: 'Chat access requires verified email.' })
      //   return
      // }
    }
    // 'open' access allows anyone to chat (no validation needed)

    // 6b. Chat mode validation
    if (chatMode === 'emote') {
      // In emote mode, only allow messages that appear to be emotes
      // Basic check: message should contain only emotes, spaces, and punctuation
      const emoteRegex = /^[\p{Emoji}\p{Emoji_Component}\p{Emoji_Modifier}\p{Emoji_Modifier_Base}\s\.,!?\-]+$/u
      if (!emoteRegex.test(message)) {
        callback && callback({ success: false, message: 'Chat mode restricted to emotes only.' })
        return
      }
    } else if (chatMode === 'silent') {
      // Silent mode blocks all messages
      callback && callback({ success: false, message: 'Chat is currently in silent mode.' })
      return
    }
    // 'normal' and 'slow' modes allow all content (additional slow check below)

    // 6c. Slow mode timing validation
    if (slowSeconds > 0) {
      // Check if user has sent a message recently within the slow period
      const lastMessageTime = socket?.locals?.meta?.lastMessageEpoch

      if (lastMessageTime && (currentTime - lastMessageTime) < (slowSeconds * 1000)) {
        const remainingSeconds = Math.ceil(((slowSeconds * 1000) - (currentTime - lastMessageTime)) / 1000)
        callback && callback({ success: false, message: `Slow mode active. Please wait ${remainingSeconds} seconds before sending another message.` })
        return
      }
    }

    // 7. Crypto: Fetch Snowflake ID for Message
    const CRYPTO_COMPOSED_URI = 'http://' + process.env.API_CRYPTO_ADDR + ':' + process.env.API_CRYPTO_PORT
    const REQ_HDR = {
      headers: {
        context: 'snowflake',
        'ms-secure-key': process.env.API_MS_SECURE_KEY
      }
    }
    let snowflakeID
    try {
      // assigning initial request return
      snowflakeID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', undefined, REQ_HDR)
      // parsing only information needed
      snowflakeID = snowflakeID?.data['PubSub Response']?.payload?.snowflake
    } catch (_) {
      callback && callback({ success: false, message: 'Something went wrong with internal processing! Try again later!' })
      return
    }

    // 8. Add the message to the messages list
    const messageObj = {
      _id: snowflakeID,

      meta: {
        postedEpoch: currentTime,

        poster: {
          uuid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid),
          suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
        }
      },

      contents: {
        text: message,
        // attachments: [] // TODO: Implement attachments later
      }
    }
    chatRef.messages.push(messageObj)

    // 9. Update socket locals last message epoch
    const previousLastMessageEpoch = socket.locals.meta.lastMessageEpoch
    socket.locals.meta.lastMessageEpoch = currentTime

    const durableOk = await this.appendDurableMessageEvent(
      'chat.message.created',
      {
        contentId,
        message: messageObj
      },
      callback
    )
    if (!durableOk) {
      chatRef.messages = chatRef.messages.filter(messageRef => String(messageRef?._id) !== String(messageObj?._id))
      socket.locals.meta.lastMessageEpoch = previousLastMessageEpoch
      return
    }

    // 10. Emit data to everyone in the room of new message
    this.appConfig.drivers.socket.to(contentId).emit('create#message-ack', { data: messageObj })

    // 11. Respond with ack
    callback && callback({ success: true, message: 'Message sent!' })
  }

  /**
   * Ephemeral typing pulse for non-stream content chat rooms.
   * Socket Event: `pulse#chat-typing`
   */
  handle_PulseChatTyping(socket, _data, callback)
  {
    const userRef = socket?.locals?.references?.db?.userDocRef
    const contentRef = socket?.locals?.references?.db?.contentDocRef
    const chatRef = socket?.locals?.references?.chat?.chatRef
    const contentId = normalizeSnowflakeId(contentRef?._id)
    const psClock = new PubSubClock_t()
    const currentTime = psClock.getDateTimeAsEpoch()

    if (!chatRef || !contentId) {
      callback && callback({ success: false, message: 'You are not currently connected to a Content.' })
      return
    }

    const isContentAvail = this.appConfig?.storage?.Content?.find(doc => normalizeSnowflakeId(doc._id) === contentId)
    if (!isContentAvail) {
      callback && callback({ success: false, message: 'Content within locals storage is no-longer available.' })
      return
    }

    const suspensionRef = chatRef?.meta?.member_statuses?.suspended?.find(sus => normalizeSnowflakeId(sus.uuid) === normalizeSnowflakeId(userRef?._id))
    const muteRef = chatRef?.meta?.member_statuses?.muted?.find(mute => normalizeSnowflakeId(mute.uuid) === normalizeSnowflakeId(userRef?._id))
    const isSuspended = suspensionRef?.expiration === -1 || suspensionRef?.expiration >= currentTime
    const isMuted = muteRef?.expiration === -1 || muteRef?.expiration >= currentTime
    if (isSuspended || isMuted) {
      callback && callback({ success: false, message: 'Your communication permissions have been restricted.' })
      return
    }

    const contentType = contentRef?.preferences?.at(-1)?.content?.type
    if (contentType === 'stream') {
      callback && callback({ success: false, message: 'Typing indicators are not available for stream chat.' })
      return
    }

    if (!socket.locals.meta) {
      socket.locals.meta = {}
    }
    const lastPulse = socket.locals.meta.lastChatTypingPulseEpoch || 0
    if (currentTime - lastPulse < 700) {
      callback && callback({ success: true, message: 'Typing pulse coalesced.' })
      return
    }
    socket.locals.meta.lastChatTypingPulseEpoch = currentTime

    const reduced = this.getReducedUserDoc(userRef)
    const posterUuid = normalizeSnowflakeId(userRef?._id)
    const username = reduced?.identifier?.username?.content || 'unknown'

    this.appConfig.drivers.socket.to(contentId).emit('pulse#chat-typing', {
      data: { posterUuid, username }
    })

    callback && callback({ success: true, message: 'Typing pulse broadcast.' })
  }

  /**
   * Ephemeral typing pulse for an open DM thread (delivered to counterparty user room).
   * Socket Event: `pulse#dm-typing`
   */
  handle_PulseDmTyping(socket, data, callback)
  {
    const selfId = this.getNormalizedSelfId(socket)
    if (!selfId) {
      callback && callback({ success: false, message: 'You must be authenticated to send typing signals.' })
      return
    }

    const targetUserId = normalizeSnowflakeId(data?.targetUserId)
    if (!targetUserId) {
      callback && callback({ success: false, message: 'A target user is required.' })
      return
    }
    if (targetUserId === selfId) {
      callback && callback({ success: false, message: 'Invalid typing target.' })
      return
    }

    const threadRef = this.getDmThreadByParticipants(selfId, targetUserId)
    if (!threadRef) {
      callback && callback({ success: false, message: 'No direct-message thread exists with this user yet.' })
      return
    }

    const psClock = new PubSubClock_t()
    const currentTime = psClock.getDateTimeAsEpoch()

    if (!socket.locals.meta) {
      socket.locals.meta = {}
    }
    const lastPulse = socket.locals.meta.lastDmTypingPulseEpoch || 0
    if (currentTime - lastPulse < 700) {
      callback && callback({ success: true, message: 'Typing pulse coalesced.' })
      return
    }
    socket.locals.meta.lastDmTypingPulseEpoch = currentTime

    const selfUserDoc = socket?.locals?.references?.db?.userDocRef || this.getUserDocById(selfId)
    const reduced = this.getReducedUserDoc(selfUserDoc)
    const username = reduced?.identifier?.username?.content || 'unknown'

    this.appConfig.drivers.socket.to(`user_id:${targetUserId}`).emit('pulse#dm-typing', {
      data: {
        threadId: threadRef._id,
        posterUuid: selfId,
        username
      }
    })

    callback && callback({ success: true, message: 'Typing pulse sent.' })
  }

  /**
   * Handles message deletion (redaction) for moderation purposes
   *
   * Validates moderator permissions, checks message ownership and permission levels,
   * removes message from chat, logs the action, and notifies all users in the room.
   *
   * Socket Event: `delete#message`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Message deletion data
   * @param {string} data.messageId - Message ID (muid) to delete
   * @param {string} [data.reason] - Optional reason for deletion
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Content, this.appConfig.storage.Chats, this.appConfig.storage.Users
   * - Writes to: chatRef.messages (removes message), chatRef.logs (adds moderation log)
   * - Emits socket events: 'delete#message-ack' to all users in the Content room
   *
   * @throws {callback} { success: false, message: string } - Validation failed or insufficient permissions
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Only usable by moderators (community masters, content owners, content moderators)
   * - Cannot delete messages from users with equal or higher permission levels
   * - Cannot delete messages from content owners (OPs)
   * - Logs deletion action with actor, target, reason, and timestamp
   * - Stores original message contents in log for audit purposes
   */
  async handle_RedactMessage(socket, data, callback)
  {
    // 0. Parse Request
    const {
      messageId,
      reason
    } = data

    // 1. Define useful variables
    const contentRef       = socket?.locals?.references?.db?.contentDocRef
    const chatRef       = socket?.locals?.references?.chat?.chatRef
    const contentId        = contentRef?._id
    const selfUserRef   = socket?.locals?.references?.db?.userDocRef
    const selfId        = selfUserRef._id
    const selfPermLevel = selfUserRef?.status?.permissions?.at(-1)?.level
    // Retrieve clock in prep of checking against time
    const psClock     = new PubSubClock_t(this.appConfig)
    const currentTime = psClock.getDateTimeAsEpoch()

    // INPUT VALIDATION START
    // Check Content (still) exists within Content storage
    //     Note: Assumed to be populated
    //     Note: If not present - Content was never available or has since been removed
    const isContentAvail = this.appConfig?.storage?.Content?.some(doc => doc?._id === contentId) // document found
    if (!isContentAvail)
    {
      callback && callback({ success: false, message: 'Content within locals storage is no-longer available.' })
      return
    }

    // Determine permission flags
    const isCommunityMaster = selfPermLevel > 0                                                                      // pubsub staff
    const isContentOwner       = normalizeSnowflakeId(selfId) === normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)     // id matches content poster id
    const modRef            = chatRef?.meta?.member_statuses?.moderator.find(mute => mute.uuid === selfUserRef?._id) // locate mod object
    const isContentModerator   = modRef?.expiration === -1 || modRef?.expiration >= currentTime                         // is valid content moderator

    // Perform valid request check
    const isNotValidPermissions = !(isCommunityMaster || isContentOwner || isContentModerator)
    if (isNotValidPermissions)
    {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }
    // INPUT VALIDATION END

    // Find the message
    const messageIndex = chatRef.messages.findIndex(msg => msg?._id === messageId)

    // Preventing bad message ref
    if (messageIndex === -1)
    {
      callback && callback({ success: false, message: 'Specified message could not be found.' })
      return
    }

    // Useful Variables
    const messagePosterUuid = chatRef.messages[messageIndex]?.meta?.poster?.uuid
    const foundUserDoc      = this.appConfig.storage.Users.find(doc => doc?._id === messagePosterUuid)

    // Poster is OP Check (1)
    const messagePosterIsOP = messagePosterUuid === normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)

    // Permissions Delta Check (2)
    const messageUserPermLevel            = foundUserDoc?.status?.permissions.at(-1).level
    const isUserPermEqualOrHigherThanSelf = messageUserPermLevel >= selfPermLevel

    // Perform Prevention
    if (isUserPermEqualOrHigherThanSelf || messagePosterIsOP)
    {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // Prepping log object
    const log = {
      action: 'DELETE MESSAGE',
      reason: reason || 'Reason not specified.', // (optional)
      target: {
        uuid: chatRef.messages[messageIndex]?.meta?.poster?.uuid, // user who posted the message
        muid: messageId                       // action applied against message
      },
      actor: {
        uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
        suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
      },
      dateEpoch: psClock.getDateTimeAsEpoch(),
      original_contents: chatRef?.messages[messageIndex]?.contents
    }
    // Push the log
    chatRef.logs.push(log)

    // Remove from chat object
    const removedMessage = chatRef.messages[messageIndex]
    chatRef.messages.splice(messageIndex, 1)

    const durableOk = await this.appendDurableMessageEvent(
      'chat.message.deleted',
      {
        contentId: normalizeSnowflakeId(contentId),
        messageId,
        log,
        deletedEpoch: log.dateEpoch
      },
      callback
    )
    if (!durableOk) {
      chatRef.messages.splice(messageIndex, 0, removedMessage)
      chatRef.logs.pop()
      return
    }

    // Emit to people of the update
    this?.io?.to(contentId)?.emit('delete#message-ack', { data: { messageId } })

    // Ack the moderation command
    callback && callback({ success: true, message: 'Message deletion acknoledged.' })
  }

  /**
   * Fetches a message by its ID and content ID
   *
   * Retrieves a specific message from a chat room by message ID and content ID.
   * Primarily used for moderation purposes to review message content.
   *
   * Socket Event: `fetch#message`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Message fetch data
   * @param {string} data.muid - Message ID to fetch
   * @param {string} data.cuid - Content ID (chat room) where message exists
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Chats
   *
   * @throws {callback} { success: false, message: string } - Validation failed or message not found
   * @throws {callback} { success: true, message: Object, contentId: string } - Success
   *
   * @note
   * - Requires both muid and cuid parameters
   * - Returns full message object including metadata and contents
   */
  handle_FetchMessage(socket, data, callback)
  {
    // 0. Parse Request
    const { muid, cuid } = data
    const selfUserRef = socket?.locals?.references?.db?.userDocRef
    const selfId = normalizeSnowflakeId(selfUserRef?._id)
    const selfPermLevel = selfUserRef?.status?.permissions?.at(-1)?.level || 0

    // 1. Validate input
    if (!muid) {
      callback && callback({ success: false, message: 'Message ID (muid) is required.' })
      return
    }
    if (!cuid) {
      callback && callback({ success: false, message: 'Content ID (cuid) is required.' })
      return
    }
    if (!selfId) {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // 2. Find the specific chat by content ID
    const chat = this.appConfig.storage.Chats?.find(chat => chat.meta?.contentRef === cuid)
    if (!chat) {
      callback && callback({ success: false, message: 'Chat not found for the specified content.' })
      return
    }

    const contentRef = this.appConfig.storage.Content?.find(content => normalizeSnowflakeId(content?._id) === normalizeSnowflakeId(cuid))
    const psClock = new PubSubClock_t(this.appConfig)
    const currentTime = psClock.getDateTimeAsEpoch()

    const isConnectedToRequestedChat = socket?.rooms?.has(cuid)
      || normalizeSnowflakeId(socket?.locals?.references?.db?.contentDocRef?._id) === normalizeSnowflakeId(cuid)
    const isCommunityMaster = selfPermLevel > 0
    const isContentOwner = normalizeSnowflakeId(contentRef?.meta?.poster?.uuid) === selfId
    const modRef = chat?.meta?.member_statuses?.moderator?.find(mod => normalizeSnowflakeId(mod?.uuid) === selfId)
    const isContentModerator = modRef?.expiration === -1 || modRef?.expiration >= currentTime

    if (!(isConnectedToRequestedChat || isCommunityMaster || isContentOwner || isContentModerator)) {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // 3. Find the message within this chat
    const foundMessage = chat.messages?.find(msg => normalizeSnowflakeId(msg._id) === normalizeSnowflakeId(muid))
    if (!foundMessage) {
      callback && callback({ success: false, message: 'Message not found in the specified chat.' })
      return
    }

    // 4. Return the message data
    callback && callback({
      success: true,
      message: foundMessage,
      contentId: cuid
    })
  }

  /**
   * Handles user moderation actions within a chat room
   *
   * Applies moderation actions (mute, suspend, mod) to users in a chat room.
   * Supports adding/removing users from mute, suspend, and moderator lists with
   * expiration timestamps. Logs all actions for audit purposes.
   *
   * Socket Event: `moderate#user`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Moderation action data
   * @param {string} data.targetUUID - UUID of user to apply action to
   * @param {string} data.action - Action type: 'MUTE', 'UNMUTE', 'SUSPEND', 'UNSUSPEND', 'MOD', 'UNMOD'
   * @param {number} data.expiration - Expiration timestamp (-1 for infinite, n>0 for future time)
   * @param {string} [data.reason] - Optional reason for the action
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Content, this.appConfig.storage.Chats, this.appConfig.storage.Users
   * - Writes to: chatRef.meta.member_statuses (muted, suspended, moderator arrays), chatRef.logs
   * - Emits socket events: 'moderate#user-ack' to all users in the Content room
   * - Disconnects sockets: Removes suspended users from room (for SUSPEND action)
   *
   * @throws {callback} { success: false, message: string } - Validation failed or insufficient permissions
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Only usable by moderators (community masters, content owners, content moderators)
   * - Cannot moderate content owners (OPs)
   * - Actions: MUTE (cannot send messages), SUSPEND (auto-kick, cannot rejoin), MOD (can moderate others)
   * - Expiration: -1 for infinite, n>0 for future timestamp
   * - SUSPEND action automatically disconnects user from room
   * - Logs all actions with actor, target, action, expiration, and reason
   */
  handle_UpdateUser(socket, data, callback)
  {
    // 0. Parse Request
    const {
      // Specifies the user to apply action to
      targetUUID=undefined,

      // 0 | add/rem user to mute list  (cannot send messages anymore)      (nerf)
      // 1 | add/rem user to ban  list  (auto kick - cannot join back)      (nerf)
      // 2 | add/rem user to mod  list  (can perform moderation on others)  (buff)
      action=undefined,

      // -1 (infinite), n>0, some time in the future
      expiration=-1,

      // (optional) Description for the action being taken
      reason=undefined
    } = data

    // 1. Define useful variables
    const contentRef  = socket?.locals?.references?.db?.contentDocRef
    const opUUID      = normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)
    const chatRef     = socket?.locals?.references?.chat?.chatRef
    const contentId   = normalizeSnowflakeId(contentRef?._id)
    const selfUserRef = socket?.locals?.references?.db?.userDocRef
    const selfId      = normalizeSnowflakeId(selfUserRef?._id)
    // Retrieve clock in prep of checking against time
    const psClock = new PubSubClock_t(this?.appConfig)
    const currentTime = psClock?.getDateTimeAsEpoch()

    const isValidRequest = () => {
      const validActions = ['MOD', 'UNMOD', 'SUSPEND', 'UNSUSPEND', 'MUTE', 'UNMUTE']

      // is valid target
      if (targetUUID === undefined) return false
      if (targetUUID === opUUID) return false

      // is valid action
      if (!validActions.includes(action)) return false

      // valid expiration range
      if (!(expiration === -1 || expiration > 0)) return false
      return true
    }

    if (!isValidRequest())
    {
      callback && callback({ success: false, message: 'Malformed request. Rejecting.' })
      return
    }

    // 2.) Check Content (still) exists within Content storage
    //     Note: Assumed to be populated
    //     Note: If not present - Content was never available or has since been removed
    const isContentAvail = this.appConfig?.storage?.Content?.some(doc => normalizeSnowflakeId(doc?._id) === contentId) // document found
    if (!isContentAvail)
    {
      callback && callback({ success: false, message: 'Content within locals storage is no-longer available.' })
      return
    }

    // 3.) Check specified user exists within the app
    const targetUserRef = this.appConfig.storage['Users'].find(user => normalizeSnowflakeId(user._id) === normalizeSnowflakeId(targetUUID))
    if (!targetUserRef)
    {
      callback && callback({ success: false, message: 'Specified User does not exist. Cannot ban.' })
      return
    }

    // 4.) Determine permission flags for user submitting the request
    const isCommunityMaster  = selfUserRef?.status?.permissions?.at(-1)?.level > 0                                    // pubsub staff
    const isContentOwner     = normalizeSnowflakeId(selfId) === normalizeSnowflakeId(contentRef?.meta?.poster?.uuid)     // id matches content poster id
    const modRef             = chatRef?.meta?.member_statuses?.moderator?.find(mod => mod?.uuid === selfUserRef?._id) // locate mod object
    const isContentModerator = modRef?.expiration === -1 || modRef?.expiration >= currentTime
    const isNotValidPerms    = !(isCommunityMaster || isContentOwner || isContentModerator)
    if (isNotValidPerms)
    {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // 5.) Locate references
    const tgtMuteRef       = chatRef?.meta?.member_statuses?.muted    .find(mute => normalizeSnowflakeId(mute?.uuid) === normalizeSnowflakeId(targetUserRef?._id))
    const tgtSuspensionRef = chatRef?.meta?.member_statuses?.suspended.find(sus  => normalizeSnowflakeId(sus?.uuid)  === normalizeSnowflakeId(targetUserRef?._id))
    const tgtModeratorRef  = chatRef?.meta?.member_statuses?.moderator.find(mod  => normalizeSnowflakeId(mod?.uuid)  === normalizeSnowflakeId(targetUserRef?._id))

    // 6.) Prep logging
    const form =  {
      targetUUID,
      action,
      expiration,
      reason: reason || 'Not specified.'
    }
    const log = {
      form,
      actor: {
        uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
        suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
      },
      dateEpoch: currentTime
    }

    // 7.) Apply moderation actions
    switch (action) {
    case 'MUTE':
    case 'MOD':
    case 'SUSPEND':
    {
      // Fetching key details
      const determinedRef        = (action === 'MUTE' && tgtMuteRef) || (action === 'MOD' && tgtModeratorRef) || (action === 'SUSPEND' && tgtSuspensionRef)
      const determinedMemStatKey = (action === 'MUTE' && 'muted')    || (action === 'MOD' && 'moderator')     || (action === 'SUSPEND' && 'suspended')

      // Push to state arrays
      if (determinedRef) {
        determinedRef.expiration = expiration
      } else {
        // Push
        chatRef?.meta?.member_statuses?.[determinedMemStatKey]?.push({
          uuid: targetUUID,
          expiration
        })
      }

      // EMIT UPDATE TO ROOM
      this?.appConfig?.drivers?.socket?.to(contentId).emit('moderate#user-ack', { data: { form } })

      // If suspension - disconnect found socket
      if (action === 'SUSPEND') {
        // Locate the suspended users socket
        const users = getSocketObjectsInRoom(contentId)
        const userSocketToDisconnect = users?.find(socket => normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id) === targetUUID)
        // Remove target UUID from the room
        userSocketToDisconnect?.leave(contentId)
      }

      break
    }
    case 'UNMUTE':
    case 'UNMOD':
    case 'UNSUSPEND':
    {
      // Fetching key details
      const determinedRef        = (action === 'UNMUTE' && tgtMuteRef) || (action === 'UNMOD' && tgtModeratorRef) || (action === 'UNSUSPEND' && tgtSuspensionRef)
      const determinedAntonym    = (action === 'UNMUTE' && 'muted')    || (action === 'UNMOD' && 'modded')        || (action === 'UNSUSPEND' && 'suspended')
      const determinedMemStatKey = (action === 'UNMUTE' && 'muted')    || (action === 'UNMOD' && 'moderator')     || (action === 'UNSUSPEND' && 'suspended')

      // How can you un<action> someone who is not <action>ed???
      if (!determinedRef) { return callback && callback({ success: false, message: `Specified user is not ${determinedAntonym}.` }) }

      // Remove the mute from the array
      const actionIndex = chatRef?.meta?.member_statuses?.[determinedMemStatKey]?.findIndex(mod => mod?.uuid === targetUserRef?._id)
      chatRef?.meta?.member_statuses?.[determinedMemStatKey].splice(actionIndex, 1)

      // EMIT UPDATE TO ROOM
      this?.appConfig?.drivers?.socket?.to(contentId).emit('moderate#user-ack', { data: { form } })

      break
    }
    }

    // Push the crafted log
    chatRef?.logs?.push(log)

    // 7.) Respond with ack
    callback && callback({ success: true, message: 'User update has been applied!' })
  }
}
