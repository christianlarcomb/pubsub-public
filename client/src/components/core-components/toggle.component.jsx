// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Toggle
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useState } from 'react'
import styled from 'styled-components'
import PropTypes from 'prop-types'

const ToggleContainer = styled.div`
  height: 26px;
  width: 42px;
  padding: 3px;
  box-sizing: border-box;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 999px;
  background-color: ${props => props.theme.deepSpaceBay};
  position: relative;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;

  ${props => props.sx}
`

const ToggleIndicator = styled.div`
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: ${props => props.$toggled ? 'calc(44% - 3px)' : '3px'};
  width: 56%;
  border-radius: 999px;
  background-color: ${props => props.$toggled ? props.theme._p_green : props.theme.ashBay};
  transition: left 160ms ease, background-color 120ms ease;
`

export default
function Toggle (props) {
  const [isToggled, setToggled] = useState(props.initState)

  return (
    <ToggleContainer
      role='switch'
      aria-checked={isToggled}
      tabIndex={0}
      $toggled={isToggled}
      sx={props.sx}
      onClick={() => {
        setToggled(!isToggled)
        props?.stateMirror(!isToggled)
      }}
      onKeyDown={event => {
        if (!['Enter', ' '].includes(event.key)) return
        event.preventDefault()
        setToggled(!isToggled)
        props?.stateMirror(!isToggled)
      }}
    >
      <ToggleIndicator $toggled={isToggled}/>
    </ToggleContainer>
  )
}

Toggle.displayName = 'Toggle'
Toggle.propTypes = {
  initState: PropTypes.bool,
  stateMirror: PropTypes.func,
  sx: PropTypes.object
}
Toggle.defaultProps = {
  initState: false,
  stateMirror: () => {},
  sx: {}
}
