// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_CLIENT_STATUS } from './actionTypes.js'

function setClientStatusState ({ isReady, isMounted, inFatalState, readinessPercentage }) {
  return ({
    type: SET_CLIENT_STATUS,
    payload: {
      isReady,
      isMounted,
      inFatalState,
      readinessPercentage
    }
  })
}

export default { setClientStatusState }
