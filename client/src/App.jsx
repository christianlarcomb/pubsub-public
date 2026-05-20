// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name App
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate
} from 'react-router-dom'

/* Global Components */
import Mount from './routes/mount.jsx'

/* Web Components */
import Index from './routes/index'
import Home from './routes/index/home.index.jsx'
import About from './routes/index/about.index.jsx'
import Contact from './routes/index/contact.index.jsx'
import Legal from './routes/index/legal.index.jsx'
import Access from './routes/index/access.index.jsx'
import Product from './routes/index/product.index.jsx'
import Resources from './routes/index/resources.index.jsx'
import Community from './routes/index/community.index.jsx'
import Support from './routes/index/support.index.jsx'
import Pricing from './routes/index/pricing.index.jsx'

/* Web-App Components */
import AccountPortal from './routes/auth/container.jsx'
import LoginAuthRoute from './routes/auth/login.auth.jsx'
import RegisterAuthRoute from './routes/auth/register.auth.jsx'
import RecoveryAuthRoute from './routes/auth/recovery.auth.jsx'
import AppMount from './routes/app/mount.view.jsx'
import ErrorIndex from './routes/index/error.index.jsx'
import NavigatorView from './routes/app/navigator.view.jsx'
import GroupView from './routes/app/group.view.jsx'
import StreamView from './routes/app/stream.view.jsx'
import ChatView from './routes/app/chat.view.jsx'
import FeedView from './routes/app/feed.view.jsx'
import HomeView from './routes/app/home.view.jsx'
// Managers
import './state_management/managers/SocketStateManager.js'
// Watchdogs
import CookiesWatchdog from './state_management/watchdogs/CookiesWatchdog.js'
import NetworkHealthWatchdog from './state_management/watchdogs/NetworkHealthWatchdog.js'
import UserReduxStateWatchdog from './state_management/watchdogs/UserReduxStateWatchdog.js'
// Views
import APIStatusView from './routes/app/api-status.view.jsx'
// React Context Imports
import { useJwt } from './state_management/contexts/JwtContextProvider.js'
import { createTheme, ThemeProvider } from '@mui/material'
import { DARK_THEME } from './constants/themes.constants.js'
// Redux imports
import useUserReduxState from './state_management/hooks/useUserReduxState.js'
import StripeWatchdog from './state_management/watchdogs/StripeWatchdog.js'
import { sanitizeWatchSecondsFromDoc } from './scripts/watchSecondsBalances.js'

/* Styles */
const ApplicationContainer = styled.div`
  margin:           0;

  position:         relative;
  font-family:      "Inter Variable", Inter, brandon-grotesque, sans-serif;
  font-style:       normal;

  h1 { font-size: 34px; }
  h2 { font-size: 24px; }
  h3 { font-size: 18px; }

  color: ${props => props.theme.textino};
`

// Constructing a context theme object
// TODO: Deprecate this...
//       Aka. Find another means to get tooltips working
//       Don't want to use a google product
const TOOLTIP_MUI_STYLING = createTheme({
  components: {
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          fontSize: '14px',
          padding: '11px',
          borderRadius: '10px',
          borderStyle: 'solid',
          borderWidth: '1px',
          borderColor: DARK_THEME.ashBay,
          backgroundColor: 'rgba(15,16,20,0.9)',
          backdropFilter: 'blur(20px) saturate(120%)'
        }
      }
    }
  }
})

// Retrieving app client configuration development mode
const clientLiveMode = process.env.REACT_APP_CLIENT_MODE === 'LIVE' // alternatively can be DEV

/** Set to `true` to always show the app loading panel (`APIStatusView`) under `/app/*` for layout work (any client mode); turn off before shipping. */
const DEBUG_ALWAYS_SHOW_APP_LOADING_PANEL = false

const USER_STATE_KEYS = new Set([
  'uuid',
  'suid',
  'sjwt',
  'ajwt',
  'username',
  'primaryImagePath',
  'secondaryImagePath',
  'nameColor',
  'primaryColor',
  'secondaryColor',
  'uploadedPrimaryImageSet',
  'uploadedSecondaryImageSet',
  'accessLevel',
  'accessSource',
  'accessAdSupportEnabled',
  'accessAdSupportLockedUntil',
  'permissionsLevel',
  'bits',
  'watchSeconds',
  'transactions',
  'isDataNeededStale',
  'isEmailVerified',
  'is2faTotpEnabled',
  'is2faEmailEnabled'
])

const isPlainObject = (value) =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype

const sanitizeStoredUserState = (value) => {
  if (!isPlainObject(value)) return null

  const sanitized = {}
  for (const key of Object.keys(value)) {
    if (USER_STATE_KEYS.has(key)) {
      if (key === 'watchSeconds') {
        sanitized[key] = sanitizeWatchSecondsFromDoc(value[key])
      } else {
        sanitized[key] = value[key]
      }
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null
}

export default
function App () {
  // Client Status React Redux Hook
  const [netReady, setNetReady] = useState(false)
  const { setUserState } = useUserReduxState()
  const { sjwt, ajwt } = useJwt()

  // Watchdogs
  NetworkHealthWatchdog(setNetReady)
  CookiesWatchdog()
  UserReduxStateWatchdog()
  StripeWatchdog()

  // Restore redux state from local/cookie store
  useEffect(() => {
    try {
      const lsUserDataRaw = localStorage.getItem('user')
      if (!lsUserDataRaw) return

      const lsUserDataParsed = JSON.parse(lsUserDataRaw)
      const lsUserData = sanitizeStoredUserState(lsUserDataParsed)
      if (lsUserData) {
        setUserState(lsUserData)
      } else {
        localStorage.removeItem('user')
      }
    } catch {
      localStorage.removeItem('user')
    }
  }, [])

  // Primary app rendering given API interaction states
  const handleAppRender = () => {
    if (DEBUG_ALWAYS_SHOW_APP_LOADING_PANEL) {
      return <Route path={'*'} element={<APIStatusView/>}/>
    }

    const isAppReady = (netReady && !!sjwt && !!ajwt) || !clientLiveMode

    // If all is good - render
    if (isAppReady) {
      return (<>
        <Route element={<NavigatorView/>}>
          <Route index element={<Navigate to='home' replace/>}/>
          <Route path='home' element={<HomeView/>}/>
          <Route path='streams' element={<FeedView mode='streams'/>}/>
          <Route path='groups' element={<FeedView mode='groups'/>}/>
          <Route path='group/:contentId' element={<GroupView/>}/>
          <Route path='stream/:contentId' element={<StreamView/>}/>
          <Route path='chat' element={<ChatView/>}/>
          <Route path='chat/:chatId' element={<ChatView/>}/>
        </Route>
      </>)
    }

    // If network is not ready or ajwt need refresh - wait
    if (clientLiveMode && (!netReady || (!!sjwt && !ajwt))) {
      return <Route path={'*'} element={<APIStatusView/>}/>
    }

    // If no session is avail - reroute...
    if (clientLiveMode && !sjwt) {
      return <Route path='' element={<Navigate to={'/login'} replace/>}/>
    }
  }

  /* Router for the entire site/application */
  return (
    <ThemeProvider theme={TOOLTIP_MUI_STYLING}>
      <ApplicationContainer id='app'>
        <Router>
          <Routes>

            {/* Website: Upon Mount Logic */}
            <Route path='/' element={<Mount/>}>

              {/* Default Error Page */}
              <Route path='*' element={<ErrorIndex/>} />

              {/* Website Routes */}
              <Route path='' element={<Index/>}>
                <Route path='' element={<Home/>}/>
                <Route path='product' element={<Product/>}/>
                <Route path='resources' element={<Resources/>}/>
                <Route path='community' element={<Community/>}/>
                <Route path='support' element={<Support/>}/>
                <Route path='pricing' element={<Pricing/>}/>
                <Route path='about' element={<About/>}/>
                <Route path='contact' element={<Contact/>}/>
                <Route path='legal' element={<Legal/>}/>
                <Route path='early-access' element={<Access/>}/>
              </Route>

              {/* Account-Specific Panels */}
              <Route path='login' element={<AccountPortal/>}>
                <Route index element={<LoginAuthRoute/>} />
                <Route path='recovery' element={<RecoveryAuthRoute/>} />
              </Route>
              <Route path='register' element={<AccountPortal/>}>
                <Route index element={<RegisterAuthRoute/>} />
              </Route>

              {/* Socket Connection Determines Application Rendering */}
              {/* Render App Per Usual */}
              <Route path='app/*' element={<AppMount/>}>
                {/* Render all other routes upon successful application loading */}
                {handleAppRender()}
              </Route>
            </Route>

          </Routes>
        </Router>
      </ApplicationContainer>
    </ThemeProvider>
  )
}
