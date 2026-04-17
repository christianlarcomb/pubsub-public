// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * Description:
 *  - This is a streamlined interfacing approach for react redux
 *    state management of user data
 */
/* Redux Imports */
import { useDispatch, useSelector, useStore } from 'react-redux'
import allActions from '../redux/actions/index.js'

const initialState = {
  uuid: 0,
  suid: 0,

  sjwt: '',
  ajwt: '',

  username: 'Fetching...',

  primaryImagePath: '',
  secondaryImagePath: '',

  nameColor: '#FFFFFF',
  primaryColor: '#359abd',
  secondaryColor: '#000000',

  uploadedPrimaryImageSet: [],
  uploadedSecondaryImageSet: [],

  accessLevel: -99, // default is GUEST
  accessSource: null,
  permissionsLevel: -99, // default is DEFAULT

  orbs: -1, // default to negative 1 meaning FETCH

  transactions: [],

  isDataNeededStale: true,

  isEmailVerified: false,
  is2faTotpEnabled: false,
  is2faEmailEnabled: false
}

export default
function useUserReduxState () {
  const dispatch = useDispatch()
  const store = useStore()
  const userState = useSelector(s => s.userManager)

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

  const orig = (updated) => {
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new TypeError('setUserState expects object')
    const base = store.getState().userManager
    dispatch(allActions.userActions.setUserState({ ...base, ...updated }))
  }

  const setUserState = (...args) => { console.trace('setUserState'); return orig(...args) }

  const setUserStateAwait = async (updated, { timeout } = {}) => {
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new TypeError('setUserStateAwait expects object')
    const base = store.getState().userManager
    const next = { ...base, ...updated }
    dispatch(allActions.userActions.setUserState(next))
    await waitFor(s => shallowMatch(s.userManager, next), timeout)
    return next
  }

  const clearUserState = () => {
    dispatch(allActions.userActions.setUserState(initialState))
  }

  const clearUserStateAwait = async ({ timeout } = {}) => {
    dispatch(allActions.userActions.setUserState(initialState))
    await waitFor(s => shallowMatch(s.userManager, initialState), timeout)
    return initialState
  }

  return { userState, setUserState, setUserStateAwait, clearUserState, clearUserStateAwait }
}
