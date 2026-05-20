// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import mongoose from 'mongoose'

const PendingTransactionSchema = new mongoose.Schema({
  buyer_uuid: { type: String, required: true, index: true },
  orderId:    { type: String, required: true, index: true },

  action:     { type: String },
  mode:       { type: String },
  state:      { type: String, default: null },

  ids: {
    uuid: { type: String },
    suid: { type: String }
  },

  times: {
    created_at:          { type: Number },
    payment_completed_on:{ type: Number, default: null }
  },

  ttl: { type: Number, default: null },
  last_fulfillment_key: { type: String, default: null },
  last_fulfillment_epoch: { type: Number, default: null },
  stripe_webhook_event_ids_processed: { type: [String], default: [] },

  stripe_ids: {
    session:        { type: String, default: null },
    payment_intent: { type: String, default: null },
    subscription:   { type: String, default: null }
  },

  processing: {
    system: {
      needed:     { type: Boolean, default: false },
      last_epoch: { type: Number,  default: null },
      attempts:   { type: Number,  default: 0 },
      err:        { type: String,  default: null }
    },
    audit: {
      needed:   { type: Boolean, default: false },
      reason:   { type: String,  default: null },
      epoch:    { type: Number,  default: null },
      ttl_bump: { type: Boolean, default: false }
    }
  },

  amount_total: { type: Number, default: null },
  currency:     { type: String, default: null },

  created_at: { type: Number, default: () => Math.floor(Date.now()/1000) },
  updated_at: { type: Number, default: () => Math.floor(Date.now()/1000) }
}, { collection: 'pending_transactions' })

PendingTransactionSchema.index({ buyer_uuid: 1, orderId: 1 }, { unique: true })

export default mongoose.model('PendingTransaction', PendingTransactionSchema, 'PendingTransactions')



