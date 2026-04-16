// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import reportWebVitals from './reportWebVitals.js'

/* Redux Imports */
import { Provider } from 'react-redux'
import store from './state_management/redux/store.js'

// Context Import
import { JwtProvider } from './state_management/contexts/JwtContextProvider.js'
import { MediaProvider } from './state_management/contexts/MediaContextProvider.js'

// Application construction
const rootElem = document.getElementById('mount')
const root = ReactDOM.createRoot(rootElem)

/* WARN: Context menus must be defined within components that require it */
rootElem.addEventListener('contextmenu', e => { e.preventDefault() })

root.render(
  <Provider store={store}>
    <JwtProvider>
      <MediaProvider>
        <App/>
      </MediaProvider>
    </JwtProvider>
  </Provider>
)

reportWebVitals()
