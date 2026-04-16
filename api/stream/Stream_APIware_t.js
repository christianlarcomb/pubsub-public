// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t from './ps_modules/APIware_t.js'

/**
 * Stream APIware - HTTP endpoint handler for Stream node
 * 
 * This class extends APIware_t to provide HTTP endpoint registration for the Stream microservice.
 * Currently, this is a minimal implementation that inherits all functionality from the base
 * APIware_t class. Future implementations may override register_Endpoints() to add Stream-specific
 * HTTP endpoints for data retrieval and stream management.
 * 
 * @class Stream_APIware_t
 * @extends {APIware_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Cards, Streams, Users, WatchSeconds, Layouts, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData, etc.)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.registrations - Event and endpoint registrations
 * 
 * @example
 * const streamAPIware = new Stream_APIware_t({
 *   meta: { name: 'Stream', ip: '127.0.0.1', port: 3005, rootDir: '/path/to/stream' },
 *   storage: { Cards: [], Streams: [], Users: [], WatchSeconds: new Map(), Layouts: [] },
 *   cache: {},
 *   drivers: { socket: io, http: http },
 *   registrations: { events: [], endpoints: [], periodics: [] }
 * })
 */
export default
class Stream_APIware_t extends APIware_t {
  /**
   * Creates an instance of Stream_APIware_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig)
  {
    super(appConfig)
  }

  // TODO: Override registration in the future to include more calls such as data retrieval
}