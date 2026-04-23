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

// justify-nav: ${props => props.toggled ? "flex-end" : "flex-start"};

const ToggleContainer = styled.div`
  ${props => props.sx}
`

const ToggleWrapper = styled.div`
  
  display:  flex;
  position: relative !important;
  
  opacity: 100% !important;
  
  height:     ${props => props.height}px    !important;
  min-height: ${props => props.minHeight}px !important;
  max-height: ${props => props.maxHeight}px !important;
  
  width:      ${props => props.width}px    !important;
  min-width:  ${props => props.minWidth}px !important;
  max-width:  ${props => props.maxWidth}px !important;
  
  background-color: ${props => props.backgroundColor} !important;
  border-color:     ${props => props.borderColor}    !important;
  
  border-width:  ${props => props.borderWidth}px  !important;
  border-style:  ${props => props.borderStyle}    !important;
  border-radius: ${props => props.borderRadius}px !important;
  
  margin: ${props => props.margin} !important;
  
  &:hover {
    cursor: pointer;
  }
`

const ToggleIndicator = styled.div`
  
  /* Displays and Hides Notification Panel */
  transition: all 0.1s ease;
  
  height: auto;
  
  background-color: ${props => props.toggled ? props.toggledColor : props.untoggledColor};
  width: 50%;
  
  border-radius: 5px;
  margin: 3px 3px 3px ${props => props.toggled ? '40%' : '3px'};
`

export default
function Toggle (props) {
  const [isToggled, setToggled] = useState(props.initState)

  return (
    <ToggleContainer sx={props.sx}>
      <ToggleWrapper
        onClick={() => {
          setToggled(!isToggled)
          props?.stateMirror(!isToggled)
        }}
        backgroundColor={props.backgroundColor}
        borderColor ={props.borderColor}

        borderStyle ={props.borderStyle}
        borderWidth ={props.borderWidth}
        borderRadius={props.borderRadius}

        width ={props.width}
        maxWidth ={props.maxWidth}
        minWidth ={props.minWidth}

        height ={props.height}
        maxHeight ={props.maxHeight}
        minHeight ={props.minHeight}

        margin ={props.margin}
        padding ={props.padding}

        toggledColor={props.toggledColor}
        untoggledColor={props.untoggledColor}

        toggled={isToggled}
      >
        <ToggleIndicator
          toggledColor={props.toggledColor}
          untoggledColor={props.untoggledColor}

          toggled={isToggled}
        />
      </ToggleWrapper>
    </ToggleContainer>
  )
}

Toggle.displayName = 'Toggle'
Toggle.propTypes = {
  initState: PropTypes.bool,
  stateMirror: PropTypes.func,
  toggled: PropTypes.bool,
  backgroundColor: PropTypes.string,
  borderColor: PropTypes.string,
  borderStyle: PropTypes.string,
  borderWidth: PropTypes.number,
  borderRadius: PropTypes.number,
  width: PropTypes.number,
  maxWidth: PropTypes.number,
  minWidth: PropTypes.number,
  height: PropTypes.number,
  maxHeight: PropTypes.number,
  minHeight: PropTypes.number,
  margin: PropTypes.number,
  padding: PropTypes.number,
  toggledColor: PropTypes.string,
  untoggledColor: PropTypes.string,
  sx: PropTypes.object
}
Toggle.defaultProps = {
  initState: false,
  stateMirror: () => {},

  enabled: true,
  toggled: false,

  backgroundColor: '#000000',
  borderColor: '#ffffff',

  toggledColor: '#49a34f',
  untoggledColor: '#1d1d1d',

  borderStyle: 'solid',
  borderWidth: 1.5,
  borderRadius: 8,

  width: 35,
  maxWidth: undefined,
  minWidth: undefined,

  height: 45,
  maxHeight: undefined,
  minHeight: undefined,

  margin: '1px 0 1px 0',
  padding: 15,

  sx: ''
}
