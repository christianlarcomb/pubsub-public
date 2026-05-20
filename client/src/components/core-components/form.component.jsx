// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Form
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext } from 'react'
import styled, { ThemeContext, css } from 'styled-components'
import PropTypes from 'prop-types'

const FormStyle = styled.div`
  position: relative;
  z-index: 1;
  ${props => {
    if (props.sx != null && typeof props.sx === 'object') return css(props.sx)
    if (typeof props.sx === 'string' && props.sx.trim() !== '') return css`${props.sx}`
    return css`
      padding: 10px;
      background-color: ${props.theme.liteSpaceBay};
      border: 2px solid ${props.theme.ashBay};
    `
  }}
`

function Form ({
  onClick,
  children,
  sx
}) {
  const theme = useContext(ThemeContext)
  return (
    <FormStyle
      onClick ={() => onClick()}
      sx={sx}
      style={{ color: theme?.textino }}
    >
      {children}
    </FormStyle>
  )
}

Form.displayName = 'Form'
Form.propTypes = {
  onClick: PropTypes.func,
  children: PropTypes.any,
  sx: PropTypes.oneOfType([PropTypes.string, PropTypes.object])
}
Form.defaultProps = {
  onClick: () => {},
  cursor: 'default',
  backgroundColor: '#000000',
  borderColor: '#ffffff',
  columns: 1,
  rows: 1,
  borderStyle: 'solid',
  borderWidth: 2,
  borderRadius: 15,
  minWidth: 200,
  minHeight: 100,
  padding: 15,
  display: 'grid',
  justifyContent: 'center',
  sx: ''
}

export default Form
