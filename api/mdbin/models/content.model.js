// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Content.Model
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

const DAY_IN_MILLISECONDS = 86400000

// Type Long support
mongooseLong(mongoose)
const Long = mongoose.Schema.Types.Long

const contentSchema = new mongoose.Schema({
  _id: {type: Long, default: await getSnowflakeID()},

  meta: {
    dateEpoch:       {type: Long, default: getDateAsCustomEpoch()},
    expirationEpoch: {type: Long, default: (getDateAsCustomEpoch() + DAY_IN_MILLISECONDS)},
    region:          {type: String},
    poster:          {uuid: {type: Long, ref: 'User'}, suid: {type: Long}}
  },

  content: {
    text: {
      title:       {type: String},
      description: {type: String}
    },
    media: {
      icon:   {cdnPath: {type: String}},
      colors: {primaryColorHex: {type: String, default: '#2A2DEE'}, secondaryColorHex: {type: String, default: '#2A2DEE'}}
    },
  },

  preferences: [
    {
      meta: {
        active:    {type: Boolean, default: true},
        dateEpoch: {type: Long,    default: getDateAsCustomEpoch()},
        suid:      {type: Long},
      },

      content: {
        accessLevel:  {type: Number, min: 0, max: 5, default: 0},  // tier 1 | tier 2 | tier 3 | tier 4 | tier 5 | tier 6
        language:     {type: String, enum: ['en', 'es', 'zh'], default: 'en'},
        visibility:   {type: String, enum: ['public','unlisted','invite'], default: 'public'},
        type:         {type: String, enum: ['group','stream'], default: 'group'},
        duration:     {type: Number, min: 1, max: 24, default: 24}, // 1hr - 24hrs

        capacity: {
          max:      {type: Number, min: 2, max: Number.MAX_SAFE_INTEGER, default: 2},
          overflow: {type: String, enum: ['block','queue'], default: 'queue'}
        },

        chat: {
          access:           {type: String, enum: ['open','verified','self'],  default: 'open'},
          mode:             {type: String, enum: ['normal','emote','silent'], default: 'normal'},
          slowSeconds:      {type: Number, min: 0, max: 120,  default: 0},
          followerAgeHours: {type: Number, min: 0, max: 2160, default: 0}
        },

        safety: {
          isNSFW:       {type: Boolean, default: false},
          automodLevel: {type: String, enum: ['minimum','moderate','strict','max'], default: 'minimum'},
          linkPolicy:   {type: String, enum: ['all','safe','none'], default: 'all'}
        },

        monetization: {
          tips: { // allow viewers to donate access-tiers to other stream-viewers
            enabled: {type: Boolean, default: false},
            orders: [{
              orderId:   {type: String},
              byUuid:    {type: Long, ref: 'User'},
              amount:    {type: Number, default: 0},
              dateEpoch: {type: Long}
            }]
          },

          subscriptions: { // allow viewers to donate access-tiers to other stream-viewers
            enabled: {type: Boolean, default: false},
            orders: [{
              orderId:   {type: String},
              byUuid:    {type: Long, ref: 'User'},
              tier:      {type: Number, min: 0, max: 5,   default: 0},
              amount:    {type: Number, min: 1, max: 100, default: 1},
              dateEpoch: {type: Long}
            }]
          },

          payPerView:  { // allow viewers to purchase access to the stream
            enabled: {type: Boolean, default: false},
            cost: {type: Number, min: 1, max: 20000}, // bits
            orders: [{
              orderId:   {type: String},
              byUuid:    {type: Long, ref: 'User'},
              dateEpoch: {type: Long}
            }]
          },

          isSponsored: {type: Boolean, default: false}, // self-decleration of third-party ads
        },

        vod: {
          who: {type: String, enum: ['none','self','subs','all'], default: 'self'}
        }
      }
    }
  ],

  status: {
    // -1: No       Permissions (Suspended)
    //  0: Default  Permissions (accessible by Default/Mods/Admins)
    //  1: Elevated Permissions (accessible by Mods/Admins)
    //  2: Sudo     Permissions (accessible by Admins)
    permissions: [
      {
        level:           {type: Number,  default: 0},
        expirationEpoch: {type: Long,    default: -1}, // -1 (infinite), n (current epoch date + suspension period)
        active:          {type: Boolean, default: true},
        moderation: {
          id:           {type: Long, default: await getSnowflakeID()},
          dateEpoch:    {type: Long},
          reasonKeys:   [{type: String}],
          otherMessage: {type: String},
          enactor: {
            uuid: {type: Long, ref: 'User'},
            suid: {type: Long}
          }
        }
      }
    ],

    balances: {
      bits:         { type: Number, default: 0 },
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
      }
    },
  },

  // this section is omitted based on query type
  secured: { inviteCode: { encrypted: {type: String}, hash: {type: String} } /* aes/sha-256 */ },

},{_id: false})

// Rename these in the future: authenticatedQuery, unauthenticatedQuery
contentSchema.query.securedSelection = function () {
  return this.select(`
    `)
}

contentSchema.query.unsecuredSelection = function () {
  return this.select(`
        -secured
    `)
}

export default mongoose.model('Content', contentSchema, 'Content')
