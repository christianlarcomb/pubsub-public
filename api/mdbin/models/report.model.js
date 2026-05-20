// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Report.Model
 *
 * @returns {MongoDB_Model} MongoDB Model
 *
 * @author Christian C. Larcomb
 */

import mongoose from 'mongoose'
// Adding Long (Int64) Support for Schema
import mongooseLong           from 'mongoose-long'
import {getSnowflakeID}       from '../middleware.js'
import {getDateAsCustomEpoch} from '../global.middleware.js'
mongooseLong(mongoose)
const Long = mongoose.Schema.Types.Long

const reportSchema = new mongoose.Schema({

  _id: {type: Long, default: await getSnowflakeID()},

  meta: {
    dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
    enactor: {
      uuid: {type: Long, ref: 'User'},
      suid: {type: Long}
    }
  },

  content: {
    context: {type: String, default: 'user'}, // user, content, message
    id:      {type: Long}, // content, user, message generated snowflake-id

    reasonKeys:   [{type: String, default: 'no_key'}],
    otherMessage: {type: String, default: 'no_message'}
  },

  actions: [
    {
      status:       {type: String, default: 'open'},
      reasonKey:    {type: String, default: 'init'},
      otherMessage: {type: String},

      enactor: {
        uuid: {type: Long, ref: 'User'},
        suid: {type: Long}
      }
    }
  ]

},{_id: false})

reportSchema.query.securedSelection = function () {
  return this.select(`
  `)
}

reportSchema.query.unsecuredSelection = function () {
  return this.select(`
  `)
}

export default mongoose.model('Report', reportSchema, 'Reports')