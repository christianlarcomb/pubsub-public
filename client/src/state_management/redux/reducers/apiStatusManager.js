// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_API_STATUS } from '../actions/actionTypes.js'

const initState = {
  isApiReportingHealthy: false
}
const apiStatusManager = (state = initState, action) => {
  switch (action.type) {
  case SET_API_STATUS:
    const {
      isApiReportingHealthy
    } = action.payload
    return {
      ...state,
      isApiReportingHealthy
    }
  default: return state
  }
}

export default apiStatusManager
