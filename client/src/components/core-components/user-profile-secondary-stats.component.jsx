// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'
import StarBits from '../fun-components/star-bits.component.jsx'
import {
  WATCH_TIER_GROUPS,
  computeWatchDisplay,
  computeWatchDisplayFromSeconds,
  sanitizeWatchSecondsFromDoc,
  sumWatchSecondsForKeys
} from '../../scripts/watchSecondsBalances.js'

const pickSocialCount = values =>
  values
    .map(value => Number(value))
    .find(value => Number.isFinite(value) && value >= 0) || 0

export function resolveSocialCountsFromUserState ({
  followers,
  following,
  social,
  relationships,
  profile
} = {}) {
  const fc = pickSocialCount([
    followers,
    social?.followers,
    relationships?.followers,
    profile?.followers
  ])
  const fg = pickSocialCount([
    following,
    social?.following,
    relationships?.following,
    profile?.following
  ])
  return {
    followersFormatted: fc.toLocaleString(),
    followingFormatted: fg.toLocaleString()
  }
}

/** One height for social row and bits/watch cells (user menu + mobile home). */
const SECONDARY_STATS_ROW_HEIGHT_PX = 58

const SocialRow = styled.div`
  display: flex;
  align-items: stretch;
  justify-content: center;
  height: ${SECONDARY_STATS_ROW_HEIGHT_PX}px;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 20px;
  background-color: ${props => props.theme.deepSpaceBay};
  box-sizing: border-box;
  overflow: hidden;
`

const SocialStat = styled.div`
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 4px;
  padding: 8px 6px;
  box-sizing: border-box;

  & > span:nth-child(1) {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    font-weight: 650;
    line-height: 1;
    max-width: 100%;
    white-space: nowrap;
  }

  & > span:nth-child(2) {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    line-height: 1;
    opacity: 0.45;
  }
`

const SocialDivider = styled.div`
  flex: 0 0 1px;
  width: 1px;
  align-self: stretch;
  background-color: ${props => props.theme.atmosphericBay};
`

const BalanceGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: ${SECONDARY_STATS_ROW_HEIGHT_PX}px;
  gap: 3px;
  align-items: stretch;
  box-sizing: border-box;
`

const BitInfo = styled.div`
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  background-color: ${props => props.theme.deepSpaceBay};
  border: 1px solid ${props => props.theme.atmosphericBay};
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 13px;
  gap: 4px;
  overflow: hidden;
  border-radius: 20px;
`

const TierPill = styled.div`
  border-radius: 4px;
  padding: 2px 4px;
  font-size: 8px;
  line-height: 1.1;
  transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease, outline 0.15s ease;
  outline-offset: 1px;

  ${props => props.$active ? `
    opacity: 1;
    background-color: ${props.theme.liteSpaceBay};
    color: ${props.theme.textino};
  ` : `
    opacity: 0.32;
    background-color: ${props.theme.atmosphericBay};
    color: ${props.theme.textino};
  `}

  ${props => props.$clickable ? 'cursor: pointer;' : 'cursor: default;'}
  ${props => props.$selected ? `outline: 1px solid ${props.theme.textino};` : ''}
`

const WatchTimeInfo = styled.div`
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  background-color: ${props => props.theme.deepSpaceBay};
  border: 1px solid ${props => props.theme.atmosphericBay};
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  font-size: 13px;
  gap: 2px;
  overflow: hidden;
  border-radius: 20px;

  & > div:nth-child(1) {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 3px;
    font-size: 12px;
  }
`

export function UserProfileSocialRow ({ followersFormatted, followingFormatted }) {
  const theme = useContext(ThemeContext)
  return (
    <SocialRow theme={theme}>
      <SocialStat>
        <span>{followersFormatted}</span>
        <span>Followers</span>
      </SocialStat>
      <SocialDivider theme={theme}/>
      <SocialStat>
        <span>{followingFormatted}</span>
        <span>Following</span>
      </SocialStat>
    </SocialRow>
  )
}

UserProfileSocialRow.propTypes = {
  followersFormatted: PropTypes.string.isRequired,
  followingFormatted: PropTypes.string.isRequired
}

export function UserProfileBitsWatchRow ({ bits, watchSeconds }) {
  const theme = useContext(ThemeContext)

  const formattedBitCount = Number.isFinite(Number(bits)) && Number(bits) >= 0
    ? Number(bits).toLocaleString()
    : 'Unavailable'

  const watchSummary = useMemo(() => {
    if (watchSeconds == null) {
      return {
        watchDisplay: { valueLabel: '…', unitSuffix: null },
        ws: null,
        tiers: WATCH_TIER_GROUPS.map(g => ({
          label: g.label,
          seconds: 0,
          active: false
        }))
      }
    }
    const ws = sanitizeWatchSecondsFromDoc(watchSeconds)
    const tiers = WATCH_TIER_GROUPS.map(g => {
      const seconds = sumWatchSecondsForKeys(ws, g.keys)
      return { label: g.label, seconds, active: seconds > 0 }
    })
    return {
      watchDisplay: computeWatchDisplay(ws),
      ws,
      tiers
    }
  }, [watchSeconds])

  const [selectedWatchTierLabel, setSelectedWatchTierLabel] = useState(null)

  useEffect(() => {
    setSelectedWatchTierLabel(null)
  }, [watchSeconds])

  const watchDisplayShown = useMemo(() => {
    if (watchSeconds == null || !selectedWatchTierLabel || !watchSummary.ws) {
      return watchSummary.watchDisplay
    }
    const g = WATCH_TIER_GROUPS.find(x => x.label === selectedWatchTierLabel)
    if (!g) return watchSummary.watchDisplay
    const sec = sumWatchSecondsForKeys(watchSummary.ws, g.keys)
    return computeWatchDisplayFromSeconds(sec)
  }, [watchSeconds, watchSummary, selectedWatchTierLabel])

  const handleTierPillActivate = (tier, e) => {
    e.stopPropagation()
    if (!tier.active) return
    setSelectedWatchTierLabel(prev => (prev === tier.label ? null : tier.label))
  }

  const handleTierPillKeyDown = (tier, e) => {
    if (!tier.active) return
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    e.stopPropagation()
    setSelectedWatchTierLabel(prev => (prev === tier.label ? null : tier.label))
  }

  return (
    <BalanceGrid>
      <BitInfo theme={theme}>
        <StarBits size='18px' sx={{ margin: '0 3px' }} animation='spin'/>
        <span>{formattedBitCount}</span>
        <div style={{ opacity: 0.3 }}>bits</div>
      </BitInfo>
      <WatchTimeInfo theme={theme}>
        <div>
          <span>{watchDisplayShown.valueLabel}</span>
          {watchDisplayShown.unitSuffix != null && (
            <span style={{ opacity: 0.3, fontSize: '10px' }}>{watchDisplayShown.unitSuffix}</span>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 3 }}>
          {watchSummary.tiers.map(t => (
            <TierPill
              key={t.label}
              theme={theme}
              $active={t.active}
              $clickable={t.active}
              $selected={selectedWatchTierLabel === t.label}
              role={t.active ? 'button' : undefined}
              tabIndex={t.active ? 0 : undefined}
              aria-pressed={t.active ? (selectedWatchTierLabel === t.label ? 'true' : 'false') : undefined}
              title={t.active ? 'Show time for this tier; click again for total across all tiers' : undefined}
              onClick={e => handleTierPillActivate(t, e)}
              onKeyDown={e => handleTierPillKeyDown(t, e)}
            >
              {t.label}
            </TierPill>
          ))}
        </div>
      </WatchTimeInfo>
    </BalanceGrid>
  )
}

UserProfileBitsWatchRow.propTypes = {
  bits: PropTypes.number,
  watchSeconds: PropTypes.object
}

UserProfileBitsWatchRow.defaultProps = {
  watchSeconds: null
}
