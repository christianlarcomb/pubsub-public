// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { useEffect, useRef, useCallback, useState } from 'react'

export default function MediaStateManager () {
  const [selected, setSelected] = useState({ audioInputs: [], audioOutputs: [], videoInputs: [] })
  const [available, setAvailable] = useState({ audioInputs: [], audioOutputs: [], videoInputs: [] })
  const [perms, setPerms] = useState({ hasMicrophonePerms: 'prompt', hasCameraPerms: 'prompt' })
  const currentStreamRef = useRef(null)

  const EMPTY = [{ deviceId: 'NO_DEVICES', label: 'no devices available…', kind: 'none' }]
  const PERMS_NEEDED = [{ deviceId: 'PERMS_NEEDED', label: 'permissions needed…', kind: 'none' }]

  const queryPerm = async name => {
    if (!navigator?.permissions?.query) return 'prompt'
    try { return (await navigator.permissions.query({ name })).state } catch { return 'prompt' }
  }

  const mapDevices = (all, kind) => {
    const list = all.filter(d => d.kind === kind && d.deviceId && d.deviceId !== 'default')
    return list.length ? list : EMPTY
  }

  const refresh = useCallback(async () => {
    if (!navigator?.mediaDevices?.enumerateDevices) return
    const [micPerm, camPerm] = await Promise.all([queryPerm('microphone'), queryPerm('camera')])
    setPerms({ hasMicrophonePerms: micPerm, hasCameraPerms: camPerm })

    const all = await navigator.mediaDevices.enumerateDevices()
    let audioInputs = mapDevices(all, 'audioinput')
    let audioOutputs = mapDevices(all, 'audiooutput')
    let videoInputs  = mapDevices(all, 'videoinput')

    if (micPerm !== 'granted') { audioInputs = PERMS_NEEDED; audioOutputs = PERMS_NEEDED }
    if (camPerm !== 'granted') { videoInputs = PERMS_NEEDED }

    setAvailable({ audioInputs, audioOutputs, videoInputs }) // no auto-selects here
  }, [])

  const requestPermissions = useCallback(async ({ audio = true, video = true } = {}) => {
    if (!navigator?.mediaDevices?.getUserMedia) return
    try { 
      await navigator.mediaDevices.getUserMedia({ audio: !!audio, video: !!video }) 
    } catch {} 
    finally { await refresh() } // update perms + lists after user action
  }, [refresh])

  const stopStream = useCallback(() => {
    const s = currentStreamRef.current
    if (!s) return
    s.getTracks().forEach(t => t.stop())
    currentStreamRef.current = null
  }, [])

  const getStream = useCallback(async ({ take = 'first' } = {}) => {
    if (!navigator?.mediaDevices?.getUserMedia) return null
    const micIds  = selected.audioInputs.map(d => d.deviceId).filter(id => id && id !== 'PERMS_NEEDED')
    const camIds  = selected.videoInputs.map(d => d.deviceId).filter(id => id && id !== 'PERMS_NEEDED')
    const canAudio = perms.hasMicrophonePerms === 'granted' && micIds.length
    const canVideo = perms.hasCameraPerms === 'granted' && camIds.length

    if (take === 'all') {
      const audio = canAudio ? await Promise.all(micIds.map(id =>
        navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id } }, video: false })
      )) : []
      const video = canVideo ? await Promise.all(camIds.map(id =>
        navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: id } }, audio: false })
      )) : []
      return { audio, video }
    }

    if (!canAudio && !canVideo) return null
    stopStream()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: canAudio ? { deviceId: { exact: micIds[0] } } : false,
      video: canVideo ? { deviceId: { exact: camIds[0] } } : false
    })
    currentStreamRef.current = stream
    return stream
  }, [perms, selected, stopStream])

  // initial + devicechange
  useEffect(() => {
    refresh()
    const onChange = () => refresh()
    navigator?.mediaDevices?.addEventListener?.('devicechange', onChange)
    return () => {
      navigator?.mediaDevices?.removeEventListener?.('devicechange', onChange)
      stopStream()
    }
  }, [refresh, stopStream])

  // prune selections when availability changes (no auto-adding)
  useEffect(() => {
    const ids = k => new Set((available[k] || []).map(d => d.deviceId))
    setSelected(prev => ({
      audioInputs:  prev.audioInputs.filter(d  => ids('audioInputs').has(d.deviceId)),
      audioOutputs: prev.audioOutputs.filter(d => ids('audioOutputs').has(d.deviceId)),
      videoInputs:  prev.videoInputs.filter(d  => ids('videoInputs').has(d.deviceId))
    }))
  }, [available])

  const ready = perms.hasCameraPerms === 'granted' || perms.hasMicrophonePerms === 'granted'

  // multi-select helpers (user-driven)
  const keyFor = kind => kind === 'audioinput' ? 'audioInputs' : kind === 'audiooutput' ? 'audioOutputs' : 'videoInputs'
  const addSelected = (kind, device) => setSelected(p => {
    const k = keyFor(kind); if ((p[k]||[]).some(d => d.deviceId === device.deviceId)) return p
    return { ...p, [k]: [...(p[k]||[]), device] }
  })
  const removeSelected = (kind, deviceId) => setSelected(p => {
    const k = keyFor(kind); return { ...p, [k]: (p[k]||[]).filter(d => d.deviceId !== deviceId) }
  })
  const clearSelected = kind => setSelected(p => ({ ...p, [keyFor(kind)]: [] }))

  return [
    ready,
    { perms, available, selected },
    { requestPermissions, getStream, stopStream, refresh, setSelected, addSelected, removeSelected, clearSelected }
  ]
}
