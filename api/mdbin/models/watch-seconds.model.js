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
      cuid: { type: String, required: true }  // contentId
      // add yyyymmdd later if content > 24h
    },

    watchSeconds: {
      '480p_60fps':   { type: Number, default: 0, min: 0 },
      '480p_120fps':  { type: Number, default: 0, min: 0 },
      '720p_60fps':   { type: Number, default: 0, min: 0 },
      '720p_120fps':  { type: Number, default: 0, min: 0 },
      '1080p_60fps':  { type: Number, default: 0, min: 0 },
      '1080p_120fps': { type: Number, default: 0, min: 0 },
      '1440p_60fps':  { type: Number, default: 0, min: 0 },
      '1440p_120fps': { type: Number, default: 0, min: 0 },
      '2160p_60fps':  { type: Number, default: 0, min: 0 },
      '2160p_120fps': { type: Number, default: 0, min: 0 }
    },

    views_total:     { type: Number, default: 0, min: 0 },
    first_seen_at:   { type: Date,   default: () => new Date() },
    last_updated_at: { type: Date,   default: () => new Date() }
  },
  { minimize: false } // keep empty maps
)

// handy query path: by content, newest first
watchSecondsSchema.index({ '_id.cuid': 1, last_updated_at: -1 })

export default mongoose.model('WatchSeconds', watchSecondsSchema, 'WatchSeconds')