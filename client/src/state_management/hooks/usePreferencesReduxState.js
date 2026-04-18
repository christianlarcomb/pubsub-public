// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * Description:
 *  - This is a streamlined interfacing approach for react redux
 *    state management of a users preferences
 */
/* Redux Imports */
import { useDispatch, useSelector, useStore } from 'react-redux'
import allActions from '../redux/actions/index.js'

const initialState = {
  // isSet: false, - use this to determine if initially set

  AppConfig_Appearance_Theme: 0,
  AppConfig_Appearance_Theater: true,

  AppConfig_Accessability_AlwaysUnderlineLinks: false,
  AppConfig_Modes_DeveloperMode: false,
  AppConfig_Modes_SuggestionsMode: false,

  AppConfig_Language: 'en',

  AppConfig_Search_Bias: 'balanced', // 'balanced', 'fresh', 'exploratory'
  
  AppConfig_Search_Type: 'all',      // 'all', 'chat', 'stream'
  AppConfig_Search_NSFW: 'none',     // 'none', 'mixed', 'all'
  AppConfig_Search_Access: 'all',    // 'all', 'available'
  AppConfig_Search_PPV: 'mixed'      // 'none', 'mixed', 'all'
}

export default
function usePreferencesReduxState () {
  const dispatch = useDispatch()
  const store = useStore()
  const preferencesState = useSelector(s => s.preferencesManager)

  const shallowMatch = (curr, target) => {
    if (curr === target) return true
    if (!curr || !target) return false
    for (const k of Object.keys(target)) if (curr[k] !== target[k]) return false
    return true
  }

  const waitFor = (predicate, timeout) =>
    new Promise((resolve, reject) => {
      let done = false
      const finish = (fn, v) => { if (!done) { done = true; unsub(); fn(v) } }
      const tick = () => { try { if (predicate(store.getState())) finish(resolve, true) } catch (e) { finish(reject, e) } }
      const unsub = store.subscribe(tick)
      tick()
      if (timeout) setTimeout(() => finish(reject, new Error('wait timed out')), timeout)
    })

  const setPreferencesState = (updated) => {
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new TypeError('setPreferencesState expects object')
    const base = store.getState().preferencesManager
    dispatch(allActions.preferencesActions.setPreferencesState({ ...base, ...updated, isSet: true }))
  }

  const setPreferencesStateAwait = async (updated, { timeout } = {}) => {
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new TypeError('setPreferencesStateAwait expects object')
    const base = store.getState().preferencesManager
    const next = { ...base, ...updated }
    dispatch(allActions.preferencesActions.setPreferencesState({...next, isSet: true }))
    await waitFor(s => shallowMatch(s.preferencesManager, next), timeout)
    return next
  }

  const clearPreferencesState = () => {
    dispatch(allActions.preferencesActions.setPreferencesState(initialState))
  }

  const clearPreferencesStateAwait = async ({ timeout } = {}) => {
    dispatch(allActions.preferencesActions.setPreferencesState(initialState))
    await waitFor(s => shallowMatch(s.preferencesManager, initialState), timeout)
    return initialState
  }

  return { preferencesState, setPreferencesState, setPreferencesStateAwait, clearPreferencesState, clearPreferencesStateAwait }
}
