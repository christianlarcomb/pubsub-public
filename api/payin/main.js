// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// App essential includes
import App_t            from './ps_modules/App_t.js'
import PayIn_APIware_t    from './PayIn_APIware_t.js'
import PayIn_Periodics_t  from './PayIn_Periodics_t.js'
import Socketware_t     from './ps_modules/Socketware_t.js'
import Session_Client_t from './ps_modules/Session_Client_t.js'
// Environment configuration include
/* eslint-disable-next-line no-unused-vars */
import dotenv           from 'dotenv/config'
// External Deps
import Stripe from 'stripe'

// Env vars
const {
  API_MS_SECURE_KEY,
  API_STRIPE_SECRET_KEY,
  API_SESSION_ADDR,
  API_SESSION_PORT
} = process.env

// App Configuration
const CONFIGURATION = {
  // Parent component (app)
  parentComp: undefined,

  // Child components list
  childComps: {},

  // Application Meta Information
  meta: {
    _id:     0,
    name:    'PayIn',
    ip:      process.env.API_PAYIN_ADDR,
    port:    parseInt(process?.env?.API_PAYIN_PORT)
  },

  // Essential Drivers to Socket.IO, Express, and HTTP/HTTPS Server(s)
  drivers: {
    express: undefined, // express
    server:  undefined, // http/https
    socket:  undefined  // socket.io
  },

  // Socket-specific and/or API-specific Configuration
  configs: {
    server: { useSSL: false },
    socket: undefined,
    api: undefined
  },

  // Dynamic Registration of Events, Endpoints, Periodic Callbacks, etc.
  registrations: {
    events:    [],
    periodics: [],
    endpoints: []
  },

  // Application Essential Storage
  storage: {
    Transactions: []
  }
}

// Session CLI Configuration
const SESSION_CLI_CONFIGURATION = {
  // Parent Component Config For Reference
  parentComp: CONFIGURATION,

  // Application Meta Information
  meta: {
    _id:  1,
    name: 'SessionCli',
    port: parseInt(process.env.API_SESSION_PORT)
  },

  // Essential Drivers to Socket.IO, Express, and HTTP/HTTPS Server(s)
  drivers: {
    express: undefined, // express
    server:  undefined, // http/https
    socket:  undefined  // socket.io
  },

  // Socket-specific and/or API-specific Configuration
  configs: {
    server: { useSSL: false },
    socket: [
      `ws://${API_SESSION_ADDR}:${API_SESSION_PORT}`,
      {
        transports:        ['websocket'],
        reconnection:      true,
        reconnectionDelay: 250,
        extraHeaders: {
          ms_secure_key: API_MS_SECURE_KEY,
          tag: 'pubsub:payin'
        }
      }
    ],
    api: false
  },

  // Global Flags for Conditional Processing
  flags: {
    useParentState:           true,
    isClient:                 true,
    skipDefaultRegistrations: true
  },

  // Dynamic Registration of Events, Endpoints, Periodic Callbacks, etc.
  registrations: {
    events:    [], // Dynamic event handler registration
    periodics: [], // Dynamic periodic callback registration
    endpoints: [], // Dynamic endpoints handler registration
  },

  // Application Essential Storage
  storage: undefined // using parent state
}

// Stripe Instance Available Globally
export const stripe = new Stripe(API_STRIPE_SECRET_KEY)

// Socket-based Application Construction
const APIWARE = new PayIn_APIware_t(CONFIGURATION)

// Register these periodics
const PERIODICS = new PayIn_Periodics_t(CONFIGURATION, APIWARE)

// Generic Socketware
const SOCKETWARE = new Socketware_t(CONFIGURATION)

// Establish communication with Session node
const SESSION_CLIENT = new Session_Client_t(SESSION_CLI_CONFIGURATION)

const PayInApp = new App_t (
  CONFIGURATION,   // Configuration
  APIWARE,         // APIware_t
  SOCKETWARE,      // Socketware_t
  PERIODICS,       // Periodics_t
  [SESSION_CLIENT] // [App_t] (child components)
)

PayInApp.initialize()
PayInApp.run()
