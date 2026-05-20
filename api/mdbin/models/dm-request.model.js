// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import mongoose from 'mongoose'

const dmRequestSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    requestId: { type: String, required: true },
    threadId: { type: String, required: true },
    senderId: { type: String, required: true },
    recipientId: { type: String, required: true },
    status: { type: String, enum: ['pending','accepted','dismissed','deleted'], default: 'pending' },
    request: { type: mongoose.Schema.Types.Mixed, required: true },
    createdEpoch: { type: Number, required: true },
    updatedEpoch: { type: Number, default: () => Date.now() }
  },
  { minimize: false }
)

dmRequestSchema.index({ requestId: 1 }, { unique: true })
dmRequestSchema.index({ recipientId: 1, status: 1, updatedEpoch: -1 })
dmRequestSchema.index({ threadId: 1 })

dmRequestSchema.query.unsecuredSelection = function () {
  return this.select('')
}

dmRequestSchema.query.securedSelection = function () {
  return this.select('')
}

export default mongoose.model('DmRequest', dmRequestSchema, 'DmRequests')
