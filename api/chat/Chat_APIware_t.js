// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import APIware_t from './ps_modules/APIware_t.js'

/**
 * Chat APIware - HTTP endpoint handler for Chat node
 * 
 * This class extends APIware_t to provide HTTP endpoint registration for the Chat microservice.
 * Currently, this is a minimal implementation that inherits all functionality from the base
 * APIware_t class. Future implementations may override register_Endpoints() to add Chat-specific
 * HTTP endpoints.
 * 
 * @class Chat_APIware_t
 * @extends {APIware_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Cards, Chats, Users, etc.)
 * @param {Object} appConfig.cache - In-memory cache (SessionBatchData, etc.)
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.registrations - Event and endpoint registrations
 * 
 * @example
 * const chatAPIware = new Chat_APIware_t({
 *   meta: { name: 'Chat', ip: '127.0.0.1', port: 3003, rootDir: '/path/to/chat' },
 *   storage: { Cards: [], Chats: [], Users: [] },
 *   cache: {},
 *   drivers: { socket: io, http: http },
 *   registrations: { events: [], endpoints: [], periodics: [] }
 * })
 */
export default
class Chat_APIware_t extends APIware_t {
  /**
   * Creates an instance of Chat_APIware_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig)
  {
    super(appConfig)
  }
}
