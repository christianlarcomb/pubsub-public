// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { useEffect, useRef } from 'react'
import axios from 'axios'
import { LogErr, LogDebug } from '../../_ps_modules_/LogMessage_t.js'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'

const CORE_ALL_NODE_HEALTHCHECK_ADDR = buildApiUrl('core', '/api/v1/core/healthcheck/all')

/**
 * Description:
 * - Makes sure API is in good enough condition to continue processing requests
 */
export default
function HeartbeatManager (setNetReady) {
  const isReadyRef = useRef(false)

  const performAPICall = async () => {
    try {
      const res = await axios.get(CORE_ALL_NODE_HEALTHCHECK_ADDR)
      const payload = res?.data?.['PubSub Response']?.payload || {}
      const status = payload.status || 'UNKNOWN'

      const isReady = status === 'READY'
      isReadyRef.current = isReady

      if (isReady) {
        // LogInfo('NetworkHealthManager.js', 'API reported READY status!')
        setNetReady(true)
      } else {
        LogDebug('Client', 'NetworkHealthManager.js', 'API reported non-ready status!', payload)
        setNetReady(false)
      }
    } catch (err) {
      isReadyRef.current = false
      LogErr('Client', 'NetworkHealthManager.js', 'Something went wrong checkin health of our API!', err)
      setNetReady(false)
    }
  }

  // Infinite Node Health Ping Periodic
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE !== 'LIVE') return

    let isCancelled = false
    let timeout = null

    const tick = async () => {
      await performAPICall()
      if (isCancelled) return

      // 3s when down, 45s when previously up
      const delayMs = isReadyRef.current ? 45_000 : 3_000
      timeout = setTimeout(tick, delayMs)
    }

    // Init call (then schedule next based on status)
    tick()

    return () => {
      isCancelled = true
      if (timeout) clearTimeout(timeout)
    }
  }, [])
}
