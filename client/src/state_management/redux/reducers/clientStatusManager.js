// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_CLIENT_STATUS } from '../actions/actionTypes.js'

const initState = {
  isReady: false,
  isMounted: false,
  inFatalState: false,
  isSjwtAvailable: false,
  isAjwtAvailable: false,
  readinessPercentage: 0
}

// Manager is guaranteed to receive all variables in payload
// from the useAppStatusReduxState hook used throughout the
// application.
const clientStatusManager = (state = initState, action) => {
  switch (action.type) {
  case SET_CLIENT_STATUS:
    const {
      isReady,
      isMounted,
      inFatalState,
      isSjwtAvailable,
      isAjwtAvailable,
      readinessPercentage
    } = action.payload
    return {
      ...state,
      isReady,
      isMounted,
      inFatalState,
      isSjwtAvailable,
      isAjwtAvailable,
      readinessPercentage
    }
  default: return state
  }
}

export default clientStatusManager
