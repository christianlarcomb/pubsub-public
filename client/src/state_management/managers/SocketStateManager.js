// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import SocketClient from '../../scripts/SocketClient.js'
import { buildSocketOrigin } from '../../scripts/buildServiceUrl.js'

const SOCKET_ADDRS = [
  buildSocketOrigin('session'),
  buildSocketOrigin('stream'),
  buildSocketOrigin('chat')
]

// Defining Socket Variables
export let SESSION_SOCKET
export let STREAM_SOCKET
export let CHAT_SOCKET

// Defining sockets on live mode
if (process.env.REACT_APP_DATA_MODE === 'LIVE') {
  SESSION_SOCKET = new SocketClient(SOCKET_ADDRS[0], {
    reconnection: true,
    transports: ['websocket'],
    autoConnect: false,
    withCredentials: true
  })
  STREAM_SOCKET = new SocketClient(SOCKET_ADDRS[1], {
    reconnection: true,
    transports: ['websocket'],
    autoConnect: false,
    withCredentials: true
  })
  CHAT_SOCKET = new SocketClient(SOCKET_ADDRS[2], {
    reconnection: true,
    transports: ['websocket'],
    autoConnect: false,
    withCredentials: true
  })
}
