// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// App essential includes
import App_t                from './ps_modules/App_t.js'
import Session_Socketware_t from './Session_Socketware_t.js'
import Session_APIware_t    from './Session_APIware_t.js'
import Session_Periodics_t  from './Session_Periodics_t.js'
// Environment configuration include
/* eslint-disable-next-line no-unused-vars */
import dotenv               from 'dotenv/config'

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
    name:    'Session',
    ip:      process.env.API_SESSION_ADDR,
    port:    parseInt(process.env.API_SESSION_PORT)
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
      withCredentials: true, // Allows non-same-origin requests to append addition headers
      cors: {
        origin: process.env.NODE_ENV === 'release' || process.env.NODE_ENV === 'release-candidate' ? SOCKET_CORS_ORIGINS : '*',
        allowedHeaders: ['sjwt_token', 'content_id', 'tag'],
        credentials: true
      },
      transports: ['websocket', 'polling']
    },
    api: undefined
  },

  // Global Flags for Conditional Processing
  flags: {
    deferAuth:                   false, // Leave authentication processing to the Session Node (this is Session node)
    contentAvailabilityCheckBypass: true,  // Session does not require Content checks // TODO: deprecate this
    hydrationChecks: { users: true }
  },

  // Dynamic Registration of Events, Endpoints, Periodic Callbacks, etc.
  registrations: {
    events:    [], // Dynamic event handler registration
    periodics: [], // Dynamic periodic callback registration
    endpoints: [], // Dynamic endpoints handler registration
  },

  // Application Essential Storage
  storage: {
    Connections: [], // Actively connected users.
    Users:       [], // All (truncated) User MDB Documents (cache)
    Content:     [], // All Content created and available via Session node. + Message Appends.
    Engagements: [], // Content like/dislike relationship documents.
    Followings:  [], // User follow relationship documents.
    Reports:     [], // All user generated Reports on content on the platform for users, content, messages, etc.
    Suggestions: [] // All user generated appliation improvement suggestions.
  },

  cache: {
    SessionBatchData: {} // Session batch data: uuid -> { hash, devices: { [suid]: deviceMeta } }, max 3 devices per user
  }
}

// API Handler
const APIWARE = new Session_APIware_t(CONFIGURATION)

// Socket Handler
const SOCKETWARE = new Session_Socketware_t(CONFIGURATION)

// Periodic Handler
const PERIODICS = new Session_Periodics_t(CONFIGURATION, SOCKETWARE)

// Session App Construction
const SessionApp = new App_t (
  CONFIGURATION, // Configuration
  APIWARE,       // APIware_t
  SOCKETWARE,    // Socketware_t
  PERIODICS,     // Periodics_t
  undefined      // [App_t] (child components)
)

// Initialize the Sockets, API, Periodics, and Child-Components
SessionApp.initialize()

// Launch the application
SessionApp.run()
