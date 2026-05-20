// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// MediaProvider.jsx
import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react'
import PropTypes from 'prop-types'
import MediaStateManager from '../managers/MediaStateManager.js'
import { createCaptureManager } from '../../scripts/createCaptureManager.js'
import { STREAM_SOCKET } from '../managers/SocketStateManager.js'

const MediaCtx = createContext(null)

export function MediaProvider({ children }) {
  const [ready, state, api] = MediaStateManager()
  const mgrRef = useRef(null)

  useEffect(() => {
    mgrRef.current = createCaptureManager({ socket: STREAM_SOCKET })

    // debug
    // window.cm = mgrRef.current

    return () => {
      mgrRef.current?.stopAll?.()
      STREAM_SOCKET?.disconnect?.()
    }
  }, [])

  // actions never need to change identity
  const actions = useMemo(() => ({
    // device/perms ops
    requestPermissions: api.requestPermissions,
    refreshDevices: api.refresh,
    setSelected: api.setSelected,
    addSelected: api.addSelected,
    removeSelected: api.removeSelected,
    clearSelected: api.clearSelected,

    // capture manager passthroughs
    addVideo: (...a) => mgrRef.current?.addVideo(...a),
    addAudio: (...a) => mgrRef.current?.addAudio(...a),
    removeSource: (...a) => mgrRef.current?.removeSource(...a),
    setMix: (...a) => mgrRef.current?.setMix(...a),
    setSourceVolume: (...a) => mgrRef.current?.setSourceVolume(...a),
    publish: (...a) => mgrRef.current?.publish(...a),
    end: (...a) => mgrRef.current?.end(...a),
    pause: (...a) => mgrRef.current?.pause(...a),
    resume: (...a) => mgrRef.current?.resume(...a),
    switchDevice: (...a) => mgrRef.current?.switchDevice(...a),
    listProducers: (...a) => mgrRef.current?.listProducers(...a),
    consume: (...a) => mgrRef.current?.consume(...a),
    setPreferredLayers: (...a) => mgrRef.current?.setPreferredLayers(...a),
    listLocalTags: () => mgrRef.current?.listLocalTags() || [],
    getSource: (...a) => mgrRef.current?.getSource(...a),
    stopAll: () => mgrRef.current?.stopAll?.(),
    ensurePlaying: (...a) => mgrRef.current?.ensurePlaying(...a),
    getStreamStats: (...a) => mgrRef.current?.getStreamStats(...a)
  }), [api])

  // value only changes when these top-level refs change
  const value = useMemo(() => ({
    ready,
    perms: state.perms,           // { hasMicrophonePerms, hasCameraPerms }
    available: state.available,   // { audioInputs[], audioOutputs[], videoInputs[] }
    selected: state.selected,     // { audioInputs[], audioOutputs[], videoInputs[] }
    ...actions
  }), [ready, state.perms, state.available, state.selected, actions])

  return <MediaCtx.Provider value={value}>{children}</MediaCtx.Provider>
}

MediaProvider.propTypes = { children: PropTypes.node }

export const useMedia = () => {
  const v = useContext(MediaCtx)
  if (!v) throw new Error('useMedia must be used inside <MediaProvider>')
  return v
}
