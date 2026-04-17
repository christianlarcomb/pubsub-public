// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

const SERVICE_CONFIG = {
  core: {
    envPortKey: 'REACT_APP_API_CORE_PORT',
    publicSubdomain: 'core'
  },
  stream: {
    envPortKey: 'REACT_APP_API_STREAM_PORT',
    publicSubdomain: 'stream'
  },
  session: {
    envPortKey: 'REACT_APP_API_SESSION_PORT',
    publicSubdomain: 'session'
  },
  chat: {
    envPortKey: 'REACT_APP_API_CHAT_PORT',
    publicSubdomain: 'chat'
  },
  cdn: {
    envPortKey: 'REACT_APP_API_CDN_PORT',
    publicSubdomain: 'cdn'
  }
}

const normalizePort = (proto, port) => {
  if (!port) return ''
  if ((proto === 'https' || proto === 'wss') && port === '443') return ''
  if ((proto === 'http' || proto === 'ws') && port === '80') return ''

  return `:${port}`
}

const getBrowserLocation = () => (typeof window === 'undefined' ? undefined : window.location)
const normalizeHost = host => host?.trim().toLowerCase()

const getServiceConfig = service => {
  const serviceConfig = SERVICE_CONFIG[service]

  if (!serviceConfig) {
    throw new Error(`Unknown service: ${service}`)
  }

  return serviceConfig
}

export const getRuntimeMode = () => {
  const browserLocation = getBrowserLocation()
  const currentHost = normalizeHost(browserLocation?.hostname)
  const publicHost = normalizeHost(process.env.REACT_APP_PUBLIC_HOST)
  const privateHost = normalizeHost(process.env.REACT_APP_PRIVATE_HOST)

  if (!currentHost) {
    throw new Error('Client host unavailable')
  }

  if (currentHost && publicHost && currentHost === publicHost) {
    return 'public'
  }

  if (currentHost && privateHost && currentHost === privateHost) {
    return 'private'
  }

  throw new Error(`Untrusted client host: ${browserLocation?.hostname || 'unknown'}`)
}

const getPrivateOriginParts = service => {
  return {
    host: process.env.REACT_APP_PRIVATE_HOST,
    port: process.env[getServiceConfig(service).envPortKey]
  }
}

const getRuntimeProto = channel => {
  const browserLocation = getBrowserLocation()

  if (browserLocation?.protocol === 'https:') {
    return channel === 'socket' ? 'wss' : 'https'
  }

  if (browserLocation?.protocol === 'http:') {
    return channel === 'socket' ? 'ws' : 'http'
  }

  return channel === 'socket'
    ? process.env.REACT_APP_SOCKET_PROTO
    : process.env.REACT_APP_API_PROTO
}

const buildOrigin = (channel, service) => {
  const proto = getRuntimeProto(channel)
  const { publicSubdomain } = getServiceConfig(service)
  const runtimeMode = getRuntimeMode()

  if (runtimeMode === 'public') {
    return `${proto}://${publicSubdomain}.${process.env.REACT_APP_PUBLIC_HOST}${normalizePort(proto, proto === 'https' || proto === 'wss' ? '443' : '80')}`
  }

  const { host, port } = getPrivateOriginParts(service)

  return `${proto}://${host}${normalizePort(proto, port)}`
}

export const buildApiOrigin = service => buildOrigin('api', service)
export const buildSocketOrigin = service => buildOrigin('socket', service)
export const buildApiUrl = (service, path = '') => `${buildApiOrigin(service)}${path}`
