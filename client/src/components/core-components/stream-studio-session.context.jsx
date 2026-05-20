// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Stream route session metrics + host studio controls shared between the stage and Info panel.

/* eslint-disable react/prop-types */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { STREAM_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { humanReadableIdConvert } from '../../scripts/global.js'

const StreamStudioSessionContext = createContext(null)

export function StreamStudioSessionProvider ({
  children,
  active,
  streamSessionContentKey,
  streamPresenceAck,
  posterUuid,
  onWatchSecondsDepleted
}) {
  const [streamViewerUuids, setStreamViewerUuids] = useState([])
  const [streamIsLive, setStreamIsLive] = useState(false)
  const [streamLiveStartedAtMs, setStreamLiveStartedAtMs] = useState(null)
  const [publisherStudio, setPublisherStudio] = useState(null)
  const [audioAssignments, setAudioAssignments] = useState({})
  const [audioMasterVolume, setAudioMasterVolume] = useState(1)
  const [audioTrackVolumes, setAudioTrackVolumes] = useState({})
  const publisherStudioRef = useRef(null)

  useEffect(() => {
    setStreamLiveStartedAtMs(null)
    setAudioAssignments({})
    setAudioMasterVolume(1)
    setAudioTrackVolumes({})
  }, [streamSessionContentKey])

  useEffect(() => {
    if (!active) return
    if (streamIsLive) {
      setStreamLiveStartedAtMs(prev => (prev == null ? Date.now() : prev))
    } else {
      setStreamLiveStartedAtMs(null)
    }
  }, [active, streamIsLive])

  useEffect(() => {
    if (!active) {
      setStreamViewerUuids([])
      setStreamIsLive(false)
      setStreamLiveStartedAtMs(null)
      publisherStudioRef.current = null
      setPublisherStudio(null)
      setAudioAssignments({})
      setAudioMasterVolume(1)
      setAudioTrackVolumes({})
      return
    }
    const uuids = streamPresenceAck?.data?.connected_uuids
    if (Array.isArray(uuids)) setStreamViewerUuids(uuids)
  }, [active, streamPresenceAck])

  const syncStreamViewerPresence = useCallback((payload = {}) => {
    const nextViewerUuids = payload?.data?.connected_uuids || []
    setStreamViewerUuids(nextViewerUuids)
  }, [])

  useEffect(() => {
    if (!active) return undefined

    const handleStreamJoin = payload => { syncStreamViewerPresence(payload) }
    const handleStreamLeave = payload => { syncStreamViewerPresence(payload) }
    const handleWatchSecondsDepleted = _ => {
      setStreamViewerUuids([])
      setStreamIsLive(false)
      onWatchSecondsDepleted?.()
    }

    STREAM_SOCKET?.on('join#stream-ack', handleStreamJoin)
    STREAM_SOCKET?.on('leave#stream-ack', handleStreamLeave)
    STREAM_SOCKET?.on('watch-seconds-depleted', handleWatchSecondsDepleted)

    return () => {
      STREAM_SOCKET?.off('join#stream-ack', handleStreamJoin)
      STREAM_SOCKET?.off('leave#stream-ack', handleStreamLeave)
      STREAM_SOCKET?.off('watch-seconds-depleted', handleWatchSecondsDepleted)
    }
  }, [active, syncStreamViewerPresence, onWatchSecondsDepleted])

  const reportLiveStatus = useCallback((isLive) => {
    setStreamIsLive(Boolean(isLive))
  }, [])

  const registerPublisherStudio = useCallback((api) => {
    publisherStudioRef.current = api
    setPublisherStudio(api)
    return () => {
      if (publisherStudioRef.current === api) {
        publisherStudioRef.current = null
        setPublisherStudio(null)
      }
    }
  }, [])

  const opHuman = humanReadableIdConvert(posterUuid)

  const liveViewerCountExcludingOp = useMemo(() => {
    const excluded = new Set([opHuman].filter(Boolean))
    return streamViewerUuids.filter(u => !excluded.has(humanReadableIdConvert(u))).length
  }, [streamViewerUuids, opHuman])

  const value = useMemo(() => ({
    active,
    streamViewerUuids,
    liveViewerCountExcludingOp,
    streamIsLive,
    streamLiveStartedAtMs,
    reportLiveStatus,
    registerPublisherStudio,
    publisherStudio,
    audioAssignments,
    setAudioAssignments,
    audioMasterVolume,
    setAudioMasterVolume,
    audioTrackVolumes,
    setAudioTrackVolumes
  }), [
    active,
    streamViewerUuids,
    liveViewerCountExcludingOp,
    streamIsLive,
    streamLiveStartedAtMs,
    reportLiveStatus,
    registerPublisherStudio,
    publisherStudio,
    audioAssignments,
    audioMasterVolume,
    audioTrackVolumes
  ])

  return (
    <StreamStudioSessionContext.Provider value={value}>
      {children}
    </StreamStudioSessionContext.Provider>
  )
}

export function useStreamStudioSessionOptional () {
  return useContext(StreamStudioSessionContext)
}
