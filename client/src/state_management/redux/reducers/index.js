// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { combineReducers } from 'redux'
import clientStatusManager from './clientStatusManager.js'
import apiStatusManager from './apiStatusManager.js'
import userManager from './userManager.js'
import appPermsManager from './appPermsManager.js'
import preferencesManager from './preferencesManager.js'

const rootReducer = combineReducers({
  clientStatusManager,
  apiStatusManager,
  userManager,
  appPermsManager,
  preferencesManager
})

export default rootReducer
