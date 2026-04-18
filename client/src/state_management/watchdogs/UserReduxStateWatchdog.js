// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef } from 'react'
import Long from 'long'
import useUserReduxState from '../hooks/useUserReduxState.js'
import usePreferencesReduxState from '../hooks/usePreferencesReduxState.js'
import { clearAllCookies, getCookie } from '../../scripts/authCookies.js'
import { SESSION_SOCKET } from '../managers/SocketStateManager.js'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import { clearLocalStorage } from '../../scripts/global.js'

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
      accessSource: doc?.status?.access?.source || null,
      permissionsLevel: doc?.status?.permissions?.at(-1)?.level,
      // # Balances
      orbs: doc?.status?.balances?.orbs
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
  const orbs   = transactions.orbs || []
  const cards  = transactions.cards || []

  const all = [ ...gifts, ...subs, ...orbs, ...cards ]

  // sort newest first
  all.sort((a, b) => new Date(b?.pubsub?.created_at) - new Date(a?.pubsub?.created_at))

  return all
}

const DEFAULT_MFA_STATE = {
  is2faTotpEnabled: false,
  is2faEmailEnabled: false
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
  const { clearUserState, setUserStateAwait } = useUserReduxState()
  const { clearPreferencesState, setPreferencesStateAwait } = usePreferencesReduxState()
  const hydrationFailureCountRef = useRef(0)
  const didTriggerFatalRecoveryRef = useRef(false)

  // on mount - periodically check for data
  useEffect(() => {
    let retryTimeout = null
    let isUnmounted = false
    let isHydrationInFlight = false
    let shouldRetryImmediately = false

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
      setTimeout(() => window.location.assign('/account-portal/sign-in'), 150)
    }

    const getRetryDelay = () => {
      const isVisible = document.visibilityState === 'visible'
      const baseDelay = isVisible ? 400 : 2000
      const maxDelay = isVisible ? 4000 : 12000
      return Math.min(maxDelay, baseDelay * (2 ** hydrationFailureCountRef.current))
    }

    const scheduleRetry = () => {
      if (isUnmounted || didTriggerFatalRecoveryRef.current) return
      if (retryTimeout) clearTimeout(retryTimeout)
      retryTimeout = setTimeout(() => {
        void attemptHydration()
      }, getRetryDelay())
    }

    const attemptHydration = async () => {
      if (isUnmounted || didTriggerFatalRecoveryRef.current) return
      if (isHydrationInFlight) {
        shouldRetryImmediately = true
        return
      }

      isHydrationInFlight = true
      const isAccessTokenAvail = !!getCookie('ajwt')
      const isSocketAvail = SESSION_SOCKET?.socket?.connected
      const isReqReady = isAccessTokenAvail && isSocketAvail

      try {
        if (!isReqReady) {
          scheduleRetry()
          return
        }

        const data = await fetchSelfUserData()
        if (isUnmounted || didTriggerFatalRecoveryRef.current) return
        if (!data?.userState || !data?.preferencesState) {
          throw new Error('self data unavailable after session became ready')
        }

        await updateInternalReduxStates({
          data,
          setUserState: setUserStateAwait,
          setUserPref: setPreferencesStateAwait
        })

        hydrationFailureCountRef.current = 0
        if (retryTimeout) clearTimeout(retryTimeout)
      } catch (e) {
        if (isUnmounted || didTriggerFatalRecoveryRef.current) return
        hydrationFailureCountRef.current += 1
        if (hydrationFailureCountRef.current >= 5) {
          handleFatalRecovery()
          return
        }

        console.error('Failed to fetch data:', e)
        scheduleRetry()
      } finally {
        isHydrationInFlight = false

        if (isUnmounted || didTriggerFatalRecoveryRef.current) return
        if (shouldRetryImmediately) {
          shouldRetryImmediately = false
          void attemptHydration()
        }
      }
    }

    const handleSocketConnect = () => {
      if (retryTimeout) clearTimeout(retryTimeout)
      void attemptHydration()
    }

    const handleWake = () => {
      if (retryTimeout) clearTimeout(retryTimeout)
      void attemptHydration()
    }

    SESSION_SOCKET?.on?.('connect', handleSocketConnect)
    document.addEventListener('visibilitychange', handleWake)
    window.addEventListener('focus', handleWake)
    void attemptHydration()

    return () => {
      isUnmounted = true
      if (retryTimeout) clearTimeout(retryTimeout)
      SESSION_SOCKET?.off?.('connect', handleSocketConnect)
      document.removeEventListener('visibilitychange', handleWake)
      window.removeEventListener('focus', handleWake)
    }
  }, [])

  return null
}