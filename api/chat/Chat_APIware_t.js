// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t from './ps_modules/APIware_t.js'
import axios from 'axios'
import { LogInfo, LogWarn } from './ps_modules/LogMessage_t.js'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Chat_APIware_t.js'

/**
 * Chat APIware - HTTP endpoint handler for Chat node
 *
 * This class extends APIware_t to provide HTTP endpoint registration for the Chat microservice.
 * Currently, this is a minimal implementation that inherits all functionality from the base
 * APIware_t class. Future implementations may override register_Endpoints() to add Chat-specific
 * HTTP endpoints.
 *
 * @class Chat_APIware_t
 * @extends {APIware_t}
 *
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Content, Chats, Users, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData, etc.)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.registrations - Event and endpoint registrations
 *
 * @example
 * const chatAPIware = new Chat_APIware_t({
 *   meta: { name: 'Chat', ip: '127.0.0.1', port: 3003, rootDir: '/path/to/chat' },
 *   storage: { Content: [], Chats: [], Users: [] },
 *   cache: {},
 *   drivers: { socket: io, http: http },
 *   registrations: { events: [], endpoints: [], periodics: [] }
 * })
 */
export default
class Chat_APIware_t extends APIware_t {
  /**
   * Creates an instance of Chat_APIware_t
   *
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig)
  {
    super(appConfig)
    this.messageHydrationPromise = undefined
    this.pendingChatEventsByContentId = new Map()
    this.appConfig.flags.messageHydration = {
      status: 'PENDING',
      startedEpoch: Date.now(),
      completedEpoch: undefined,
      error: undefined,
      attempt: 0,
      maxRetries: Number(process.env.MESSAGE_HYDRATION_MAX_RETRIES || 600),
      retryDelayMs: Number(process.env.MESSAGE_HYDRATION_RETRY_MS || 3000),
      isHydrating: false,
      nextRetryEpoch: undefined,
      counts: undefined
    }
  }

  ensureChatRef(contentId)
  {
    const normalizedContentId = normalizeSnowflakeId(contentId)
    return this.appConfig.storage.Chats.find(chat => normalizeSnowflakeId(chat?.meta?.contentRef?._id) === normalizedContentId)
  }

  queueChatEvent(eventRef)
  {
    const contentId = normalizeSnowflakeId(eventRef?.contentId)
    if (!contentId) return

    const pendingEvents = this.pendingChatEventsByContentId.get(contentId) || []
    pendingEvents.push(eventRef)
    this.pendingChatEventsByContentId.set(contentId, pendingEvents)
  }

  applyChatEvent(chatRef, eventRef)
  {
    const messageId = String(eventRef?.messageId || eventRef?.message?._id || '')
    if (!messageId) return

    const existingIndex = chatRef.messages.findIndex(messageRef => String(messageRef?._id) === messageId)
    if (eventRef?.eventType === 'deleted') {
      if (existingIndex !== -1) chatRef.messages.splice(existingIndex, 1)
      if (eventRef?.log) chatRef.logs.push(eventRef.log)
      return
    }

    if (eventRef?.message && existingIndex === -1) chatRef.messages.push(eventRef.message)
  }

  sortChatMessages(chatRef)
  {
    chatRef?.messages?.sort((left, right) => Number(left?.meta?.postedEpoch || 0) - Number(right?.meta?.postedEpoch || 0))
  }

  flushPendingChatEvents(contentId)
  {
    const normalizedContentId = normalizeSnowflakeId(contentId)
    const pendingEvents = this.pendingChatEventsByContentId.get(normalizedContentId)
    if (!pendingEvents?.length) return

    const chatRef = this.ensureChatRef(normalizedContentId)
    if (!chatRef) return

    pendingEvents.forEach(eventRef => this.applyChatEvent(chatRef, eventRef))
    this.sortChatMessages(chatRef)
    this.pendingChatEventsByContentId.delete(normalizedContentId)
  }

  ensureDmThread(threadId, participantIds = [], createdEpoch = Date.now())
  {
    const normalizedParticipantIds = (participantIds.length ? participantIds : String(threadId).split(':'))
      .map(participantId => normalizeSnowflakeId(participantId))
      .filter(Boolean)
      .sort()
    let threadRef = this.appConfig.storage.DmThreads.find(thread => thread?._id === threadId)
    if (threadRef) {
      const existingParticipantIds = new Set((threadRef.participants || []).map(participantId => normalizeSnowflakeId(participantId)).filter(Boolean))
      for (const participantId of normalizedParticipantIds) existingParticipantIds.add(participantId)
      threadRef.participants = [...existingParticipantIds].sort()
      return threadRef
    }

    threadRef = {
      _id: threadId,
      participants: normalizedParticipantIds,
      meta: {
        createdEpoch,
        updatedEpoch: createdEpoch
      },
      messages: []
    }
    this.appConfig.storage.DmThreads.push(threadRef)
    return threadRef
  }

  applyChatEvents(chatEvents = [])
  {
    for (const eventRef of chatEvents) {
      const chatRef = this.ensureChatRef(eventRef?.contentId)
      if (!chatRef) {
        this.queueChatEvent(eventRef)
        continue
      }

      this.applyChatEvent(chatRef, eventRef)
    }

    this.appConfig.storage.Chats.forEach(chatRef => this.sortChatMessages(chatRef))
  }

  applyDmEvents(dmEvents = [])
  {
    for (const eventRef of dmEvents) {
      const threadId = String(eventRef?.threadId || '')
      const messageId = String(eventRef?.messageId || eventRef?.message?._id || '')
      if (!threadId || !messageId) continue

      const threadRef = this.ensureDmThread(threadId, eventRef?.participantIds || [], eventRef?.createdEpoch)
      const existingIndex = threadRef.messages.findIndex(messageRef => String(messageRef?._id) === messageId)
      if (eventRef?.eventType === 'deleted') {
        if (existingIndex !== -1) threadRef.messages.splice(existingIndex, 1)
        continue
      }

      if (eventRef?.message && existingIndex === -1) threadRef.messages.push(eventRef.message)
      threadRef.meta.updatedEpoch = Math.max(Number(threadRef.meta.updatedEpoch || 0), Number(eventRef?.createdEpoch || 0))
    }

    for (const threadRef of this.appConfig.storage.DmThreads) {
      threadRef.messages.sort((left, right) => Number(left?.meta?.postedEpoch || 0) - Number(right?.meta?.postedEpoch || 0))
      threadRef.meta.updatedEpoch = threadRef.messages.at(-1)?.meta?.postedEpoch || threadRef.meta.updatedEpoch
    }
  }

  applyDmRequests(dmRequests = [])
  {
    for (const requestDoc of dmRequests) {
      const requestRef = requestDoc?.request
      if (!requestRef?._id) continue
      const existingIndex = this.appConfig.storage.DmRequests.findIndex(existing => existing?._id === requestRef._id)
      if (existingIndex === -1) this.appConfig.storage.DmRequests.push(requestRef)
      else this.appConfig.storage.DmRequests[existingIndex] = requestRef
    }
  }

  applySignalBundles(signalBundles = [])
  {
    for (const bundleDoc of signalBundles) {
      const bundle = bundleDoc?.bundle
      if (!bundle?.userId) continue

      const existingIndex = this.appConfig.storage.SignalBundles.findIndex(existing =>
        normalizeSnowflakeId(existing?.userId) === normalizeSnowflakeId(bundle?.userId) &&
        Number(existing?.deviceId || 1) === Number(bundle?.deviceId || 1)
      )
      if (existingIndex === -1) this.appConfig.storage.SignalBundles.push(bundle)
      else this.appConfig.storage.SignalBundles[existingIndex] = bundle
    }
  }

  async hydrateFromMDBIN()
  {
    if (this.appConfig.flags.messageHydration?.status === 'READY') return
    if (this.messageHydrationPromise) return this.messageHydrationPromise

    this.messageHydrationPromise = this.performHydrateFromMDBIN()
      .finally(() => { this.messageHydrationPromise = undefined })

    return this.messageHydrationPromise
  }

  async performHydrateFromMDBIN()
  {
    const hydration = this.appConfig.flags.messageHydration
    hydration.status = 'HYDRATING'
    hydration.startedEpoch = Date.now()
    hydration.completedEpoch = undefined
    hydration.error = undefined
    hydration.isHydrating = true

    const maxRetries = hydration.maxRetries
    const retryDelayMs = hydration.retryDelayMs
    const requestTimeoutMs = 15000
    const mdbinUri = `http://${process.env.API_MDBIN_ADDR}:${process.env.API_MDBIN_PORT}`

    hydration.maxRetries = maxRetries
    hydration.retryDelayMs = retryDelayMs

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      hydration.attempt = attempt
      hydration.lastAttemptEpoch = Date.now()
      hydration.nextRetryEpoch = undefined

      try {
        const response = await axios.post(`${mdbinUri}/api/v1/mdbin/messages/recover`, {
          limit: Number(process.env.MESSAGE_HYDRATION_LIMIT || 250)
        }, {
          headers: {
            'ms-secure-key': process.env.API_MS_SECURE_KEY
          },
          timeout: requestTimeoutMs
        })

        const data = response?.data?.['PubSub Response']?.data || {}
        this.applyChatEvents(data.chatEvents || [])
        this.applyDmEvents(data.dmEvents || [])
        this.applyDmRequests(data.dmRequests || [])
        this.applySignalBundles(data.signalBundles || [])

        hydration.status = 'READY'
        hydration.completedEpoch = Date.now()
        hydration.error = undefined
        hydration.isHydrating = false
        hydration.nextRetryEpoch = undefined
        hydration.counts = {
          chatEvents: data.chatEvents?.length || 0,
          dmEvents: data.dmEvents?.length || 0,
          dmRequests: data.dmRequests?.length || 0,
          signalBundles: data.signalBundles?.length || 0
        }
        LogInfo('Chat', __filename, 'Hydrated durable message state from MDBIN.', hydration.counts)
        return
      } catch (err) {
        const errMsg = err?.response?.data?.['PubSub Response']?.header?.message || err?.message || String(err)
        hydration.status = 'RETRYING'
        hydration.error = errMsg

        if (attempt < maxRetries) {
          hydration.nextRetryEpoch = Date.now() + retryDelayMs
          LogWarn('Chat', __filename, `Failed to hydrate durable message state from MDBIN (attempt ${attempt}/${maxRetries}). Reason: ${errMsg}. Retrying in ${retryDelayMs/1000}s...`)
          await new Promise(resolve => setTimeout(resolve, retryDelayMs))
        } else {
          hydration.isHydrating = false
          hydration.status = 'UNAVAILABLE'
          LogWarn('Chat', __filename, `Failed to hydrate durable message state from MDBIN after ${maxRetries} attempts. Reason: ${errMsg}. Chat will continue without initial durable message state.`)
        }
      }
    }
  }
}
