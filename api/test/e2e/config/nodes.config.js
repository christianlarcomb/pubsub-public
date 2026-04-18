// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

export const NODES = {
  CORE: {
    name: 'Core',
    port: 43000,
    url: 'http://core:43000'
  },
  SESSION: {
    name: 'Session',
    port: 43050,
    url: 'http://session:43050'
  },
  MDBIN: {
    name: 'MDBIN',
    port: 43020,
    url: 'http://mdbin:43020'
  },
  CRYPTO: {
    name: 'Crypto',
    port: 43030,
    url: 'http://crypto:43030'
  },
  CHAT: {
    name: 'Chat',
    port: 43060,
    url: 'http://chat:43060'
  },
  STREAM: {
    name: 'Stream',
    port: 43010, // Using internal port/proxy port logic. 
                 // Note: Docker compose maps 43011->43010 via proxy. 
                 // Direct access might be via 43060 (conflict?) or 43010 (if exposed).
                 // Using 43010 for now.
    url: 'http://stream:43010'
  },
  PAYIN: {
    name: 'PayIn',
    port: 43070,
    url: 'http://payin:43070'
  },
  CDNIN: {
    name: 'CDNIN',
    port: 43040,
    url: 'http://cdnin:43040'
  },
  CDN: {
    name: 'CDN',
    port: 43090,
    url: 'http://cdn:43090'
  }
}
