// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Following.Model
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

const followingSchema = new mongoose.Schema({
  _id: { type: Long, default: await getSnowflakeID(), required: true },

  followerUuid: { type: Long, ref: 'User', required: true },
  followerSuid: { type: Long, required: true },
  followedUuid: { type: Long, ref: 'User', required: true },

  dateEpoch: { type: Long, default: getDateAsCustomEpoch }
}, { _id: false })

followingSchema.index({ followerUuid: 1, followedUuid: 1 }, { unique: true })
followingSchema.index({ followedUuid: 1 })
followingSchema.index({ followerUuid: 1 })

followingSchema.query.unsecuredSelection = function () {
  return this.select(`
  `)
}

export default mongoose.model('Following', followingSchema, 'Followings')
