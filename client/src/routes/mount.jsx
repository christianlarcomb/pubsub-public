// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Mount
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React from 'react'
import { Outlet } from 'react-router-dom'
import styled, { ThemeProvider } from 'styled-components'

import { DARK_THEME, LIGHT_THEME } from '../constants/themes.constants.js'
import PropTypes from 'prop-types'
import usePreferencesReduxState from '../state_management/hooks/usePreferencesReduxState.js'
import { getRuntimeMode } from '../scripts/buildServiceUrl.js'

// Application Overlays
// > State is provided to the component via event-emitter and local react state
import Notifications from '../components/event-components/event.notifications.component.jsx'
import ContextMenu from '../components/event-components/event.context_menu.component.jsx'
import Modal from '../components/event-components/event.modal.component.jsx'

// const HighPriInfoTag = styled.div`
//   height: 14px;
//   width: 100vw;
//   text-align: center;
//   background-color: #7661aa;
//   font-family: monospace;
//   font-size: 11px;
//   font-weight: 600;
//   z-index: 99999999;
//   margin: auto 0;
// `

const MountContainer = styled.div`
  height: ${({ $hasAccessModeTag }) => $hasAccessModeTag ? 'calc(100dvh - 21px)' : '100dvh'};
  width: 100%;
  margin-top: ${({ $hasAccessModeTag }) => $hasAccessModeTag ? '21px' : '0'};

  display: grid;
  grid-template-rows: 1fr;
  min-height: 0;
  overflow: hidden;

  // Overriding links to be pretty
  a {
    color: #1e90ff; /* dodger blue */
    text-decoration: none;
    transition: color 0.2s ease;
  }

  a:hover {
    color: #0b75d1; /* deeper blue */
    text-decoration: underline;
  }

  a:active {
    color: #064b8a; /* even deeper when clicking */
  }
`

const AccessModeTag = styled.div`
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #1e5fff;
  border-bottom: 1px solid #6fa3ff;
  color: white;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  z-index: 99999999;
  pointer-events: none;
`

export default
function Mount () {
  const { preferencesState } = usePreferencesReduxState()

  /* Perform Initial Website Checks (If Necessary) */
  const DETERMINED_THEME = preferencesState?.AppConfig_Appearance_Theme === 1 ? LIGHT_THEME : DARK_THEME
  const accessMode = getRuntimeMode()
  const isGmIslandMode = accessMode === 'private'

  return (
    <ThemeProvider theme={DETERMINED_THEME}>

      {/* Site Overlays */}
      <>
        <Notifications/>
        <ContextMenu/>
        <Modal/>
      </>

      {/* Access Mode Indicator */}
      {isGmIslandMode && (
        <AccessModeTag>
          GM Island Mode
        </AccessModeTag>
      )}


      {/* Application */}
      <MountContainer $hasAccessModeTag={isGmIslandMode}>
        {/* Early Release Tagging */}
        {/* <HighPriInfoTag>
          Early Access | Beta
        </HighPriInfoTag> */}

        {/* App Contents */}
        <Outlet/>
      </MountContainer>
    </ThemeProvider>
  )
}

Mount.displayName = 'Mount'
Mount.propTypes = {
  darkMode: PropTypes.bool
}
Mount.defaultProps = {
  darkMode: true
}
