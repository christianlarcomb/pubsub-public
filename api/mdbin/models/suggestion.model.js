// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Suggestion.Model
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

const suggestionSchema = new mongoose.Schema({

  _id: {type: Long, default: await getSnowflakeID()},
  
  meta: {
    dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
    enactor: {
      uuid: {type: Long, ref: 'User', default: null},
      suid: {type: Long, default: null}
    }
  },

  content: {
    suggestion: {type: String, default: 'no_key'}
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

suggestionSchema.query.securedSelection = function () {
  return this.select(`
  `)
}

suggestionSchema.query.unsecuredSelection = function () {
  return this.select(`
  `)
}

export default mongoose.model('Suggestion', suggestionSchema, 'Suggestions')