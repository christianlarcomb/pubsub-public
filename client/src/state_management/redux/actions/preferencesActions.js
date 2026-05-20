// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { SET_PREFERENCES } from './actionTypes.js'

const setPreferencesState = ({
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
}) => ({
  type: SET_PREFERENCES,
  payload: {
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
  }
})

export default { setPreferencesState }
