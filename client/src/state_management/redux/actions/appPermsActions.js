// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_APP_PERMISSIONS } from './actionTypes.js'

const setAppPermsState = ({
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
}) => ({
  type: SET_APP_PERMISSIONS,
  payload: {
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
})

export default { setAppPermsState }
