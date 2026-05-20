// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// useLayoutSync.js
import { useEffect, useRef, useState, useCallback } from 'react'
import { STREAM_SOCKET } from '../managers/SocketStateManager.js'

const LAYOUT_UPDATE_EVENT     = 'update#layout'
const LAYOUT_UPDATE_ACK_EVENT = 'update#layout-ack'
const LAYOUT_FETCH_EVENT      = 'fetch#layout'
const DEBOUNCE_MS  = 150

/**
 * useSendLayout
 * - OP-only broadcaster: watches `layoutMap` and emits debounced updates
 *
 * Params:
 *   isContentJoined : boolean
 *   isOP         : boolean
 *   layoutMap    : { [slotId]: "cam-0" | "mic-0" | "screen-0" }
 *
 * Returns:
 *   { emitNow, lastSentAt }
 */
export function useSendLayout({
  isContentJoined = false,
  isOP = false,
  layoutMap = {},
  layouts = [],
  audioSettings = {}
})
{
  const lastSentRef = useRef(0)
  const timerRef = useRef(null)

  const canBroadcast = isContentJoined && isOP

  const emit = useCallback((layouts, layoutMap, audioSettings) => {
    if (!canBroadcast) return
    if (layouts[0] === undefined && layouts[1] === undefined) return

    try {
      const payload = { layouts, layoutMap, audioSettings }
      STREAM_SOCKET?.emit?.(LAYOUT_UPDATE_EVENT, payload)
    } catch {}
  }, [canBroadcast])

  // initial emit when join/role status flips true
  useEffect(() => {
    if (canBroadcast) {
      emit(layouts, layoutMap, audioSettings)
      lastSentRef.current = Date.now()
    }
  }, [canBroadcast, layoutMap, layouts, audioSettings, emit])

  // watch layout changes → debounce before sending
  useEffect(() => {
    if (!canBroadcast) return
    if (timerRef.current) clearTimeout(timerRef.current)

    timerRef.current = setTimeout(() => {
      emit(layouts, layoutMap, audioSettings)
      lastSentRef.current = Date.now()
      timerRef.current = null
    }, DEBOUNCE_MS)

    return () => timerRef.current && clearTimeout(timerRef.current)
  }, [layoutMap, layouts, audioSettings, canBroadcast, emit])

  return { lastSentAt: lastSentRef.current }
}

export function useReceiveLayout({ isContentJoined, isOP })
{
  const [remoteLayoutMap, setRemoteLayoutMap] = useState({})
  const [remoteLayouts, setRemoteLayouts] = useState([])
  const [remoteAudioSettings, setRemoteAudioSettings] = useState({})

  const remLayMap = useRef(null)
  const remLayArr = useRef(null)
  const remAudioSettings = useRef(null)

  useEffect(() => {remLayMap.current = remoteLayoutMap}, [remoteLayoutMap])
  useEffect(() => {remLayArr.current = remoteLayouts}, [remoteLayouts])
  useEffect(() => {remAudioSettings.current = remoteAudioSettings}, [remoteAudioSettings])

  // fetch initial layout on join (viewers only)
  useEffect(() => {
    if (!isContentJoined || isOP || !STREAM_SOCKET) return

    STREAM_SOCKET.emit(LAYOUT_FETCH_EVENT, {}, (payload) => {
      const { success, data } = payload

      if (!success) {
        setRemoteLayoutMap({})
        return
      }

      if (data && typeof data === 'object') {
        const { layoutMap, layouts, audioSettings = {} } = payload.data

        let remoteAsString = JSON.stringify(remLayMap?.current)
        let localAsString = JSON.stringify(layoutMap)
        if (remoteAsString !== localAsString) {
          setRemoteLayoutMap(layoutMap)
        }

        remoteAsString = JSON.stringify(remLayArr?.current)
        localAsString = JSON.stringify(layouts)
        if (remoteAsString !== localAsString) {
          setRemoteLayouts(layouts)
        }

        remoteAsString = JSON.stringify(remAudioSettings?.current)
        localAsString = JSON.stringify(audioSettings)
        if (remoteAsString !== localAsString) {
          setRemoteAudioSettings(audioSettings)
        }
      }
    })
  }, [isContentJoined, isOP])

  // subscribe to live updates (viewers only)
  useEffect(() => {
    const handler = (payload) => {
      // if (!isContentJoined || isOP || !STREAM_SOCKET) return

      if (payload && typeof payload === 'object') 
      {
        const { layoutMap, layouts, audioSettings = {} } = payload.data

        let remoteAsString = JSON.stringify(remLayMap?.current)
        let localAsString = JSON.stringify(layoutMap)
        if (remoteAsString !== localAsString) {
          setRemoteLayoutMap(layoutMap)
        }

        remoteAsString = JSON.stringify(remLayArr?.current)
        localAsString = JSON.stringify(layouts)
        if (remoteAsString !== localAsString) {
          setRemoteLayouts(layouts)
        }

        remoteAsString = JSON.stringify(remAudioSettings?.current)
        localAsString = JSON.stringify(audioSettings)
        if (remoteAsString !== localAsString) {
          setRemoteAudioSettings(audioSettings)
        }
      }
    }

    STREAM_SOCKET?.on(LAYOUT_UPDATE_ACK_EVENT, handler)
    return () => STREAM_SOCKET?.off(LAYOUT_UPDATE_ACK_EVENT, handler)
  }, [])

  return { remoteLayoutMap, remoteLayouts, remoteAudioSettings }
}
