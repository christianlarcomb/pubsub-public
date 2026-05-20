// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_USER_STATE } from './actionTypes.js'

const setUserState = ({
  uuid,
  suid,

  sjwt,
  ajwt,

  username,

  primaryImagePath,
  secondaryImagePath,

  nameColor,
  primaryColor,
  secondaryColor,

  uploadedPrimaryImageSet,
  uploadedSecondaryImageSet,
  isDataNeededStale,

  accessLevel,
  accessSource,
  accessAdSupportEnabled,
  accessAdSupportLockedUntil,
  permissionsLevel,

  bits,

  watchSeconds,

  transactions,

  isEmailVerified,
  is2faTotpEnabled,
  is2faEmailEnabled
}) => ({
  type: SET_USER_STATE,
  payload: {
    uuid,
    suid,

    sjwt,
    ajwt,

    username,

    primaryImagePath,
    secondaryImagePath,

    nameColor,
    primaryColor,
    secondaryColor,

    uploadedPrimaryImageSet,
    uploadedSecondaryImageSet,
    isDataNeededStale,

    accessLevel,
    accessSource,
    accessAdSupportEnabled,
    accessAdSupportLockedUntil,
    permissionsLevel,

    bits,

    watchSeconds,

    transactions,

    isEmailVerified,
    is2faTotpEnabled,
    is2faEmailEnabled
  }
})

export default { setUserState }
