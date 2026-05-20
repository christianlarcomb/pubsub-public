// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_PREFERENCES } from '../actions/actionTypes.js'

const initState = {
  isSet: false,
  // appearance
  AppConfig_Appearance_Theme: 0,
  AppConfig_Appearance_Theater: true,
  // accessability
  AppConfig_Accessability_AlwaysUnderlineLinks: false,
  // app modes
  AppConfig_Modes_DeveloperMode: false,
  AppConfig_Modes_SuggestionsMode: false,
  AppConfig_Modes_RsMode: false,
  // mobile
  AppConfig_Mobile_FeedDensity: 1,
  // language
  AppConfig_Language: 'en',
  // search
  AppConfig_Search_Bias: 'balanced', // 'balanced', 'fresh', 'exploratory'
  AppConfig_Search_Type: 'all',      // 'all', 'group', 'stream'
  AppConfig_Search_NSFW: 'none',     // 'none', 'mixed', 'all'
  AppConfig_Search_Access: 'all',    // 'all', 'available'
  AppConfig_Search_PPV: 'mixed'      // 'none', 'mixed', 'all'
}

// Manager is guaranteed to receive all variables in payload
// from the usePreferencesReduxState hook used throughout the
// application.
const preferencesManager = (state = initState, action) => {
  switch (action.type) {
  case SET_PREFERENCES:
    const {
      isSet,
      AppConfig_Appearance_Theme,
      AppConfig_Appearance_Theater,
      AppConfig_Accessability_AlwaysUnderlineLinks,
      AppConfig_Modes_DeveloperMode,
      AppConfig_Modes_SuggestionsMode,
      AppConfig_Modes_RsMode,
      AppConfig_Mobile_FeedDensity,
      AppConfig_Language,
      AppConfig_Search_Bias,
      AppConfig_Search_Type,
      AppConfig_Search_NSFW,
      AppConfig_Search_Access,
      AppConfig_Search_PPV
    } = action.payload
    return {
      ...state,

      isSet,
      AppConfig_Appearance_Theme,
      AppConfig_Appearance_Theater,
      AppConfig_Accessability_AlwaysUnderlineLinks,
      AppConfig_Modes_DeveloperMode,
      AppConfig_Modes_SuggestionsMode,
      AppConfig_Modes_RsMode: AppConfig_Modes_RsMode ?? false,
      AppConfig_Mobile_FeedDensity,
      AppConfig_Language,
      AppConfig_Search_Bias,
      AppConfig_Search_Type,
      AppConfig_Search_NSFW,
      AppConfig_Search_Access,
      AppConfig_Search_PPV
    }
  default: return state
  }
}
export default preferencesManager
