// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { useEffect, useRef } from 'react'
import axios from 'axios'

import { useJwt } from '../contexts/JwtContextProvider.js'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { clearAllCookies, getCookie, setAuthCookie } from '../../scripts/authCookies.js'

const AJWT_REFRESH_BUFFER_MS = 10 * 1000

const getJwtExpirationMs = (token) => {
  try {
    const encodedPayload = token?.split('.')?.[1]
    if (!encodedPayload) return 0

    const normalizedPayload = encodedPayload.replace(/-/g, '+').replace(/_/g, '/')
    const paddedPayload = normalizedPayload.padEnd(Math.ceil(normalizedPayload.length / 4) * 4, '=')
    const payload = JSON.parse(atob(paddedPayload))
    const exp = Number(payload?.exp)

    return Number.isFinite(exp) ? exp * 1000 : 0
  } catch (_err) {
    return 0
  }
}

const shouldRefreshAjwt = (token) => {
  const expirationMs = getJwtExpirationMs(token)
  return !!expirationMs && (expirationMs - Date.now()) <= AJWT_REFRESH_BUFFER_MS
}

// Could be responsible for all things session
// - Ensuring Cookie State Reflects Properly within Context
export default
function CookiesWatchdog () {
  const { updateSjwt, updateAjwt } = useJwt()
  const ajwtRefreshInFlightRef = useRef(false)

  // Help Functions
  const updateCookieContextState = () => {
    const sjwt = getCookie('sjwt')
    const ajwt = getCookie('ajwt')

    /// Updating context state
    updateSjwt(sjwt)
    updateAjwt(ajwt)
  }

  function ajwtTokenRefresh (sjwtCookie) {
    // Ignore if no SJWT is present or a refresh is already underway
    if (!sjwtCookie || ajwtRefreshInFlightRef.current) { return }

    // Requirements:
    // - Core will be responsible for doing all checks - client just pings.
    // - Core will refresh token if expired or within expiration delta.
    // - Core will REJECT token refreshments if account is actively suspended.
    //     - This is an important reason why token refreshments should be of higher frequency.
    const fetchAJWTToken = async () => {
      ajwtRefreshInFlightRef.current = true
      try {
        // 1) Make an Axios request
        const CORE_ACCESS_URI = buildApiUrl('core', '/api/v1/core/access/refresh')
        const HEADERS = { headers: { Authorization: `Bearer ${sjwtCookie}`, context: 'refresh' } }
        const response = await axios.post(CORE_ACCESS_URI, undefined, HEADERS)
        const { payload } = response.data['PubSub Response']
        const ajwt = payload?.token
        if (!ajwt) { return }

        // 2) Figure expiration dates
        const metaEpoch = Number(process.env.REACT_APP_META_EPOCH) || 0
        const ajwtExpDate = new Date(payload?.projectedExpirationEpoch + metaEpoch || (Date.now() + 60 * 60 * 1000))

        // 3) Set application cookies
        setAuthCookie({ name: 'ajwt', value: ajwt, expires: ajwtExpDate })
        updateAjwt(ajwt)
      } catch (error) {
        // Retrieving token expiration check
        const resData = error?.response?.data?.['PubSub Response']?.data
        const isExpired = resData?.isExpired || false
        const isInvalidSessionBatch = resData?.isInvalidSessionBatch || false

        // If the Session token is expired - clear application cookies.
        if (isExpired || isInvalidSessionBatch) {
          clearAllCookies()
          updateAjwt('')
        }
      } finally {
        ajwtRefreshInFlightRef.current = false
      }
    }

    if (process.env.REACT_APP_DATA_MODE === 'LIVE')
    { fetchAJWTToken() }
  }

  // Update cookie state on mount and periodically as cookies expired
  useEffect(() => {
    // Init check
    updateCookieContextState()

    // Routinely update
    const cookieCheck = setInterval(() => updateCookieContextState(), 500)
    return () => clearInterval(cookieCheck)
  }, [])

  // Periodically check AJWT cookie availability
  useEffect(() => {
    const helperFunc = () => {
      // Pulling from Cookie Storage
      const sjwtCookie = getCookie('sjwt')
      const ajwtCookie = getCookie('ajwt')
      // Perform availability check && retrieval
      if (!ajwtCookie || shouldRefreshAjwt(ajwtCookie)) {
        ajwtTokenRefresh(sjwtCookie)
      }
      // Mirror State
      updateCookieContextState()
    }

    // Init
    helperFunc()

    // Interval
    const dataInterval = setInterval(() => helperFunc(), 1000) // 1 second(s)
    return () => { clearInterval(dataInterval) }
  }, [])

  // Periodically check SJWT cookie availability
  useEffect(() => {
    // Actual func
    const helperFunc = () => {
      // Pulling from Cookie Storage
      const sjwtCookie = getCookie('sjwt')
      // Determining availability && clearing if otherwise
      !sjwtCookie && clearAllCookies()
      // Mirroring state
      updateCookieContextState()
    }

    // Init
    helperFunc()

    // Interval
    const dataInterval = setInterval(() => helperFunc(), 1000)
    return () => { clearInterval(dataInterval) }
  }, [])
}
