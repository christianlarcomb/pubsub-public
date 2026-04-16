// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name InviteCodeCollection.Model
 *
 * @returns {MongoDB_Model} MongoDB Model
 *
 * @author Christian C. Larcomb
 */

/* ENV & JSON CONFIG */
/* eslint-disable-next-line no-unused-vars */
import dotenv from 'dotenv/config'

import mongoose               from 'mongoose'
import mongooseLong           from 'mongoose-long'
import {getDateAsCustomEpoch} from '../global.middleware.js'
import {getSnowflakeID}       from '../middleware.js'
mongooseLong(mongoose)
const Long = mongoose.Schema.Types.Long

const appInviteCodeSetSchema = new mongoose.Schema({
  _id: {type: Long, default: await getSnowflakeID(), required: true }, // UID
  
  createdBy: {
    uuid: {type: Long, ref: 'User', required: true },
    // suid: {type: Long, required: true } // may not be avail. on account creation
  },

  dateCreatedEpoch: {type: Long, default: getDateAsCustomEpoch()},

  inviteCodes: [
    {
      codeEncrypted:  {type: String, required: true}, // aes
      codeHashed:     {type: String, required: true}, // sha-256
      usedBy:         {type: Long, ref: 'User', default: null},
      dateUsedEpoch:  {type: Long, default: null}
    }
  ]

}, {_id: false})

// query specification if needed in the future
appInviteCodeSetSchema.query.unsecuredSelection = function () {
  return this.select(`
  `)
}

// assigning date used epoch
appInviteCodeSetSchema.pre('updateOne', function (next) {
  const update = this.getUpdate() || {}
  const now = getDateAsCustomEpoch()

  // look for any inviteCodes usedBy being set
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      if (k.endsWith('.usedBy') && v) {
        const base = k.replace(/\.usedBy$/, '')
        // if caller didn’t already set dateUsedEpoch, add it
        if (!(`${base}.dateUsedEpoch` in update.$set)) {
          update.$set[`${base}.dateUsedEpoch`] = now
        }
      }
    }
    this.setUpdate(update)
  }
  next()
})

export default mongoose.model('AppInviteCodeSet', appInviteCodeSetSchema, 'AppInviteCodeSets')
