// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { createClient } from 'redis'
import { LogErr, LogInfo } from './ps_modules/LogMessage_t.js'
import ChatMessageEvent from './models/chat-message-event.model.js'
import DmMessageEvent from './models/dm-message-event.model.js'
import DmRequest from './models/dm-request.model.js'
import SignalBundle from './models/signal-bundle.model.js'
import { MESSAGE_STREAMS } from './MessageIngressStream_t.js'

const __filename = 'MessagePersistenceWorker_t.js'

const STREAMS = [
  MESSAGE_STREAMS.CHAT,
  MESSAGE_STREAMS.DM,
  MESSAGE_STREAMS.SIGNAL
]

const GROUP = process.env.REDIS_MESSAGE_CONSUMER_GROUP || 'mdbin-message-persistence'
const DEAD_LETTER_STREAM = process.env.REDIS_STREAM_MESSAGE_DEAD_LETTER || 'pubsub:message:dead-letter'

const parseFields = fields => {
  const object = {}
  for (let i = 0; i < fields.length; i += 2) object[fields[i]] = fields[i + 1]
  object.payload = object.payload ? JSON.parse(object.payload) : {}
  return object
}

const getDmThreadId = (left, right) => [left, right].filter(Boolean).map(String).sort().join(':')

const nowEpoch = () => Date.now()

export default class MessagePersistenceWorker_t {
  constructor() {
    this.redisUrl = `redis://${process.env.API_REDIS_ADDR}:${process.env.API_REDIS_PORT}`
    this.batchSize = String(process.env.REDIS_MESSAGE_BATCH_SIZE || 250)
    this.blockMs = String(process.env.REDIS_MESSAGE_BLOCK_MS || 2000)
    this.consumerName = `${process.env.API_META_NAME || 'mdbin'}-${process.pid}`
    this.running = false
    this.client = undefined
  }

  async connect() {
    if (this.client?.isOpen) return this.client

    this.client = createClient({ url: this.redisUrl })
    this.client.on('error', err => {
      LogErr('MdbIn', __filename, 'Redis persistence worker client error.', { error: err?.message || String(err) })
    })
    await this.client.connect()

    for (const stream of STREAMS) {
      try {
        await this.client.sendCommand(['XGROUP','CREATE',stream,GROUP,'0','MKSTREAM'])
      } catch (err) {
        if (!String(err?.message || err).includes('BUSYGROUP')) throw err
      }
    }

    LogInfo('MdbIn', __filename, 'Connected Redis message persistence worker.', { redisUrl: this.redisUrl, group: GROUP })
    return this.client
  }

  start() {
    if (process.env.REDIS_MESSAGE_WORKER_ENABLED === 'false') return
    if (this.running) return
    this.running = true
    this.loop()
  }

  async loop() {
    while (this.running) {
      try {
        await this.connect()
        const response = await this.client.sendCommand([
          'XREADGROUP',
          'GROUP',
          GROUP,
          this.consumerName,
          'COUNT',
          this.batchSize,
          'BLOCK',
          this.blockMs,
          'STREAMS',
          ...STREAMS,
          ...STREAMS.map(() => '>')
        ])

        const entries = this.flattenReadResponse(response)
        if (entries.length) await this.persistEntries(entries)
      } catch (err) {
        LogErr('MdbIn', __filename, 'Message persistence worker loop failed.', { error: err?.message || String(err) })
        await new Promise(resolve => setTimeout(resolve, 2000))
      }
    }
  }

  flattenReadResponse(response) {
    if (!Array.isArray(response)) return []
    return response.flatMap(streamResponse => {
      const [stream, records = []] = streamResponse || []
      return records.map(([id, fields]) => ({ stream, id, fields: parseFields(fields || []) }))
    })
  }

  toBulkOp(entry) {
    const { eventName, payload } = entry.fields
    const updatedEpoch = nowEpoch()

    if (eventName === 'chat.message.created') {
      const message = payload?.message
      const contentId = String(payload?.contentId || '')
      const messageId = String(message?._id || '')
      if (!contentId || !messageId) return undefined

      return {
        model: ChatMessageEvent,
        op: {
          updateOne: {
            filter: { contentId, messageId },
            update: {
              $setOnInsert: {
                _id: `${contentId}:${messageId}`,
                contentId,
                messageId,
                createdEpoch: Number(message?.meta?.postedEpoch || updatedEpoch)
              },
              $set: { eventType: 'created', message, updatedEpoch }
            },
            upsert: true
          }
        }
      }
    }

    if (eventName === 'chat.message.deleted') {
      const contentId = String(payload?.contentId || '')
      const messageId = String(payload?.messageId || '')
      if (!contentId || !messageId) return undefined

      return {
        model: ChatMessageEvent,
        op: {
          updateOne: {
            filter: { contentId, messageId },
            update: {
              $setOnInsert: {
                _id: `${contentId}:${messageId}`,
                contentId,
                messageId,
                createdEpoch: Number(payload?.deletedEpoch || updatedEpoch)
              },
              $set: { eventType: 'deleted', log: payload?.log, deletedEpoch: Number(payload?.deletedEpoch || updatedEpoch), updatedEpoch }
            },
            upsert: true
          }
        }
      }
    }

    if (eventName === 'dm.message.created') {
      const message = payload?.message
      const threadId = String(payload?.threadId || '')
      const messageId = String(message?._id || '')
      if (!threadId || !messageId) return undefined
      const participantIds = Array.isArray(payload?.participantIds) && payload.participantIds.length
        ? payload.participantIds
        : threadId.split(':').filter(Boolean)

      return {
        model: DmMessageEvent,
        op: {
          updateOne: {
            filter: { threadId, messageId },
            update: {
              $setOnInsert: {
                _id: `${threadId}:${messageId}`,
                threadId,
                messageId,
                createdEpoch: Number(message?.meta?.postedEpoch || updatedEpoch)
              },
              $set: { eventType: 'created', participantIds, message, updatedEpoch }
            },
            upsert: true
          }
        }
      }
    }

    if (eventName === 'dm.message.deleted') {
      const threadId = String(payload?.threadId || '')
      const messageId = String(payload?.messageId || '')
      if (!threadId || !messageId) return undefined
      const participantIds = Array.isArray(payload?.participantIds) && payload.participantIds.length
        ? payload.participantIds
        : threadId.split(':').filter(Boolean)

      return {
        model: DmMessageEvent,
        op: {
          updateOne: {
            filter: { threadId, messageId },
            update: {
              $setOnInsert: {
                _id: `${threadId}:${messageId}`,
                threadId,
                messageId,
                createdEpoch: Number(payload?.deletedEpoch || updatedEpoch)
              },
              $set: { eventType: 'deleted', participantIds, deletedEpoch: Number(payload?.deletedEpoch || updatedEpoch), updatedEpoch }
            },
            upsert: true
          }
        }
      }
    }

    if (eventName?.startsWith('dm.request.')) {
      const request = payload?.request
      const requestId = String(request?._id || '')
      if (!requestId) return undefined

      return {
        model: DmRequest,
        op: {
          updateOne: {
            filter: { requestId },
            update: {
              $setOnInsert: {
                _id: requestId,
                requestId,
                createdEpoch: Number(request?.createdEpoch || updatedEpoch)
              },
              $set: {
                threadId: request?.threadId || getDmThreadId(request?.senderId, request?.recipientId),
                senderId: String(request?.senderId || ''),
                recipientId: String(request?.recipientId || ''),
                status: payload?.status || 'pending',
                request,
                updatedEpoch
              }
            },
            upsert: true
          }
        }
      }
    }

    if (eventName === 'signal.bundle.published') {
      const bundle = payload?.bundle
      const userId = String(payload?.userId || bundle?.userId || '')
      const deviceId = String(payload?.deviceId || bundle?.deviceId || 1)
      if (!userId || !bundle) return undefined

      return {
        model: SignalBundle,
        op: {
          updateOne: {
            filter: { userId, deviceId },
            update: {
              $setOnInsert: {
                _id: `${userId}:${deviceId}`,
                userId,
                deviceId,
                createdEpoch: Number(bundle?.updatedEpoch || updatedEpoch)
              },
              $set: { bundle, updatedEpoch }
            },
            upsert: true
          }
        }
      }
    }

    return undefined
  }

  async persistEntries(entries) {
    const converted = entries.map(entry => ({ entry, bulkOp: this.toBulkOp(entry) }))
    const invalid = converted.filter(item => !item.bulkOp)
    const valid = converted.filter(item => item.bulkOp)

    for (const item of invalid) {
      await this.deadLetter(item.entry, 'Unsupported or malformed message event.')
      await this.client.sendCommand(['XACK', item.entry.stream, GROUP, item.entry.id])
    }

    if (!valid.length) return

    const buckets = new Map()
    for (const { bulkOp } of valid) {
      if (!buckets.has(bulkOp.model)) buckets.set(bulkOp.model, [])
      buckets.get(bulkOp.model).push(bulkOp.op)
    }

    for (const [Model, ops] of buckets) {
      await Model.bulkWrite(ops, { ordered: true })
    }

    for (const { entry } of valid) {
      await this.client.sendCommand(['XACK', entry.stream, GROUP, entry.id])
    }
  }

  async deadLetter(entry, reason) {
    await this.client.sendCommand([
      'XADD',
      DEAD_LETTER_STREAM,
      '*',
      'sourceStream',
      String(entry.stream),
      'sourceId',
      String(entry.id),
      'reason',
      reason,
      'event',
      JSON.stringify(entry.fields)
    ])
  }
}
