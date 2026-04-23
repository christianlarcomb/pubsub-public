// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name WatchSeconds.Model
 *
 * @returns {MongoDB_Model} MongoDB Model
 *
 * @author Christian C. Larcomb
 */

/* ENV & JSON CONFIG */
/* eslint-disable-next-line no-unused-vars */
import dotenv   from 'dotenv/config'
import mongoose from 'mongoose'

const watchSecondsSchema = new mongoose.Schema(
  {
    _id: {
      uuid: { type: String, required: true }, // userId
      cuid: { type: String, required: true }  // cardId
      // add yyyymmdd later if cards > 24h
    },

    watchSeconds: {
      tier_1: { type: Number, default: 0, min: 0 }, // Note: Tier 1 does not support watching streams (yet)
      tier_2: { type: Number, default: 0, min: 0 },
      tier_3: { type: Number, default: 0, min: 0 },
      tier_4: { type: Number, default: 0, min: 0 },
      tier_5: { type: Number, default: 0, min: 0 },
      tier_6: { type: Number, default: 0, min: 0 }
    },

    views_total:     { type: Number, default: 0, min: 0 },
    first_seen_at:   { type: Date,   default: () => new Date() },
    last_updated_at: { type: Date,   default: () => new Date() }
  },
  { minimize: false } // keep empty maps
)

// handy query path: by card, newest first
watchSecondsSchema.index({ '_id.cuid': 1, last_updated_at: -1 })

export default mongoose.model('WatchSeconds', watchSecondsSchema, 'WatchSeconds')