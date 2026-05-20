// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Engagement.Model
 *
 * @returns {MongoDB_Model} MongoDB Model
 *
 * @author Christian C. Larcomb
 */

import mongoose from 'mongoose'
import mongooseLong from 'mongoose-long'
import { getDateAsCustomEpoch } from '../global.middleware.js'
import { getSnowflakeID } from '../middleware.js'

mongooseLong(mongoose)
const Long = mongoose.Schema.Types.Long

const engagementSchema = new mongoose.Schema({
  _id: { type: Long, default: await getSnowflakeID(), required: true },

  cuid: { type: Long, ref: 'Content', required: true },
  uuid: { type: Long, ref: 'User', required: true },
  suid: { type: Long, required: true },

  type: { type: String, enum: ['like', 'dislike'], required: true },
  dateEpoch: { type: Long, default: getDateAsCustomEpoch }
}, { _id: false })

engagementSchema.index({ cuid: 1, uuid: 1 }, { unique: true })
engagementSchema.index({ cuid: 1, type: 1 })
engagementSchema.index({ uuid: 1, type: 1 })

engagementSchema.query.unsecuredSelection = function () {
  return this.select(`
  `)
}

export default mongoose.model('Engagement', engagementSchema, 'Engagements')
