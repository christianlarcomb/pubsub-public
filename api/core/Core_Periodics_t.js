// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import PeriodicsScheduler_t from './ps_modules/PeriodicsScheduler_t.js'
import axios from 'axios'
import { LogWarn } from './ps_modules/LogMessage_t.js'

const __filename = 'Core_Periodics_t.js'

// Run dependency health checks periodically (avoid 1hz spam; this is just a safety alarm)
const HEALTH_SWEEP_CRON = '*/10 * * * * *' // every 10 seconds
const MFA_CACHE_SWEEP_CRON = '* * * * * *' // every second

function buildHealthcheckEndpoints() {
  const {
    API_META_VERSION,
    API_STREAM_ADDR, API_STREAM_PORT,
    API_MDBIN_ADDR, API_MDBIN_PORT,
    API_CRYPTO_ADDR, API_CRYPTO_PORT,
    API_PAYIN_ADDR, API_PAYIN_PORT,
    API_CDNIN_ADDR, API_CDNIN_PORT,
    API_SESSION_ADDR, API_SESSION_PORT,
    API_CHAT_ADDR, API_CHAT_PORT
  } = process.env

  return {
    stream:  `http://${API_STREAM_ADDR}:${API_STREAM_PORT}/api/${API_META_VERSION}/stream/healthcheck/`,
    mdbin:   `http://${API_MDBIN_ADDR}:${API_MDBIN_PORT}/api/${API_META_VERSION}/mdbin/healthcheck/`,
    crypto:  `http://${API_CRYPTO_ADDR}:${API_CRYPTO_PORT}/api/${API_META_VERSION}/crypto/healthcheck/`,
    payin:   `http://${API_PAYIN_ADDR}:${API_PAYIN_PORT}/api/${API_META_VERSION}/payin/healthcheck/`,
    cdnin:   `http://${API_CDNIN_ADDR}:${API_CDNIN_PORT}/api/${API_META_VERSION}/cdnin/healthcheck/`,
    session: `http://${API_SESSION_ADDR}:${API_SESSION_PORT}/api/${API_META_VERSION}/session/healthcheck/`,
    chat:    `http://${API_CHAT_ADDR}:${API_CHAT_PORT}/api/${API_META_VERSION}/chat/healthcheck/`
  }
}

export default
class Core_Periodics_t extends PeriodicsScheduler_t {
  constructor(CONFIGURATION) {
    super(CONFIGURATION)
    this._lastUnhealthySignature = '' // change-detection so WARN does not spam
  }

  initialize() {
    this.registerPeriodic({ cronTime: HEALTH_SWEEP_CRON, onTick: this.healthSweepAndWarn.bind(this) })
    this.registerPeriodic({ cronTime: MFA_CACHE_SWEEP_CRON, onTick: this.cleanupExpiredMfaCache.bind(this) })
  }

  async healthSweepAndWarn() {
    const endpoints = buildHealthcheckEndpoints()
    const headers = { 'ms-secure-key': process.env.API_MS_SECURE_KEY }

    const nodeEntries = Object.entries(endpoints)
    const unhealthy = []

    // Probe nodes concurrently; keep timeouts short so cron doesn't stack.
    const settled = await Promise.allSettled(
      nodeEntries.map(([name, url]) =>
        axios.get(url, { headers, timeout: 2500 }).then(res => ({ name, url, res }))
      )
    )

    for (let i = 0; i < settled.length; i++) {
      const [name, url] = nodeEntries[i]
      const result = settled[i]

      if (result.status === 'fulfilled') {
        const payload = result?.value?.res?.data?.['PubSub Response']?.payload || {}
        const nodeStatus = payload.status || 'UNKNOWN'
        if (nodeStatus !== 'READY') {
          unhealthy.push({ node: name, status: nodeStatus, url, payload })
        }
      } else {
        unhealthy.push({ node: name, status: 'UNREACHABLE', url, error: result.reason?.message || String(result.reason) })
      }
    }

    // Core self-check: AICS must exist ONLY in Playwright mode.
    const inPlaywrightMode = process.env.API_PLAYWRIGHT_MODE === 'true'
    const isCoreHydrated = (this?.appConfig?.storage?.AppInviteCodeSets?.length || 0) > 0
    if (inPlaywrightMode && !isCoreHydrated) {
      unhealthy.push({ node: 'core', status: 'DEGRADED', reason: 'Missing AppInviteCodeSets in Playwright mode.' })
    }

    const unhealthyNodes = unhealthy.map(x => x.node).sort()
    const signature = unhealthyNodes.join(',')

    // Transition: healthy -> degraded (or changed set of unhealthy nodes)
    if (signature && signature !== this._lastUnhealthySignature) {
      LogWarn(this.appConfig?.meta?.name, __filename, 'Dependency health degraded.', { unhealthy })
      this._lastUnhealthySignature = signature
      return
    }

    // Transition: degraded -> healthy
    if (!signature && this._lastUnhealthySignature) {
      LogWarn(this.appConfig?.meta?.name, __filename, 'Dependency health recovered.', { previouslyUnhealthy: this._lastUnhealthySignature?.split(',') })
      this._lastUnhealthySignature = ''
      return
    }

    // No change -> no log (avoid spam)
  }

  cleanupExpiredMfaCache() {
    const cache = this?.appConfig?.cache || {}
    const pending = cache.UserLoginPendingMFA || {}
    const pendingDeviceLimit = cache.UserLoginPendingDeviceLimit || {}
    const emailOtp = cache.TwoFactorEmailVerifyRequests || {}

    const nowMs = Date.now()
    const nowSec = Math.floor(nowMs / 1000)
    const pendingTtlMs = 10 * 60 * 1000

    for (const [challengeId, entry] of Object.entries(pending)) {
      const expired = (nowMs - (entry?.issuedAtEpoch || 0)) > pendingTtlMs
      if (expired) {
        delete pending[challengeId]
        delete emailOtp[challengeId]
      }
    }

    for (const [challengeId, entry] of Object.entries(pendingDeviceLimit)) {
      const expired = (nowMs - (entry?.issuedAtEpoch || 0)) > pendingTtlMs
      if (expired) {
        delete pendingDeviceLimit[challengeId]
      }
    }

    for (const [challengeId, entry] of Object.entries(emailOtp)) {
      const expired = !entry || (entry.expiresAt || 0) < nowSec
      if (expired) {
        delete emailOtp[challengeId]
      }
    }
  }
}


