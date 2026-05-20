// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import mongoose from 'mongoose'

const chatMessageEventSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    eventType: { type: String, enum: ['created','deleted'], required: true },
    contentId: { type: String, required: true },
    messageId: { type: String, required: true },
    message: { type: mongoose.Schema.Types.Mixed },
    log: { type: mongoose.Schema.Types.Mixed },
    deletedEpoch: { type: Number },
    streamId: { type: String },
    sourceNode: { type: String, default: 'chat' },
    createdEpoch: { type: Number, required: true },
    updatedEpoch: { type: Number, default: () => Date.now() }
  },
  { minimize: false }
)

chatMessageEventSchema.index({ contentId: 1, createdEpoch: -1 })
chatMessageEventSchema.index({ contentId: 1, messageId: 1 }, { unique: true })
chatMessageEventSchema.index({ eventType: 1, updatedEpoch: -1 })

chatMessageEventSchema.query.unsecuredSelection = function () {
  return this.select('')
}

chatMessageEventSchema.query.securedSelection = function () {
  return this.select('')
}

export default mongoose.model('ChatMessageEvent', chatMessageEventSchema, 'ChatMessageEvents')
