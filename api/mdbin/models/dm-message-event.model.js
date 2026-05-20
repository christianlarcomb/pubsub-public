// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import mongoose from 'mongoose'

const dmMessageEventSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    eventType: { type: String, enum: ['created','deleted'], required: true },
    threadId: { type: String, required: true },
    participantIds: [{ type: String }],
    messageId: { type: String, required: true },
    message: { type: mongoose.Schema.Types.Mixed },
    deletedEpoch: { type: Number },
    createdEpoch: { type: Number, required: true },
    updatedEpoch: { type: Number, default: () => Date.now() }
  },
  { minimize: false }
)

dmMessageEventSchema.index({ threadId: 1, createdEpoch: -1 })
dmMessageEventSchema.index({ threadId: 1, messageId: 1 }, { unique: true })
dmMessageEventSchema.index({ participantIds: 1, updatedEpoch: -1 })

dmMessageEventSchema.query.unsecuredSelection = function () {
  return this.select('')
}

dmMessageEventSchema.query.securedSelection = function () {
  return this.select('')
}

export default mongoose.model('DmMessageEvent', dmMessageEventSchema, 'DmMessageEvents')
