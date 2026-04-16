// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * Primary application orchestrator component
 * 
 * The App_t class serves as the main container and orchestrator for PubSub nodes.
 * It manages the lifecycle of APIware (HTTP/HTTPS endpoints), Socketware (Socket.IO),
 * periodic tasks, and child application components. All components are initialized
 * and started through this class.
 * 
 * @class App_t
 */
export default
class App_t {
  /**
   * Creates a new App_t instance
   * 
   * @param {Object} [Configuration] - Application configuration object
   * @param {Object} [Apiware_t] - APIware instance for HTTP/HTTPS endpoints
   * @param {Object} [Socketware_t] - Socketware instance for Socket.IO communication
   * @param {Object} [PeriodicHandler] - Periodic task scheduler instance
   * @param {Array<App_t>} [ChildrenApps] - Array of child application instances
   * 
   * @sideeffects
   * - Writes to: Configuration.parentComp (sets reference to this App_t instance)
   */
  constructor (
    Configuration      = undefined,
    Apiware_t          = undefined,
    Socketware_t       = undefined,
    PeriodicHandler    = undefined,
    ChildrenApps       = undefined
  ) {
    this.appConfig       = Configuration
    this.apiWare         = Apiware_t
    this.socketWare      = Socketware_t
    this.periodicHandler = PeriodicHandler
    this.childrenApps    = ChildrenApps

    this.appConfig.parentComp = this
  }

  /**
   * Initializes all application components
   * 
   * Initializes Socketware, APIware, child applications, and periodic handlers
   * in the correct order. This method should be called before `run()`.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls initialize() on: socketWare, apiWare, each childApp, periodicHandler
   */
  initialize ()
  {
    // Initializing the Socketware
    this.socketWare?.initialize()

    // Initializing the Apiware
    this.apiWare?.initialize()

    // Initializing each child-components
    this.childrenApps?.forEach(childApp => childApp?.initialize())

    // Initialize Periodic Registrations
    this.periodicHandler?.initialize()
  }

  /**
   * Starts all application components
   * 
   * Starts listening on HTTP/HTTPS endpoints, Socket.IO connections, child
   * applications, and periodic tasks. This method should be called after
   * `initialize()`.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls listen() on: socketWare, apiWare, each childApp
   * - Calls startAllPeriodics() on: periodicHandler
   */
  run ()
  {
    // Run Sockets
    this.socketWare?.listen()
    
    // Run API
    this.apiWare?.listen()

    // Run each child-component
    this.childrenApps?.forEach(childApp => childApp?.listen())

    // Run Periodics
    this.periodicHandler?.startAllPeriodics()
  }
}