// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState, useEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import ChatSVG from '../../assets/svgs/comments.svg?react'
import StreamSVG from '../../assets/svgs/signal-stream.svg?react'
import Button from './button.component.jsx'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'

import { UpgradeAccessOverlay } from './upgrade_access_overlay.component.jsx'

const Container = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr;
  position: relative;
  gap: 4px;
`
const Selection = styled.div`
  height: 100%;
  width: 100%;
  position: relative;

  ${props=>!props.enabled && `    
    &:hover {
      & > div {
        display: flex !important;
      }
    }
  `}
`

export default
function CardTypeSelector(props)
{
  const { userState } = useUserReduxState()
  const theme = useContext(ThemeContext)
  const [sel, setSel] = useState('chat')

  useEffect(() => { props?.onSelect(sel) }, [sel])

  const selections = {
    chat: {
      label: 'Chat',
      features: 'Text',
      minAccessLevelRequired: 0,
      primaryColor: theme._p_blue,
      icon: <ChatSVG style={{ height: 25, width: 25, fill: theme.textino, paddingBottom: 4 }}/>
    },
    stream: {
      label: 'Stream',
      features: 'Text, Audio, Video',
      minAccessLevelRequired: 1,
      primaryColor: theme._p_purple,
      icon: <StreamSVG style={{ height: 25, width: 25, fill: theme.textino, paddingBottom: 4 }}/>
    }
  }

  return (<>
    <Container theme={theme}>
      {Object.keys(selections).map(typeKey => (
        <UpgradeAccessOverlay key={`type-sel=${typeKey}`} accessLevelRequired={selections[typeKey].minAccessLevelRequired}>
          <Selection enabled={userState.accessLevel >= selections[typeKey].minAccessLevelRequired}>
            <Button
              contents={
                <div style={{
                  background: sel === typeKey ? `
                  linear-gradient(to bottom, rgba(0, 0, 0, 0.45) 0%, transparent 70%),
                  linear-gradient(to top, ${theme.textino+'B0'} 0%, ${selections[typeKey].primaryColor} 100%)
                ` : theme.deepSpaceBay,
                  width: '100%',
                  height: '100%',
                  display: 'grid',
                  gridTemplateRows: '80px 1fr'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    {selections[typeKey].icon}
                  </div>
                  <div style={{ backgroundColor: theme.atmosphericBay, padding: '8px 6px', textAlign: 'left' }}>
                    <div style={{ fontSize: 13 }}>{selections[typeKey].label}</div>
                    <div style={{ fontSize: 11, opacity: 0.5, lineHeight: '16px', paddingTop: 2 }}>{selections[typeKey].features}</div>
                  </div>
                </div>}
              height={'100%'}
              borderRadius={'0px'}
              margin={0}
              sx={{ width: '100%', height: '100%' }}
              onClick={_ => setSel(typeKey)}
              borderStyle={'none'}
              padding={0}
            />
          </Selection>
        </UpgradeAccessOverlay>

      ))}
    </Container>
  </>)
}

CardTypeSelector.displayName = 'CardTypeSelector'
CardTypeSelector.propTypes = {
  onSelect: PropTypes.func
}
CardTypeSelector.defaultProps = {
  onSelect: () => {}
}