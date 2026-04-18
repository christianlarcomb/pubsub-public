// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import Button from '../../components/core-components/button.component.jsx'
import Toggle from '../../components/core-components/toggle.component.jsx'

import InfoSVG from '../../assets/svgs/info.svg?react'
const ToggleCardContainer = styled.div`
  height: 52px;
  border-color: ${props => props.borderColor};
  background-color: ${props => props.backgroundColor};
  margin-bottom: 10px;
  border-style: solid;
  border-width: 1px;
  padding: 0 15px;
  display: flex;
  align-items: center;

  /* disabled state visuals */
  opacity: ${props => (props.$disabled ? 0.45 : 1)};
  filter: ${props => (props.$disabled ? 'grayscale(1)' : 'none')};
  cursor: ${props => (props.$disabled ? 'default' : 'inherit')};

  & > div {
    font-size: 14px;
  }
`

export default function ToggleCard (props) {
  const { disabled, text, info, initState, stateMirror } = props
  const theme = useContext(ThemeContext)

  return (
    <ToggleCardContainer
      borderColor={theme.ashBay}
      backgroundColor={theme.atmosphericBay}
      color={theme?.textino}
      $disabled={!!disabled}
      aria-disabled={disabled ? 'true' : undefined}
    >
      <div style={{ marginRight: 'auto' }}>{text}</div>

      {info && (
        <Button
          tooltipContents={<>{info}</>}
          contents={<InfoSVG style={{ fill: theme?.textino }} />}
          sx={{
            marginLeft: '10px',
            '& > button': {
              height: 30,
              width: 30,
              borderRadius: '100%',
              borderStyle: 'none',
              backgroundColor: theme?.atmosphericBay
            }
          }}
        />
      )}

      {/* Toggle wrapper blocks pointer events when disabled so it can't be moved */}
      <div
        style={{
          marginLeft: 6,
          pointerEvents: disabled ? 'none' : 'auto',
          cursor: disabled ? 'not-allowed' : 'inherit'
        }}
      >
        <Toggle
          stateMirror={disabled ? () => {} : (state => stateMirror?.(state))}
          initState={initState}
          sx={{
            '& > div': {
              height: '28px !important',
              backgroundColor: theme.deepSpaceBay + ' !important',
              borderColor: theme.deepSpaceBay + ' !important',
              borderRadius: '0 !important',
              width: '42px !important',
              '& > div': {
                borderRadius: '0 !important'
              }
            }
          }}
        />
      </div>
    </ToggleCardContainer>
  )
}

ToggleCard.propTypes = {
  info: PropTypes.string,
  initState: PropTypes.bool,
  stateMirror: PropTypes.func,
  text: PropTypes.string,
  disabled: PropTypes.bool
}

ToggleCard.defaultProps = {
  stateMirror: () => {},
  initState: false,
  text: 'Demo text...',
  tooltip: 'Demo info...',
  disabled: false
}
