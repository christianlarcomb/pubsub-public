// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React from 'react'
import { MISC_COLORS } from '../../constants/themes.constants.js'
import Form from './form.component.jsx'
import PropTypes from 'prop-types'

export default
function Disclaimer (props) {
  return (
    <Form sx={{
      minHeight: 50,
      padding: 0,
      borderColor: MISC_COLORS.disclaimer.borderColor,
      backgroundColor: `${MISC_COLORS.disclaimer.backgroundColor} !important`,
      color: '#ffffff',
      fontSize: '14px',
      borderRadius: '0px',
      margin: '10px 0',
      justifyContent: 'center',
      alignItems: 'center',
      ...props?.sx
    }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          alignItems: 'center',
          justifyContent: 'center',
          justifyItems: 'center',
          width: 'auto',
          padding: 10,
          gap: '8px'
        }}
      >
        <div style={{
          fontWeight: 700,
          margin: '0 6px'
        }}>
          {props.title}
        </div>
        <div style={{
          marginRight: 'auto'
        }}>
          {props.text}
        </div>
      </div>

    </Form>
  )
}

Disclaimer.displayName = 'Disclaimer'
Disclaimer.propTypes = {
  text: PropTypes.string,
  title: PropTypes.string,
  sx: PropTypes.object
}
Disclaimer.defaultProps = {
  title: 'NOTE',
  text: 'Disclaimer text...',
  sx: {}
}
