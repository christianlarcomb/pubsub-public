// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name AppMount
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */
import React, { useEffect, useContext } from 'react'
import { Outlet } from 'react-router-dom'
import styled, { ThemeContext } from 'styled-components'

import { CHAT_SOCKET, SESSION_SOCKET, STREAM_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { getRuntimeMode } from '../../scripts/buildServiceUrl.js'

const AppContainer = styled.div`
  position: relative;
  display: grid;
  grid-template-rows: 1fr 55px;
  height: ${({ $isGmIslandMode }) => ($isGmIslandMode ? 'calc(100dvh - 21px)' : '100dvh')};
  margin-top: ${({ $isGmIslandMode }) => ($isGmIslandMode ? '21px' : '0')};
  width: 100vw;
  overflow: hidden;

  // Global theme modifiers
  background-color: #000 !important;
  color:            ${props => props.theme.textino} !important;
  fill:             ${props => props.theme.textino} !important;

  // Link Styling
  a {
    color: #0077ff; /* default link color */
    font-weight: bold;
    transition: color 0.2s ease-in-out, text-decoration 0.2s ease-in-out;

    text-decoration: ${props => props.preferencesState.AppConfig_Accessability_AlwaysUnderlineLinks ? 'underline' : 'none'}
  }

  a:visited {
    color: #0074cc; /* color for visited links */
  }

  a:hover {
    color: #008cff; /* color when hovering */
    text-decoration: underline; /* underline on hover */
  }

  a:active {
    color: #0066ff; /* color when clicking */
  }

  a:focus {
    // outline: 1px solid #00b7ff; /* accessibility focus */
    // outline-offset: 1px;
  }
`

const ContentContainer = styled.div`
  height: calc(100%);
  width: calc(100%);
  overflow: hidden;
`

export default
function AppMount () {
  // const [percentage, setPercentage] = useState(0) //# If reconnection visual logic required - add this back

  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()
  const isGmIslandMode = getRuntimeMode() === 'private'

  // Establishing connection
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE === 'LIVE') {
      // Establish session connection on mount
      SESSION_SOCKET?.connect()
      CHAT_SOCKET?.connect()
      STREAM_SOCKET?.connect()

      // Disconnect socket once leaving app mount
      return () => {
        // Delay by a tick to allow for unmounting components
        // to perform cleanup tasks before closing socket connections.
        setTimeout(() => {
          SESSION_SOCKET?.disconnect()
          CHAT_SOCKET?.disconnect()
          STREAM_SOCKET?.disconnect()
        }, 0)
      }
    }
  }, [])

  return (
    <AppContainer
      theme={theme}
      preferencesState={preferencesState}
      $isGmIslandMode={isGmIslandMode}
      id='app-container'
    >
      <ContentContainer>
        <Outlet/>
      </ContentContainer>
      {/* Managed by React Portal & Populated by View Components */}
      <div id="navbar-portal-landing" style={{ position: 'relative', zIndex: 1100 }}/>
      <div id="misc-portal-landing" style={{ position: 'absolute', zIndex: 1200 }}/>
    </AppContainer>
  )
}
