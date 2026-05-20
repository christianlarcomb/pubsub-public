// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef } from 'react'
import Long from 'long'
import useUserReduxState from '../hooks/useUserReduxState.js'
import usePreferencesReduxState from '../hooks/usePreferencesReduxState.js'
import { clearAllCookies, getCookie } from '../../scripts/authCookies.js'
import { CHAT_SOCKET, SESSION_SOCKET, STREAM_SOCKET } from '../managers/SocketStateManager.js'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import { clearLocalStorage } from '../../scripts/global.js'
import { sanitizeWatchSecondsFromDoc } from '../../scripts/watchSecondsBalances.js'

export
function documentParserAndStorage (doc, uuid, suid) {
  // Check if the user data is for self
  const docUUID = typeof doc?._id?.low === 'number' ? new Long(doc?._id?.low, doc?._id?.high, doc?._id?.unsigned)?.toString() : doc?._id
  const docUUID_normalized = String(docUUID)
  const reqUUID_normalized = String(uuid)
  const isSelf = reqUUID_normalized === docUUID_normalized

  if (isSelf) {
    // Parsing user-doc into redux state
    let uploadedPrimaryImageSet = doc?.media?.avatar
      ?.filter(imgObj => !imgObj?.cdnPath?.includes('/profile_defaults/')) // Filtering out application default images
      ?.map(imgObj => imgObj?.cdnPath) // Mapping object array to a string array
    uploadedPrimaryImageSet = [...new Set(uploadedPrimaryImageSet)] // Removing duplicate entries

    let uploadedSecondaryImageSet = doc?.media?.banner
      ?.filter(imgObj => !imgObj?.cdnPath?.includes('/profile_defaults/')) // Filtering out application default images
      ?.map(imgObj => imgObj?.cdnPath) // Mapping object array to a string array
    uploadedSecondaryImageSet = [...new Set(uploadedSecondaryImageSet)] // Removing duplicate entries

    const userState = {
      // ID
      uuid, // Setting from local state
      suid, // Setting from local state
      // Identifier
      username: doc?.identifier?.username?.at(-1)?.content,
      title: doc?.identifier?.title?.at(-1)?.content,
      bio: doc?.identifier?.bio?.at(-1)?.content,
      // Media
      primaryImagePath: doc?.media?.avatar?.at(-1)?.cdnPath,
      secondaryImagePath: doc?.media?.banner?.at(-1)?.cdnPath,
      // # Colors
      nameColor: doc?.media?.colors?.at(-1)?.nameColorHex,
      primaryColor: doc?.media?.colors?.at(-1)?.primaryColorHex,
      secondaryColor: doc?.media?.colors?.at(-1)?.secondaryColorHex,
      // # Historically uploaded images,
      uploadedPrimaryImageSet,
      uploadedSecondaryImageSet,
      // # Applicaion related access/permissions
      accessLevel: doc?.status?.access?.level,
      accessSource: doc?.status?.access?.source,
      accessAdSupportEnabled: doc?.status?.access?.adSupport?.enabled,
      accessAdSupportLockedUntil: doc?.status?.access?.adSupport?.lockedUntilEpoch,
      permissionsLevel: doc?.status?.permissions?.at(-1)?.level,
      // # Balances
      bits: doc?.status?.balances?.bits,
      watchSeconds: sanitizeWatchSecondsFromDoc(doc?.status?.balances?.watchSeconds),
      // # 2FA Status is fetched separately via fetch#mfa and merged in fetchSelfUserData
    }
    const preferencesState = doc?.preferences?.at(-1)?.content

    return {
      userState,
      preferencesState
    }
  }
}

const joinTransactions = (transactions) => {
  if (!transactions) return []

  const gifts  = transactions.access?.gifts || []
  const subs   = transactions.access?.subscriptions || []
  const bits   = transactions.bits || []
  const content  = transactions.content || []

  const all = [ ...gifts, ...subs, ...bits, ...content ]

  // sort newest first
  all.sort((a, b) => new Date(b?.pubsub?.created_at) - new Date(a?.pubsub?.created_at))

  return all
}

const DEFAULT_MFA_STATE = {
  is2faTotpEnabled: false,
  is2faEmailEnabled: false
}

const SESSION_BATCH_REFRESHED_NOTICE = {
  title: 'Heads up!',
  message: `We've refreshed all device connections - apologies for the inconvenience. Please sign back in!`
}

// pure helper: fetch + parse only (no hooks here)
export const fetchSelfUserData = async ({ timeout = 8000, fallbackMfaState = DEFAULT_MFA_STATE } = {}) => {
  const UUID = getCookie('uuid')
  const SUID = getCookie('suid')
  if (!UUID || !SUID) return null

  const REQ = { query: { _id: UUID }, modes: { arrayFlatten: false } }

  const queryUserViaSession = (REQ, UUID, SUID) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('session query timed out')), timeout)
      SESSION_SOCKET?.emit('query#user', REQ, (doc) => {
        try {
          clearTimeout(timer)
          if (!doc?._id) {
            reject(new Error('session returned no user document'))
            return
          }
          const { userState, preferencesState } = documentParserAndStorage(doc, UUID, SUID)
          if (!userState || !preferencesState) {
            reject(new Error('failed to parse self user data'))
            return
          }
          resolve({ userState, preferencesState })
        } catch (err) {
          clearTimeout(timer)
          reject(err)
        }
      })
    })

  const queryUserTransactionsViaSession = () =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('session query timed out')), timeout)
      SESSION_SOCKET?.emit('fetch#transactions', undefined, (payload) => {
        try {
          clearTimeout(timer)
          const { data = [] } = payload || {}
          resolve({ transactionsState: joinTransactions(data) })
        } catch (err) {
          clearTimeout(timer)
          reject(err)
        }
      })
    })

  const queryUserMFAViaSession = () =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('session query timed out')), timeout)
      SESSION_SOCKET?.emit('fetch#mfa', undefined, (payload) => {
        try {
          clearTimeout(timer)
          if (payload?.success && payload?.data) {
            resolve({ mfaState: payload.data })
          } else {
            resolve({ mfaState: fallbackMfaState })
          }
        } catch (_err) {
          clearTimeout(timer)
          resolve({ mfaState: fallbackMfaState })
        }
      })
    })

  const { userState, preferencesState } = await queryUserViaSession(REQ, UUID, SUID)
  const { transactionsState } = await queryUserTransactionsViaSession()
  const { mfaState } = await queryUserMFAViaSession()

  const queriedData = {
    userState: { ...userState, transactions: transactionsState, ...mfaState },
    preferencesState
  }

  return queriedData
}

export const updateInternalReduxStates = async ({
  data,
  setUserState,
  setUserPref
}) => {
  if (!data) return
  const { userState, preferencesState } = data

  // await redux to settle (only in effect, not during render)
  setUserState(userState)
  setUserPref(preferencesState)
}

// component that runs once on mount
export default function UserReduxStateWatchdog () {
  const { userState, clearUserState, setUserStateAwait } = useUserReduxState()
  const { preferencesState, clearPreferencesState, setPreferencesStateAwait } = usePreferencesReduxState()
  const hydrationFailureCountRef = useRef(0)
  const didTriggerFatalRecoveryRef = useRef(false)
  const didTriggerForceLogoutRef = useRef(false)
  const isReconnectHydrationInFlightRef = useRef(false)

  // tracking current state within react refs
  const preferencesStateRef = useRef(preferencesState)
  const userStateRef = useRef(userState)
  useEffect(() => { userStateRef.current = userState }, [userState])
  useEffect(() => { preferencesStateRef.current = preferencesState }, [preferencesState])

  // on mount - periodically check for data
  useEffect(() => {
    const handleFatalRecovery = () => {
      if (didTriggerFatalRecoveryRef.current) return
      didTriggerFatalRecoveryRef.current = true

      clearAllCookies()
      clearLocalStorage()
      clearUserState()
      clearPreferencesState()

      emitNotificationEvent(
        'Error',
        `We're having an issue establishing a connection to our services. Please try again later.`,
        <ErrorNotifySVG/>,
        'red'
      )

      // Intentional hard redirect: this is a fatal auth/session recovery path.
      setTimeout(() => window.location.assign('/login'), 150)
    }

    const fetchInitialDataInterval = setInterval(async () => {
      const isAccessTokenAvail = !!getCookie('ajwt')
      const isSocketAvail = SESSION_SOCKET?.socket?.connected
      const isReqReady = isAccessTokenAvail && isSocketAvail
      if (isReqReady) {
        try {
          // fetch data
          const data = await fetchSelfUserData()
          if (!data?.userState || !data?.preferencesState) {
            throw new Error('self data unavailable after session became ready')
          }
          // set data
          await updateInternalReduxStates({
            data,
            setUserState: setUserStateAwait,
            setUserPref: setPreferencesStateAwait
          })
          hydrationFailureCountRef.current = 0
          // clear interval
          clearInterval(fetchInitialDataInterval)
        } catch (_e) {
          hydrationFailureCountRef.current += 1
          if (hydrationFailureCountRef.current >= 5) {
            clearInterval(fetchInitialDataInterval)
            handleFatalRecovery()
          }
          // console.error('Failed to fetch data:', e)
        }
      }
    }, 250) // poll quickly, but give session hydration a more forgiving recovery window.

    return () => clearInterval(fetchInitialDataInterval)
  }, [])

  // monitor server-requested session logout events
  useEffect(() => {
    const handleForceLogout = (payload = {}) => {
      if (didTriggerForceLogoutRef.current) return
      didTriggerForceLogoutRef.current = true

      SESSION_SOCKET?.disconnect()
      STREAM_SOCKET?.disconnect()
      CHAT_SOCKET?.disconnect()
      clearAllCookies()
      clearLocalStorage()
      clearUserState()
      clearPreferencesState()

      emitNotificationEvent(
        payload?.title || 'Signed Out',
        payload?.message || 'This session was signed out.',
        <ErrorNotifySVG/>,
        'red'
      )

      setTimeout(() => window.location.assign('/login'), 150)
    }
    const handleSessionConnectError = (error) => {
      if (error?.message !== 'Invalid Session Batch') return
      handleForceLogout({
        reason: 'session-batch-refreshed',
        ...SESSION_BATCH_REFRESHED_NOTICE
      })
    }

    SESSION_SOCKET?.on('force-logout#session', handleForceLogout)
    SESSION_SOCKET?.on('connect_error', handleSessionConnectError)

    return () => {
      SESSION_SOCKET?.off('force-logout#session', handleForceLogout)
      SESSION_SOCKET?.off('connect_error', handleSessionConnectError)
    }
  }, [])

  // monitor Session reconnect events
  useEffect(() => {
    const didHydratedStateChange = (currentState = {}, nextState = {}) => {
      const comparableCurrentState = Object.keys(nextState || {}).reduce((acc, key) => {
        acc[key] = currentState?.[key]
        return acc
      }, {})
      return JSON.stringify(comparableCurrentState) !== JSON.stringify(nextState)
    }

    const handleSessionReconnect = async () => {
      if (isReconnectHydrationInFlightRef.current) return
      isReconnectHydrationInFlightRef.current = true

      // Making sure the session is ready
      const isAccessTokenAvail = !!getCookie('ajwt')
      const isSocketAvail = SESSION_SOCKET?.socket?.connected
      const isReqReady = isAccessTokenAvail && isSocketAvail
      if (!isReqReady) {
        isReconnectHydrationInFlightRef.current = false
        return
      }

      // Fetching data
      try {
        const data = await fetchSelfUserData()
        if (!data?.userState || !data?.preferencesState) return

        const shouldUpdateUserState = didHydratedStateChange(userStateRef.current, data.userState)
        const shouldUpdatePreferencesState = didHydratedStateChange(preferencesStateRef.current, data.preferencesState)

        if (shouldUpdateUserState) {
          await setUserStateAwait(data.userState)
        }

        if (shouldUpdatePreferencesState) {
          await setPreferencesStateAwait(data.preferencesState)
        }
      } catch (e) {
        console.error('Failed to refresh user data after Session reconnect:', e)
      } finally {
        isReconnectHydrationInFlightRef.current = false
      }
    }

    const sessionManager = SESSION_SOCKET?.socket?.io
    sessionManager?.on?.('reconnect', handleSessionReconnect)

    return () => {
      sessionManager?.off?.('reconnect', handleSessionReconnect)
    }
  }, [])

  return null
}