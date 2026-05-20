// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { createClient } from 'redis'
import { LogErr, LogInfo } from './ps_modules/LogMessage_t.js'

const __filename = 'MessageIngressStream_t.js'

export const MESSAGE_STREAMS = {
  CHAT: 'pubsub:chat:events',
  DM: 'pubsub:dm:events',
  SIGNAL: 'pubsub:signal:events'
}

export const resolveMessageStream = eventName => {
  if (eventName === 'chat.message.created' || eventName === 'chat.message.deleted') return MESSAGE_STREAMS.CHAT
  if (eventName?.startsWith('dm.message.') || eventName?.startsWith('dm.request.')) return MESSAGE_STREAMS.DM
  if (eventName === 'signal.bundle.published') return MESSAGE_STREAMS.SIGNAL
  return undefined
}

export default class MessageIngressStream_t {
  constructor() {
    this.client = undefined
    this.maxLen = '500000'
    this.redisUrl = `redis://${process.env.API_REDIS_ADDR}:${process.env.API_REDIS_PORT}`
  }

  async getClient() {
    if (this.client?.isOpen) return this.client

    this.client = createClient({ url: this.redisUrl })
    this.client.on('error', err => {
      LogErr('MdbIn', __filename, 'Redis message ingress client error.', { error: err?.message || String(err) })
    })

    await this.client.connect()
    LogInfo('MdbIn', __filename, 'Connected Redis message ingress producer.', { redisUrl: this.redisUrl })
    return this.client
  }

  async append(eventName, payload = {}) {
    const stream = resolveMessageStream(eventName)
    if (!stream) throw new Error('Unsupported durable message event.')

    const client = await this.getClient()
    const event = {
      eventName,
      eventVersion: '1',
      sourceNode: 'mdbin',
      createdEpoch: String(Date.now()),
      payload: JSON.stringify(payload)
    }

    return client.sendCommand([
      'XADD',
      stream,
      'MAXLEN',
      '~',
      this.maxLen,
      '*',
      ...Object.entries(event).flatMap(([key, value]) => [key, String(value)])
    ])
  }
}
