// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_APP_PERMISSIONS } from '../actions/actionTypes.js'

const initState = {
  hasCameraPerms: 'prompt',
  hasMicrophonePerms: 'prompt',
  hasLocationPerms: 'prompt',
  hasNotificationPerms: 'prompt',
  hasClipboardPerms: 'prompt',
  hasAugmentedRealityPerms: 'prompt',
  hasVirtualRealityPerms: 'prompt',
  hasWindowManagementPerms: 'prompt',
  hasFontManagementPerms: 'prompt',
  hasPaymentHandlerPerms: 'prompt'
}

// Manager is guaranteed to receive all variables in payload
// from the useAppPermsReduxState hook used throughout the
// application.
const appPermsManager = (state = initState, action) => {
  switch (action.type) {
  case SET_APP_PERMISSIONS:
    const {
      hasCameraPerms,
      hasMicrophonePerms,
      hasLocationPerms,
      hasNotificationPerms,
      hasClipboardPerms,
      hasAugmentedRealityPerms,
      hasVirtualRealityPerms,
      hasWindowManagementPerms,
      hasFontManagementPerms,
      hasPaymentHandlerPerms
    } = action.payload
    return {
      ...state,
      hasCameraPerms,
      hasMicrophonePerms,
      hasLocationPerms,
      hasNotificationPerms,
      hasClipboardPerms,
      hasAugmentedRealityPerms,
      hasVirtualRealityPerms,
      hasWindowManagementPerms,
      hasFontManagementPerms,
      hasPaymentHandlerPerms
    }
  default: return state
  }
}
export default appPermsManager
