// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name User.Model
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

// defining valid actions
const actionsEnum = [
  'tier-1_subs', 'tier-1_gift',
  'tier-2_subs', 'tier-2_ads_subs', 'tier-2_gift',
  'tier-3_subs', 'tier-3_ads_subs', 'tier-3_gift',
  'tier-4_subs', 'tier-4_ads_subs', 'tier-4_gift',
  'tier-5_subs', 'tier-5_ads_subs', 'tier-5_gift',
  'tier-6_subs', 'tier-6_ads_subs', 'tier-6_gift',

  'bit_bundle_f',
  'bit_bundle_r',
  'bit_bundle_e1',
  'bit_bundle_e2',
  'bit_bundle_d',
  'bit_bundle_o',
  'bit_bundle_m',
]

const PubSubOrderInfo = {
  qty:                  { type: Number, required: true, min: 1, max: 99 },
  created_at:           { type: Date,   required: true, default: () => new Date() },
  completed_at:         { type: Date,  default: () => new Date() },
  status:               { type: String, enum: ['pending','completed','refunded','disputed'], default: 'pending' },
  amount_cents:         { type: Number, required: true, default: null }, // usd cents
  amount_dollar_string: { type: String, default: null },  // usd dollar (string)
  currency:             { type: String, required: true, enum: ['usd'], default: 'usd' },
  action:               { type: String, required: true, enum: actionsEnum }
}

const StripeOrderInfo = {
  customer_id:         { type: String, required: true },
  checkout_session_id: { type: String, required: true, index: true },
  payment_intent_id:   { type: String, required: true },
  subscription_id:     { type: String, default: null }, // set for mode=subscription rows
  price_id:            { type: String, required: true },
  product_id:          { type: String, required: true },
  mode:                { type: String, enum: ['payment', 'subscription'], default: 'payment' },
  quantity:            { type: Number, min: 1, max: 99, default: 1 },
  latest_charge_id:    { type: String, default: null },
  tier:                { type: String, default: null }, // from metadata
  ad_support_enabled:  { type: Boolean, default: false },
  bundle_id:           { type: String, default: null }, // your internal bundle key
  source_event_type:   { type: String, default: null },
  webhook_event_ids_processed: { type: [String], default: [] } // idempotency/audit
}

const userSchema = new mongoose.Schema({
  _id: {type: Long, default: await getSnowflakeID()}, // UUID

  identifier: {
    username: [
      {
        active:       {type: Boolean, default: true},
        content:      {type: String},
        dateEpoch:    {type: Long, default: getDateAsCustomEpoch()},
        suid:         {type: Long}
      }
    ]
  },

  media: {
    // NOTE: Avatar/Banner are only here for moderation purposes and should not be used
    //       within the application for user icon/banner referencing.
    avatar: [
      {
        active:    {type: Boolean, default: true},
        cdnPath:   {type: String},
        dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
        suid:      {type: Long}
      }
    ],
    banner: [
      {
        active:    {type: Boolean, default: true},
        cdnPath:   {type: String},
        dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
        suid:      {type: Long}
      }
    ],
    colors: [
      {
        active:            {type: Boolean, default: true},
        primaryColorHex:   {type: String,  default: '#2A2DEE'},
        secondaryColorHex: {type: String,  default: '#2A2DEE'},
        nameColorHex:      {type: String,  default: '#2A2DEE'},
        dateEpoch:         {type: Long,    default: getDateAsCustomEpoch()},
        suid:              {type: Long}
      }
    ]
  },

  preferences: [
    {
      meta: {
        dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
        suid:      {type: Long}
      },
      content: {
        // Section / Tab / Entry
        AppConfig_Appearance_Theme:   {type: Number,  default: 0},
        AppConfig_Appearance_Theater: {type: Boolean, default: true},

        AppConfig_Accessability_AlwaysUnderlineLinks: {type: Boolean, default: false},

        AppConfig_Modes_DeveloperMode:   {type: Boolean, default: false},
        AppConfig_Modes_SuggestionsMode: {type: Boolean, default: false},
        AppConfig_Modes_RsMode:          {type: Boolean, default: false},

        AppConfig_Language: {type: String,  default: 'en'},

        AppConfig_Search_Bias:   {type: String, enum: ['balanced','fresh','exploratory'], default: 'balanced'},
        AppConfig_Search_Type:   {type: String, enum: ['all','group','stream'], default: 'all'},
        AppConfig_Search_NSFW:   {type: String, enum: ['none','mixed','all'], default: 'none'},
        AppConfig_Search_Access: {type: String, enum: ['all','available'], default: 'all'},
        AppConfig_Search_PPV:    {type: String, enum: ['none','mixed','all'], default: 'mixed'}
      }
    }
  ],

  status: {
    // -1: No       Permissions (Suspended)
    //  0: Default  Permissions (User)
    //  1: Elevated Permissions (Mod)
    //  2: Sudo     Permissions (Admin)
    permissions: [
      {
        level:           {type: Number, min: -1, max: 2, default: 0},
        expirationEpoch: {type: Long,   default: -1}, // -1 (infinite), n (current epoch date + suspension period)
        moderation: {
          id:           {type: Long,    default: await getSnowflakeID()},
          dateEpoch:    {type: Long,    default: getDateAsCustomEpoch()},
          reasonKeys:   [{type: String, default: 'no_key'}],
          otherMessage: {type: String,  default: 'no_message'},
          enactor: {
            uuid: {type: Long, ref: 'User'},
            suid: {type: Long}
          }
        }
      }
    ],

    // Note: Quick reference - full doc in transactions.access.subscriptions if self-purchased. full doc within transaction.access.gifts of the host User doc if gift redemption.
    access: {
      level: { type: Number, default: -1 },          // range: -1..5 // mapping: -1: Guest, 0: Tier 1, 1: Tier 2, 2: Tier 3, 3: Tier 4, 4: Tier 5, 5: Tier 6 // spirit: 0: hare, 1: fox, 2: elk, 3: bear, 4: serpent, 5: owl
      expirationEpoch: { type: Number, default: 0 }, // unix secs
      orderNumber: { type: String, default: null },  // the grant that set this
      source: { type: String, enum: ['subscription','gift','admin','system'], default: 'subscription' },
      reason: { type: String, enum: ['set','extend','revoke','expire','refund'], default: 'set' },
      ref: { checkout_session_id: { type: String }, payment_intent_id: { type: String } }, // quick references
      adSupport: {
        enabled: { type: Boolean, default: false },
        lockedUntilEpoch: { type: Number, default: null }
      },
      changed_at: { type: Date, default: () => new Date() },
      changed_by: { type: String, default: null } // admin id, if override
    },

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

  secured: {
    credentials: {
      email: {
        content:   {encrypted: {type: String}, hashed: {type: String}},
        dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
        suid:      {type: Long},
        verified:  {type: Boolean, default: false}
      },
      password: [
        {
          content:   {hashed: {type: String}},
          dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
          suid:      {type: Long},
          reason:    {type: String}
        }
      ]
    },

    recovery: {
      codes: [
        {
          dateEpoch: {type: Long, default: getDateAsCustomEpoch()},
          codeSet:   {hashes: [{type: String}]},
          suid:      {type: Long},
        }
      ]
    },

    multiFactorAuthentication: {
      timeBasedOneTimePassword: {
        enabled: { type: Boolean, default: false },
        secret: {
          encrypted: { type: String }
        },
        lastCounter: { type: Number, default: 0 },
        registered: {
          suid: { type: Long },
          dateEpoch: { type: Long, default: getDateAsCustomEpoch() },
          device: {
            ip: {
              encrypted: { type: String },
              hashed: { type: String }
            },
            userAgent: {
              encrypted: { type: String },
              hashed: { type: String }
            }
          }
        }
      },
      email: {
        enabled: { type: Boolean, default: false },
        registered: {
          suid: { type: Long },
          dateEpoch: { type: Long, default: getDateAsCustomEpoch() },
          device: {
            ip: {
              encrypted: { type: String },
              hashed: { type: String }
            },
            userAgent: {
              encrypted: { type: String },
              hashed: { type: String }
            }
          }
        }
      }
    },

    sessions: [{
      suid: {type: Long},
      sjwt: {
        hashed:    {type: String},
        dateEpoch: {type: Long, default: getDateAsCustomEpoch()}
      },
      active:    {type: Boolean, default: true},
      dateEpoch: {type: Long,    default: getDateAsCustomEpoch()},
      networkInfo: {
        ip:        {
          encrypted: {type: String},
          hashed:    {type: String}
        },
        userAgent: {
          encrypted: {type: String},
          hashed:    {type: String}
        },
      }
    }],

    transactions: {
      // pubsub transaction(s)
      content: [{
        // order unique (snowflake) id
        ouid: { type: String, required: true },

        // all the contents required for tracking the transaction
        content: {
          ids: {
            content: { type: Long, required: true },
            host:  { type: Long, required: true },
            buyer: { type: Long, required: true }
          },
          role: { type: String, required: true, enum: ['host','buyer'] }
        },

        // used by client to order transactions for display
        pubsub: {
          created_at:  { type: Date, required: true, default: () => new Date() },
          action:      { type: String, required: true, enum: ['content_purchased','content_sold'] },
          amount_bits: { type: Number, required: true, min: 150, max: 20000 },
          status:      { type: String, enum: ['pending','completed','refunded','disputed'], default: 'pending' },
          currency:    { type: String, required: true, enum: ['bits'], default: 'bits' }
        }
      }],

      // stripe/pubsub-based access transaction(s)
      access: {
        subscriptions: [{
          // order unique (snowflake) id
          ouid: { type: String, required: true },

          // content
          content: {
            level: { type: Number, required: true, min: 0, max: 5 }, // access level name (0-5)
            adSupport: {
              enabled: { type: Boolean, default: false },
              lockedUntilEpoch: { type: Number, default: null }
            }
          },

          // order info
          pubsub: PubSubOrderInfo,

          // stripe info
          stripe: StripeOrderInfo,
        }],

        gifts: [{
          // order unique (snowflake) id
          ouid: { type: String, required: true, index: true },

          // content
          content: {
            generated_access_codes: [{
              // meta
              level:       { type: Number, min: 0, max: 5 }, // content per-code
              consumed_by: { type: Long, ref: 'User', default: null }, // prevents duplicate redemptions
              // creds
              hashed:      { type: String, required: true }, // sha-256
              encrypted:   { type: String, required: true }, // aes
            }]
          },

          // order info
          pubsub: PubSubOrderInfo,

          // stripe info
          stripe: StripeOrderInfo,
        }]
      },

      // stripe transaction(s)
      bits: [{
        // order unique (snowflake) id
        ouid: { type: String, required: true },

        // content
        content: {
          bits_per_unit:  { type: Number, required: true },
          bits_delta:     { type: Number, required: true }, // +N or -N bits
          balance_before: { type: Number, required: true },
          balance_after:  { type: Number, required: true },
          direction:      { type: String, required: true, enum: ['credit','debit'] }
        },

        // order info
        pubsub: PubSubOrderInfo,

        // stripe info
        stripe: StripeOrderInfo,
      }]
    }
  }
}, {_id: false})

// Unique Guarantees
// - access subs
userSchema.index({ _id: 1, 'secured.transactions.access.subscriptions.ouid': 1 }, { unique: true, sparse: true })
userSchema.index({ _id: 1, 'secured.transactions.access.subscriptions.stripe.payment_intent_id': 1 }, { unique: true, sparse: true })
// - access gifts
userSchema.index({ _id: 1, 'secured.transactions.access.gifts.ouid': 1 }, { unique: true, sparse: true })
userSchema.index({ _id: 1, 'secured.transactions.access.gifts.stripe.payment_intent_id': 1 }, { unique: true, sparse: true })
// - bit bundle purchase
userSchema.index({ _id: 1, 'secured.transactions.bits.ouid': 1 }, { unique: true, sparse: true })
userSchema.index({ _id: 1, 'secured.transactions.bits.stripe.payment_intent_id': 1 }, { unique: true, sparse: true })

// Query Definitinos
// removes nothing
userSchema.query.securedSelection = function () {
  return this.select(``)
}

// fetches only sanitized transaction information
userSchema.query.securedTransactionsOnlySelection = function () {
  return this.select('secured.transactions').lean().then(user => {
    if (!user) return user

    const clean = obj => obj.map(({ stripe: _stripe, ...rest }) => rest)

    const tx = user.at(0).secured?.transactions
    if (tx?.access?.gifts) tx.access.gifts = clean(tx.access.gifts)
    if (tx?.access?.subscriptions) tx.access.subscriptions = clean(tx.access.subscriptions)
    if (tx?.bits) tx.bits = clean(tx.bits)

    return user
  })
}

// removes all secured fields
userSchema.query.unsecuredSelection = function () {
  return this.select(`-secured`)
}

export default mongoose.model('User', userSchema, 'Users')