// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Dropdown
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import ArrowSVG from '../../assets/svgs/up-arrow.svg?react'
import PropTypes from 'prop-types'

const Wrapper = styled.div`
  position: relative;
  display: inline-block;
  height: auto;
  width: 100%;
  height: auto;
`

const Select = styled.select`
  height: 45px;
  width: 100%;
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;

  background-color: ${props => props.theme.atmosphericBay};

  color: #fff;
  padding: 8px 30px 8px 12px;
  border: 1px solid #444;
  cursor: pointer;

  border-radius: 8px;

  margin: 4px 0;

  &:focus {
    outline: none;
    border-color: #888;
  }
`

const ArrowStyled = styled(ArrowSVG)`
  position: absolute;
  right: 10px;
  top: 50%;
  pointer-events: none; /* so clicks still hit the select */
  width: 14px;
  height: 14px;
  fill: white;
  transform: translateY(-50%) rotate(180deg);
`

const Option = styled.option`
  background: #222;
  color: #fff;
`

export default
function Dropdown (props) {
  const theme = useContext(ThemeContext)

  return (
    <Wrapper>
      <Select
        theme={theme}
        onChange={(e) => props?.onSelect?.(e.target.value)}
        defaultValue={props?.initSelection ?? Object.keys(props?.options)[0]}
      >
        {Object?.keys(props?.options)?.map(optKey => (<Option key={`opt=${optKey}`} value={optKey}>{props?.options[optKey]}</Option>))}
      </Select>
      <ArrowStyled/>
    </Wrapper>
  )
}

/* Defining Default Values for Props */
Dropdown.displayName = 'Dropdown'
Dropdown.propTypes = {
  onSelect: PropTypes.func,
  options: PropTypes.object,
  initSelection: PropTypes.string,
  sx: PropTypes.object
}
Dropdown.defaultProps = {
  onSelect: () => {},
  options: {
    'example': 'Example'
  },
  sx: {}
}
