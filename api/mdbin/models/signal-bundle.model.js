// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import mongoose from 'mongoose'

const signalBundleSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    deviceId: { type: String, default: 'default' },
    bundle: { type: mongoose.Schema.Types.Mixed, required: true },
    createdEpoch: { type: Number, required: true },
    updatedEpoch: { type: Number, default: () => Date.now() }
  },
  { minimize: false }
)

signalBundleSchema.index({ userId: 1, deviceId: 1 }, { unique: true })
signalBundleSchema.index({ updatedEpoch: -1 })

signalBundleSchema.query.unsecuredSelection = function () {
  return this.select('')
}

signalBundleSchema.query.securedSelection = function () {
  return this.select('')
}

export default mongoose.model('SignalBundle', signalBundleSchema, 'SignalBundles')
