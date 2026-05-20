// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// App essential includes
import App_t            from './ps_modules/App_t.js'
import Core_APIware_t   from './Core_APIware_t.js'
import Core_Session_Client_t from './Core_Session_Client_t.js'
import Core_Periodics_t from './Core_Periodics_t.js'
// Environment configuration include
/* eslint-disable-next-line no-unused-vars */
import dotenv               from 'dotenv'

const { API_SESSION_ADDR, API_SESSION_PORT, API_MS_SECURE_KEY } = process.env

// App Configuration
const CONFIGURATION = {
  // Parent component (app)
  parentComp: undefined,

  // Child components list
  childComps: {},

  // Application Meta Information
  meta: {
    _id:     0,
    name:    'Core',
    ip:      process.env.API_CORE_ADDR,
    port:    parseInt(process?.env?.API_CORE_PORT)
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
    Users:             [], // All (truncated) User MDB Documents (cache)
    Content:           [], // All Content created and available via Session node. + Message Appends.
    Connections:       [], // Actively connected users.
    AppInviteCodeSets: [], // Beta feature - only invited users can join the early release.
  },

  cache: {
    SessionBatchData:             {}, // Session batch data: uuid -> { hash, devices: { [suid]: deviceMeta } }, max 3 devices per user
    RecoveryRequests:             {}, // In-memory store for recovery requests (email -> code)
    EmailVerificationRequests:    {}, // In-memory store for email verification requests (email -> code)
    TwoFactorEmailEnrollRequests: {}, // In-memory store for 2FA email enrollment OTPs (uuid -> { codeHashed, expiresAt, issuedAtEpoch })
    TwoFactorEmailVerifyRequests: {}, // In-memory store for 2FA email login OTPs (challengeId -> { codeHashed, expiresAt, issuedAtEpoch })
    UserLoginPendingMFA:          {}, // In-memory store for users who passed credentials but need 2FA (challengeId -> { userId, network, issuedAtEpoch })
    UserLoginPendingDeviceLimit:  {}, // In-memory store for users who passed auth but must release devices (challengeId -> { userId, network, issuedAtEpoch })
    CreateRequestCooldowns:       {}  // In-memory store for create request cooldowns (uuid -> cooldown)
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
          tag: 'pubsub:core'
        }
      }
    ],
    api: false
  },

  // Global Flags for Conditional Processing
  flags: {
    useParentState:           true,
    isClient:                 true,
    skipDefaultRegistrations: true,
    hydrationChecks: { appInviteCodeSets: true }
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

// Socket-based Application Construction
const APIWARE = new Core_APIware_t(CONFIGURATION)

// Establish communication with Session node
// - Used to give User/Content data on creation
const SESSION_CLIENT = new Core_Session_Client_t(SESSION_CLI_CONFIGURATION)

// Periodic Handler (dependency health alarms, etc.)
const PERIODICS = new Core_Periodics_t(CONFIGURATION)

const CoreApp = new App_t (
  CONFIGURATION,   // Configuration
  APIWARE,         // APIware_t
  undefined,       // Socketware_t
  PERIODICS,       // Periodics_t
  [SESSION_CLIENT] // [App_t] (child components)
)

// Beta - Retrieve Invite Codes from Database
APIWARE.RetrieveAppInviteTokensFromMDBIN()

CoreApp.initialize()

CoreApp.run()
