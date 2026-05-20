// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import Long from 'long'

/** Matches `status.balances.watchSeconds` on User (mdbin). */
export const WATCH_QUALITY_KEYS = [
  '480p_60fps', '480p_120fps', '720p_60fps', '720p_120fps',
  '1080p_60fps', '1080p_120fps', '1440p_60fps', '1440p_120fps',
  '2160p_60fps', '2160p_120fps'
]

/**
 * Upper bound for a single quality bucket (MDB seed uses Number.MAX_SAFE_INTEGER).
 * Values above this are dropped as corrupt (wrong unit / Long parse / bad write).
 */
const MAX_STORED_WATCH_SECONDS_PER_KEY = Number.MAX_SAFE_INTEGER

/** Display ladder uses bigint so seeded MAX_SAFE_INTEGER totals stay accurate. */
const SECONDS_PER_MINUTE_BI = 60n
const SECONDS_PER_HOUR_BI = 3600n
const SECONDS_PER_DAY_BI = 86400n
const SECONDS_PER_MONTH_BI = SECONDS_PER_DAY_BI * 30n
const SECONDS_PER_YEAR_BI = SECONDS_PER_DAY_BI * 365n

/** Above this many watch-years, show a friendly cap instead of a huge number. */
const MAX_DISPLAY_WATCH_YEARS = 100
const MAX_DISPLAY_WATCH_SECONDS_BI = SECONDS_PER_YEAR_BI * BigInt(MAX_DISPLAY_WATCH_YEARS)

const watchDisplayMaxCap = () => ({ valueLabel: 'MAX', unitSuffix: null })

const toWatchSecondsBigInt = (totalSec) => {
  if (typeof totalSec === 'bigint') return totalSec
  const n = Number(totalSec)
  if (!Number.isFinite(n) || n <= 0) return 0n
  return BigInt(Math.floor(n))
}

const bigDivToNumber = (numerator, denominator) => {
  if (denominator <= 0n) return 0
  const whole = numerator / denominator
  const rem = numerator % denominator
  return Number(whole) + Number(rem) / Number(denominator)
}

/**
 * Coerce API/socket balance to a finite non-negative number.
 * Handles BSON-style Long `{ low, high, unsigned }` from some transports.
 */
export function coalesceWatchBalanceValue (val) {
  if (val == null) return 0
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val === 'string') {
    const n = Number(val)
    return Number.isFinite(n) ? n : 0
  }
  if (typeof val === 'object' && val != null && typeof val.$numberLong === 'string') {
    const n = Number(val.$numberLong)
    return Number.isFinite(n) ? n : 0
  }
  if (typeof val === 'object' && val != null && typeof val.low === 'number' && typeof val.high === 'number') {
    try {
      const n = new Long(val.low, val.high, Boolean(val.unsigned)).toNumber()
      return Number.isFinite(n) ? n : 0
    } catch {
      return 0
    }
  }
  return 0
}

/**
 * Returns a plain object with only known quality keys and numeric values.
 * Drops values above the stored max (likely snowflake / epoch / unit bugs).
 */
export function sanitizeWatchSecondsFromDoc (raw) {
  if (!raw || typeof raw !== 'object') return {}
  const out = {}
  for (const k of WATCH_QUALITY_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue
    const n = coalesceWatchBalanceValue(raw[k])
    if (!Number.isFinite(n) || n < 0) continue
    if (n > MAX_STORED_WATCH_SECONDS_PER_KEY) continue
    out[k] = n
  }
  return out
}

/** Pill buckets: SD=480, HD=720+1080 (FHD), QHD=1440 only, 4K=2160. */
export const WATCH_TIER_GROUPS = [
  { label: 'sd', keys: ['480p_60fps', '480p_120fps'] },
  { label: 'hd', keys: ['720p_60fps', '720p_120fps', '1080p_60fps', '1080p_120fps'] },
  { label: 'qhd', keys: ['1440p_60fps', '1440p_120fps'] },
  { label: '4k', keys: ['2160p_60fps', '2160p_120fps'] }
]

const sumWatchSecondsBigIntForKeys = (watchSeconds, keys) => {
  let total = 0n
  for (const key of keys) {
    const n = Number(watchSeconds?.[key])
    if (!Number.isFinite(n) || n < 0) continue
    total += BigInt(Math.floor(n))
  }
  return total
}

export const sumWatchSecondsForKeys = (watchSeconds, keys) => {
  const total = sumWatchSecondsBigIntForKeys(watchSeconds, keys)
  if (total <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(total)
  return Number.MAX_SAFE_INTEGER
}

export const totalWatchSecondsBigIntAcrossTiers = (watchSeconds) =>
  WATCH_TIER_GROUPS.reduce(
    (acc, g) => acc + sumWatchSecondsBigIntForKeys(watchSeconds, g.keys),
    0n
  )

export const totalWatchSecondsAcrossTiers = (watchSeconds) => {
  const total = totalWatchSecondsBigIntAcrossTiers(watchSeconds)
  if (total <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(total)
  return Number.MAX_SAFE_INTEGER
}

export const formatWatchAmount = (value) => {
  if (!Number.isFinite(value) || value < 0) return '0'
  if (value >= 100) return String(Math.round(value))
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

/**
 * Display units from a second total (scoped to one tier band or all).
 * Over 100 watch-years: { valueLabel: 'MAX', unitSuffix: null }.
 * Otherwise: wy, wmo, wd, wh, wm (minutes), ws.
 */
export const computeWatchDisplayFromSeconds = (totalSec) => {
  const secBig = toWatchSecondsBigInt(totalSec)
  if (secBig <= 0n) {
    return { valueLabel: '0', unitSuffix: 'ws' }
  }

  if (secBig > MAX_DISPLAY_WATCH_SECONDS_BI) {
    return watchDisplayMaxCap()
  }

  if (secBig >= SECONDS_PER_YEAR_BI) {
    return {
      valueLabel: formatWatchAmount(bigDivToNumber(secBig, SECONDS_PER_YEAR_BI)),
      unitSuffix: 'wy'
    }
  }
  if (secBig >= SECONDS_PER_MONTH_BI) {
    return {
      valueLabel: formatWatchAmount(bigDivToNumber(secBig, SECONDS_PER_MONTH_BI)),
      unitSuffix: 'wmo'
    }
  }
  if (secBig >= SECONDS_PER_DAY_BI) {
    return {
      valueLabel: formatWatchAmount(bigDivToNumber(secBig, SECONDS_PER_DAY_BI)),
      unitSuffix: 'wd'
    }
  }
  if (secBig >= SECONDS_PER_HOUR_BI) {
    return {
      valueLabel: formatWatchAmount(bigDivToNumber(secBig, SECONDS_PER_HOUR_BI)),
      unitSuffix: 'wh'
    }
  }
  if (secBig >= SECONDS_PER_MINUTE_BI) {
    return {
      valueLabel: formatWatchAmount(bigDivToNumber(secBig, SECONDS_PER_MINUTE_BI)),
      unitSuffix: 'wm'
    }
  }

  return { valueLabel: String(secBig), unitSuffix: 'ws' }
}

/** All qualities: total seconds across tier buckets. */
export const computeWatchDisplay = (watchSeconds) => {
  const ws = watchSeconds && typeof watchSeconds === 'object' ? watchSeconds : {}
  const totalSec = totalWatchSecondsBigIntAcrossTiers(ws)
  return computeWatchDisplayFromSeconds(totalSec)
}
