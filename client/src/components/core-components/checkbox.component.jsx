// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Checkbox
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import CheckSVG from '../../assets/svgs/check.svg?react'
import PropTypes from 'prop-types'

const CheckboxViewer = styled.div`
  display:         flex;
  justify-content: center;
  align-items:     center;

  & > div {
    display:         flex;
    justify-content: center;
    align-items:     center;
    
    border-style: solid;
    border-width: 1px;
    
    height: 13px;
    width:  13px;
    
    border-radius: 0;
    
    margin: ${props => props.margin};

    background-color: ${props => props?.isToggled ? props?.theme?._p_green : props?.theme?.ashBay};
    border-color: ${props => props?.theme?.atmosphericBay};

    &:hover { cursor: ${props => !props.isDisabled && 'pointer'}; }
  }

  ${props => props.sx}
`

export default
function Checkbox (props) {
  const theme = useContext(ThemeContext)

  return (
    <CheckboxViewer
      sx={props.sx}
      theme={theme}
      isToggled={props?.isToggled}
      isDisabled={props?.isDisabled}
    >
      <div onClick={_ => !props?.isDisabled && props.onClick()}>
        { props?.isToggled && <CheckSVG style={{ width: 10 }}/> }
      </div>
    </CheckboxViewer>
  )
}

Checkbox.displayName = 'Checkbox'
Checkbox.propTypes = {
  // Callbacks
  stateMirror: PropTypes.func,
  onClick: PropTypes.func,

  // State management
  isToggled: PropTypes.bool,
  isDisabled: PropTypes.bool,
  
  // Styling overrides
  sx: PropTypes.any
}
Checkbox.defaultProps = {
  onClick: () => {},

  isToggled: false,
  isDisabled: false,

  sx: {}
}
