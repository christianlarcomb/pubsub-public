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
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

const AppContainer = styled.div`
  position: relative;
  display: grid;
  grid-template-rows: 1fr 55px;
  height: 100dvh;
  margin-top: 0;
  width: 100vw;
  overflow: hidden;
  overscroll-behavior: none;

  // Global theme modifiers (must track light/dark via theme tokens)
  background-color: ${props => props.theme.void} !important;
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

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    grid-template-rows: 1fr;

    &,
    * {
      -webkit-user-select: none;
      -moz-user-select: none;
      -ms-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
    }

    ::selection {
      background: transparent;
    }
  }
`

const ContentContainer = styled.div`
  height: calc(100%);
  width: calc(100%);
  overflow: hidden;
`

const NavbarPortalLanding = styled.div`
  position: relative;
  z-index: 1100;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: none;
  }
`

export default
function AppMount () {
  // const [percentage, setPercentage] = useState(0) //# If reconnection visual logic required - add this back

  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()
  const isMobileViewport = useMobileViewport()

  useEffect(() => {
    if (!isMobileViewport) return

    const scrollY = window.scrollY
    const html = document.documentElement
    const body = document.body
    const previousHtmlStyles = {
      overflow: html.style.overflow,
      overscrollBehavior: html.style.overscrollBehavior,
      height: html.style.height
    }
    const previousBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
      height: body.style.height
    }

    html.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    html.style.height = '100%'
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    body.style.height = '100%'

    return () => {
      html.style.overflow = previousHtmlStyles.overflow
      html.style.overscrollBehavior = previousHtmlStyles.overscrollBehavior
      html.style.height = previousHtmlStyles.height
      body.style.position = previousBodyStyles.position
      body.style.top = previousBodyStyles.top
      body.style.left = previousBodyStyles.left
      body.style.right = previousBodyStyles.right
      body.style.width = previousBodyStyles.width
      body.style.overflow = previousBodyStyles.overflow
      body.style.overscrollBehavior = previousBodyStyles.overscrollBehavior
      body.style.height = previousBodyStyles.height
      window.scrollTo(0, scrollY)
    }
  }, [isMobileViewport])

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
      id='app-container'
    >
      <ContentContainer>
        <Outlet/>
      </ContentContainer>
      {/* Managed by React Portal & Populated by View Components */}
      <NavbarPortalLanding id="navbar-portal-landing"/>
      <div id="misc-portal-landing" style={{ position: 'absolute', zIndex: 1200 }}/>
    </AppContainer>
  )
}
