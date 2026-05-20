// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

// All subscription tier SVGs
import PassBadgeSVG from '../../assets/svgs/pass-badge.svg?react'

const AccessSelectorContainer = styled.div`
  position: relative;
  height: 35px;
  width: 100%;
  margin: 15px auto;

  ${props => props.sx}
`

const AccessSelectorWarning = styled.div`
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.35;
  color: ${props => props.theme._p_red};
`

const AccessSelectorWarningNote = styled.div`
  color: ${props => props.theme.textino};
  opacity: 0.3;
`

const AccessSliderTrack = styled.div`
  position: absolute;
  inset: 0;
  height: 35px;
  display: grid;
  grid-template-columns: repeat(${props => props.$count}, 1fr);
  overflow: hidden;
  border: 1px solid ${props => props.theme.textino + '28'};
  border-radius: 10px;
  background: ${props => props.theme.deepSpaceBay};
`

const AccessSliderThumb = styled.div`
  position: absolute;
  top: -5px;
  height: 45px;
  width: 7px;
  border-radius: 999px;
  background: ${props => props.theme.textino};
  transform: translateX(-50%);
  box-shadow: 0 0 0 2px ${props => props.theme.deepSpaceBay}, 0 6px 14px rgba(0, 0, 0, 0.28);
  pointer-events: none;
`

const AccessSliderSegment = styled.div`
  min-width: 0;
  height: 100%;
  border-right: 1px solid ${props => props.theme.textino + '20'};
  background: ${props => props.$restricted ? props.theme.ashBay + '80' : props.theme.atmosphericBay};
  color: ${props => props.$restricted ? props.theme.textino + '66' : props.theme.textino};
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  svg {
    height: 16px;
    width: 16px;
  }

  &:last-child {
    border-right: none;
  }
`

const ACCESS_PASS_LEVELS = [
  { label: 'Standard Pass', title: 'Standard and above', colorKey: '_p_green' },
  { label: 'Premium Pass', title: 'Premium and above', colorKey: '_p_blue' },
  { label: 'Pro Pass', title: 'Pro and above', colorKey: '_p_red' },
  { label: 'Pro Pass High', title: 'Pro High and above', colorKey: '_p_yellow' },
  { label: 'Pro Pass Max', title: 'Pro Max and above', colorKey: '_p_purple' },
  { label: 'Pro Pass Beyond', title: 'Pro Beyond only', color: '#FFFFFF' }
]

const clampTier = (tier, maxTier = ACCESS_PASS_LEVELS.length - 1) =>
  Math.max(0, Math.min(maxTier, Number.isFinite(Number(tier)) ? Number(tier) : 0))

export default
function AccessSelector ({
  accessLevel,
  restrictedLevel,
  stateMirror,
  sx,
  displayIcons = false
}) {
  const theme = useContext(ThemeContext)

  const accessOptions = ACCESS_PASS_LEVELS.map(option => ({
    ...option,
    color: option.color || (option.colorKey ? theme[option.colorKey] : theme.textino)
  }))
  const maxTier = accessOptions.length - 1
  const selectedTier = clampTier(accessLevel, maxTier)
  const allowedTier = clampTier(restrictedLevel, maxTier)
  const isRestrictionAboveAccess = selectedTier > allowedTier
  const percentForTier = tier => accessOptions.length === 0 ? 0 : (tier / accessOptions.length) * 100
  const selectTier = tier => {
    const nextTier = clampTier(tier, maxTier)
    stateMirror(nextTier)
  }
  const requiredPassLabel = selectedTier >= maxTier
    ? accessOptions[selectedTier]?.label
    : `${accessOptions[selectedTier]?.label} and Above`
  const setAccessFromPointer = (clientX, rect) => {
    const relativeX = Math.max(0, Math.min(rect.width, clientX - rect.left))
    const nextTier = Math.floor((relativeX / rect.width) * accessOptions.length)
    selectTier(nextTier)
  }
  const handleSliderPointerDown = (event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setAccessFromPointer(event.clientX, rect)

    const handlePointerMove = moveEvent => setAccessFromPointer(moveEvent.clientX, rect)
    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
  }

  return (<>
    <AccessSelectorContainer sx={sx} onPointerDown={handleSliderPointerDown}>
      <AccessSliderTrack $count={accessOptions.length}>
        {accessOptions.map((option, tierIdx) => {
          const isRestricted = tierIdx < selectedTier

          return (
            <AccessSliderSegment
              key={`tier-access-sel=${tierIdx}`}
              $restricted={isRestricted}
              title={`${option.label} ${isRestricted ? 'is not invited' : 'is invited'}`}
              onClick={() => selectTier(tierIdx)}
            >
              {displayIcons && (
                <PassBadgeSVG style={{ fill: isRestricted ? theme.textino + '55' : option.color }}/>
              )}
            </AccessSliderSegment>
          )
        })}
      </AccessSliderTrack>
      <AccessSliderThumb style={{ left: `${percentForTier(selectedTier)}%` }}/>
    </AccessSelectorContainer>
    {isRestrictionAboveAccess && (
      <AccessSelectorWarning>
        <div>Requires {requiredPassLabel}.</div>
        <AccessSelectorWarningNote>
          Note: You must attain higher passes in order to restrict against lower ones.
        </AccessSelectorWarningNote>
      </AccessSelectorWarning>
    )}
  </>)
}

AccessSelector.displayName = 'Access Selector'
AccessSelector.propTypes = {
  stateMirror: PropTypes.func,
  accessLevel: PropTypes.number,
  restrictedLevel: PropTypes.number,
  displayIcons: PropTypes.bool,
  sx: PropTypes.object
}
AccessSelector.defaultProps = {
  stateMirror: () => {},
  accessLevel: 0,
  restrictedLevel: 0,
  sx: {}
}
