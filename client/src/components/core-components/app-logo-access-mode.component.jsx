// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import AppLogoEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'
import { getRuntimeMode } from '../../scripts/buildServiceUrl.js'

const LogoStack = styled.span`
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 4px;
  line-height: 1;
  ${props => props?.sx}
`

const AccessModeRail = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
`

const AccessModeDivider = styled.span`
  display: inline-block;
  width: 1px;
  height: ${props => Math.max(12, Math.round(props.$height * 0.86))}px;
  background-color: ${props => props.theme._p_blue};
`

const AccessModeGlyphs = styled.span`
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: ${props => props.theme._p_blue};
  font-size: ${props => props.$fontSize}px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 0.9;
  text-transform: uppercase;
  white-space: nowrap;
`

export default
function AppLogoAccessMode ({
  height,
  fill,
  labelFontSize,
  sx
}) {
  const theme = useContext(ThemeContext)
  const isGmIslandMode = getRuntimeMode() === 'private'

  return (
    <LogoStack sx={sx}>
      <AppLogoEmblem style={{ height, width: 'auto', fill: fill || theme.textino }}/>
      {isGmIslandMode && (
        <AccessModeRail>
          <AccessModeDivider $height={height} theme={theme}/>
          <AccessModeGlyphs $fontSize={labelFontSize} theme={theme} aria-hidden>
            <span>G</span>
            <span>M</span>
          </AccessModeGlyphs>
        </AccessModeRail>
      )}
    </LogoStack>
  )
}

AppLogoAccessMode.propTypes = {
  height: PropTypes.number,
  fill: PropTypes.string,
  labelFontSize: PropTypes.number,
  sx: PropTypes.object
}

AppLogoAccessMode.defaultProps = {
  height: 22,
  fill: undefined,
  labelFontSize: 8,
  sx: {}
}
