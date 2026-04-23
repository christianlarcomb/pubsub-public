// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import mongoose from 'mongoose'

const ChargebackQueueSchema = new mongoose.Schema({
  buyer_uuid: { type: String, required: true, index: true },
  ouid:       { type: String, required: true, index: true },

  mode:         { type: String, enum: ['payment','subscription'], required: false },
  amount_cents: { type: Number, required: false },
  currency:     { type: String, default: 'usd' },
  stripe_ids: {
    session:        { type: String },
    payment_intent: { type: String },
    subscription:   { type: String }
  },
  reason:     { type: String, default: 'chargeback' },

  status:     { type: String, enum: ['queued','processing','done','error'], default: 'queued' },
  attempts:   { type: Number, default: 0 },
  last_error: { type: String, default: null },

  created_at: { type: Number, required: true },
  updated_at: { type: Number, default: () => Math.floor(Date.now()/1000) }
}, { collection: 'chargebacks_queue' })

ChargebackQueueSchema.index({ buyer_uuid: 1, ouid: 1 }, { unique: true })

export default mongoose.model('ChargebackQueue', ChargebackQueueSchema, 'ChargebackQueues')



