// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// App essential includes
import App_t                   from './ps_modules/App_t.js'
import Stream_Socketware_t     from './Stream_Socketware_t.js'
import Stream_APIware_t        from './Stream_APIware_t.js'
import Stream_Periodics_t      from './Stream_Periodics_t.js'
import Stream_Session_Client_t from './Stream_Session_Client_t.js'
// Environment configuration include
/* eslint-disable-next-line no-unused-vars */
import dotenv               from 'dotenv/config'

const { API_SESSION_ADDR, API_SESSION_PORT, API_MS_SECURE_KEY } = process.env
const SOCKET_CORS_ORIGINS = (process.env.CORS_ORIGINS || 'https://pubsubapp.com')
  .split(',').map(s=>s.trim()).filter(Boolean)

// App Configuration
const CONFIGURATION = {
  // Parent component (app)
  parentComp: undefined,

  // Child components list
  childComps: {},

  // Application Meta Information
  meta: {
    _id:     0,
    name:    'Stream',
    ip:      process.env.API_STREAM_ADDR,
    port:    parseInt(process.env.API_STREAM_PORT)
  },

  // Essential Drivers to Socket.IO, Express, and HTTP/HTTPS Server(s)
  drivers: {
    express: undefined, // express
    server:  undefined, // http/https
    socket:  undefined  // socket.io
  },

  // Socket-specific and/or API-specific Configuration
  configs: {
    server: {
      useSSL: false
    },
    socket: {
      connectionsAmountLimit: 3, // Max concurrent connections per user for this node
      cors: {
        origin: process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate' ? SOCKET_CORS_ORIGINS : '*',
        credentials: true
      },
      transports: ['websocket', 'polling']
    },
    api: undefined
  },

  // Dynamic Registration of Events, Endpoints, Periodic Callbacks, etc.
  registrations: {
    events:    [],
    periodics: [],
    endpoints: []
  },

  // Global Flags for Conditional Processing
  flags: { hydrationChecks: { users: true } },

  // Application Essential Storage
  storage: {
    Users:        [],       // All (truncated) User MDB Documents (cache)
    Content:      [],       // All Content created and available via Session node. + Message Appends
    Connections:  [],       // Actively connected users
    Streams:      [],       // Stream objects
    Layouts:      [],       // Client UI layout for which the streams are to be mapped
    WatchSeconds: new Map() // Analytics for watching streams
  },

  cache: {
    SessionBatchData:   {}, // Session batch data: uuid -> { hash, deviceCount }, max 3 devices per user
    JoinReadinessFlags: {} // uuid -> { contentId, expiresAt, nodeType }
  }
}


// Defining client configuration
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
          tag: 'pubsub:stream'
        }
      }
    ],
    api: false
  },

  // Global Flags for Conditional Processing
  flags: {
    useParentState: true,
    isClient:       true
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


// API Handler
const APIWARE = new Stream_APIware_t(CONFIGURATION)

// Socket Handler
const SOCKETWARE = new Stream_Socketware_t(CONFIGURATION)

// Periodic Handler
const PERIODICS = new Stream_Periodics_t(CONFIGURATION)

// Establish communication with Session node
const SESSION_CLIENT = new Stream_Session_Client_t(SESSION_CLI_CONFIGURATION)

// Session App Construction
const StreamApp = new App_t (
  CONFIGURATION,   // Configuration
  APIWARE,         // APIware_t
  SOCKETWARE,      // Socketware_t
  PERIODICS,       // Periodics_t
  [SESSION_CLIENT] // [App_t] (child components)
)

// Initialize the Sockets, API, Periodics, and Child-Components
StreamApp.initialize()

// Launch the application
StreamApp.run()
