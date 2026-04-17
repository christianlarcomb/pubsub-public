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
import AccountSelector from './routes/account-portal/selector.account-portal.jsx'
import AccountPortal from './routes/account-portal/container.jsx'
import SignInAccountPortal from './routes/account-portal/sign-in.account-portal.jsx'
import SignUpAccountPortal from './routes/account-portal/sign-up.account-portal.jsx'
import RecoverAccountPortal from './routes/account-portal/recover.account-portal.jsx'
import AppMount from './routes/app/mount.view.jsx'
import ErrorIndex from './routes/index/error.index.jsx'
import NavigatorView from './routes/app/navigator.view.jsx'
import CardView from './routes/app/card.view.jsx'
import CardsView from './routes/app/cards.view.jsx'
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

/* Styles */
const ApplicationContainer = styled.div`
  height:           100dvh;
  width:            100%;
  margin:           0;
  overflow-x:       hidden;
  overflow-y:       hidden;
  position:         relative;
  display:          flex;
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
          // backgroundColor: 'rgba(15,16,20,0.9)',
          backdropFilter: 'blur(20px) saturate(120%)'
        }
      }
    }
  }
})

// Retrieving app client configuration development mode
const clientLiveMode = process.env.REACT_APP_CLIENT_MODE === 'LIVE' // alternatively can be DEV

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
  'permissionsLevel',
  'orbs',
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
      sanitized[key] = value[key]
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
    const isAppReady = (netReady && !!sjwt && !!ajwt) || !clientLiveMode

    // If all is good - render
    if (isAppReady) {
      return (<>
        <Route element={<NavigatorView/>}>
          <Route index element={<CardsView/>}/>
          <Route path='card/:cardId' element={<CardView/>}/>
        </Route>
      </>)
    }

    // If network is not ready or ajwt need refresh - wait
    if (clientLiveMode && (!netReady || (!!sjwt && !ajwt))) {
      return <Route path={'*'} element={<APIStatusView/>}/>
    }

    // If no session is avail - reroute...
    if (clientLiveMode && !sjwt) {
      return <Route path='' element={<Navigate to={'/account-portal'}/>}/>
    }
  }

  /* Router for the entire site/application */
  return (
    <ThemeProvider theme={TOOLTIP_MUI_STYLING}>
      <ApplicationContainer>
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
              <Route path='account-portal' element={<AccountPortal/>}>
                <Route path='' element={<AccountSelector/>} />
                <Route path='sign-in' element={<SignInAccountPortal/>} />
                <Route path='sign-up' element={<SignUpAccountPortal/>} />
                <Route path='recovery' element={<RecoverAccountPortal/>} />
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
