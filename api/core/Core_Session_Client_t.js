// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { LogInfo }      from './ps_modules/LogMessage_t.js'
import Session_Client_t from './ps_modules/Session_Client_t.js'
import * as EI_t        from './ps_modules/EventIdentifier_t.js'

const __filename = 'Core_Session_Client_t.js'

/**
 * Core Session Client - Socket.IO client for Core node to communicate with Session node
 * 
 * This class extends Session_Client_t to provide socket event handlers for the Core microservice
 * to communicate with the Session node. It handles App Invite Code (AIC) creation and
 * Session Batch Data (SBD) synchronization.
 * 
 * @class Core_Session_Client_t
 * @extends {Session_Client_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Cards, Users, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData, etc.)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.parentComp - Parent component reference (Session node)
 * 
 * @example
 * const coreSessionClient = new Core_Session_Client_t({
 *   meta: { name: 'Core', ip: '127.0.0.1', port: 3001, rootDir: '/path/to/core' },
 *   storage: { Cards: [], Users: [] },
 *   cache: { SessionBatchData: {} },
 *   drivers: { socket: io },
 *   parentComp: sessionNode
 * })
 */
export default
class Core_Session_Client_t extends Session_Client_t {
  /**
   * Creates an instance of Core_Session_Client_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig) { super(appConfig) }

  /**
   * Initializes the Core Session Client
   * 
   * Registers all socket event handlers for Core-to-Session communication.
   * 
   * @returns {void}
   */
  initialize()
  { this.perform_Registrations() }

  /**
   * Registers socket event handlers for Core node
   * 
   * Registers the following events:
   * - `create#aic`: Creates App Invite Code (AIC) documents in Session node
   * - `query.all#sbd-ack`: Receives Session Batch Data synchronization updates
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers socket event listeners via super.registerEvent()
   * - Logs registration start and completion
   */
  perform_Registrations()
  {
    LogInfo(this.appConfig.meta.name, __filename, 'Performing Core_Session_Client socket.on event registrations...')

    super.registerEvent(socket=>socket.on('create#aic',        (data,callback)=>this.handle_Create(socket, EI_t.SPEC_AIC, data, callback)))
    super.registerEvent(socket=>socket.on('query.all#sbd-ack', (data)=>this.handle_queryAck(EI_t.SPEC_SBD, data)))

    LogInfo(this.appConfig.meta.name, __filename, 'Core_Session_Client socket.on event registrations complete.')
  }
}
