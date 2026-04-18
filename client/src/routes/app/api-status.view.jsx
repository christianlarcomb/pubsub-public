// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, {
  useContext
} from 'react'
import PropTypes from 'prop-types'
import Loading from '../../components/core-components/loading.component.jsx'
import styled,
{ ThemeContext } from 'styled-components'
import Form from '../../components/core-components/form.component.jsx'

const Container = styled.div`
  display:         flex;
  justify-content: center;
  place-items:     center;
  height:          100%;
  width:           100%;
`

export default
function APIStatusView () {
  /* Theming & Redux */
  const theme = useContext(ThemeContext)

  const handleCardRender = () => {
    if (true) {
      return (
        <Form
          sx={{
            padding: '20px',
            backgroundColor: theme.liteSpaceBay,
            borderColor: theme.atmosphericBay
          }}
        >
          <Loading
            scale={1}
            sx={{
              margin: 'auto',
              div: {
                'background-color': '#0b0b0b'
              }
            }}
          />
          <div style={{ fontSize: 22, marginTop: 5 }}>
            Connecting...
          </div>
          <div
            style={{
              fontSize: 15,
              opacity: 0.5
            }}
          >
            Secure Service Connection Pending
          </div>
        </Form>
      )
    }
  }

  return (
    <Container
      style={{
        backgroundColor: theme.deepSpaceBay
      }}
    >
      { handleCardRender() }
    </Container>
  )
}

APIStatusView.displayName = 'API Status View'
APIStatusView.propTypes = {
  retryTimeCounter: PropTypes.number
}
APIStatusView.defaultProps = {
  retryTimeCounter: 0
}
