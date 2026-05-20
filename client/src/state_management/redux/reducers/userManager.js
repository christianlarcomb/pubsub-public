// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_USER_STATE } from '../actions/actionTypes.js'

const initialState = {
  uuid: 0,
  suid: 0,

  username: 'Fetching...',

  sjwt: '',
  ajwt: '',

  primaryImagePath: '',
  secondaryImagePath: '',

  nameColor: '#FFFFFF',
  primaryColor: '#359abd',
  secondaryColor: '#000000',

  uploadedPrimaryImageSet: [],
  uploadedSecondaryImageSet: [],

  accessLevel: -99,
  accessSource: null,
  accessAdSupportEnabled: false,
  accessAdSupportLockedUntil: null,
  permissionsLevel: -99,

  bits: -1,

  watchSeconds: null,

  transactions: [],

  isEmailVerified: false,
  is2faTotpEnabled: false,
  is2faEmailEnabled: false,
  isDataNeededStale: true
}

// Manager is guaranteed to receive all variables in payload
// from the useUserReduxState hook used throughout the
// application.
const userManager = (state = initialState, action) => {
  switch (action.type) {
  case SET_USER_STATE:
    const {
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
    } = action.payload
    return {
      ...state,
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
  default: return state
  }
}

export default userManager
