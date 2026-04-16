// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Error
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'

/* Components */
import Button from '../../components/core-components/button.component'

/* SVG Imports */
import AppLogoEmblemSVG from '../../assets/svgs/logo/pubsub-solid.svg?react'
const Container = styled.div`
  width:           100vw;
  height:          100vh;
  display:         flex;
  flex-direction:  column;
  justify-content: center;
  align-items:     center;
  background-color: ${props => props.backgroundColor};
  font-family: monospace;
`

export default
function ErrorIndex () {
  const theme = useContext(ThemeContext)

  return (
    <Container backgroundColor={theme.deepSpaceBay}>
      <div>
        <div
          style={{
            fontSize: 26,
            color: theme.textino,
            maxWidth: 550,
            textAlign: 'center'
          }}
        >
          ?
        </div>
        <div
          style={{
            fontSize: 10,
            color: theme.textino,
            maxWidth: 550,
            textAlign: 'center',
            marginTop: 15,
            opacity: 0.1
          }}
        >
          this is a dead-end
        </div>
      </div>

      <Button
        contents ={<AppLogoEmblemSVG fill={theme.textino} style={{ height: 25 }}/>}
        margin ={'20px'}
        padding={'0 12px'}
        effect ={'rainbow-glow'}
        onClick ={() => {}}
        borderRadius ={'0px'}
        linkTo={'/'}
        tooltipID={'return_to_index'}
        tooltipContents={'pubsub'}
      />
    </Container>
  )
}
