// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// useStreamSync.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMedia } from '../contexts/MediaContextProvider.js'
import { STREAM_SOCKET } from '../managers/SocketStateManager.js'

/**
 * useSendStreams
 * Self-contained local stream mgmt + publishing.
 *
 * Params:
 *   isOP: boolean
 *   slotAssignments: { [slotId]: { kind, deviceId?, label? } }
 *
 * Returns:
 *   { startPublishing, stopPublishing, isPublishing, slotStreamsLocal }
 */
export function useSendStreams({ isOP, slotAssignments = {} }) {
  const {
    addAudio, addVideo, addShare, removeSource,
    setMix, publish, end, listLocalTags, stopAll, getSource
  } = useMedia()

  const [isPublishing, setIsPublishing] = useState(false)
  const [slotStreamsLocal, setSlotStreamsLocal] = useState({})

  const streamsRef = useRef({})
  useEffect(() => { streamsRef.current = slotStreamsLocal }, [slotStreamsLocal])

  // mark which streams are locally preview-owned (important!)
  const previewSet = useRef(new WeakSet())

  const assignKey = (a) => {
    if (!a) return null
    const kind  = (a.kind  || '').toLowerCase()
    const dev   = (a.deviceId || '').toLowerCase()
    const label = (a.label || '').toLowerCase()
    return `${kind}:${dev || label}`
  }

  // stable tag generation per device
  const tagByDeviceRef = useRef(new Map())
  const countersRef = useRef({ cam: 0, mic: 0, screen: 0 })
  const stableTag = useCallback((kind, deviceKey) => {
    const k = `${kind}:${deviceKey ?? ''}`
    let t = tagByDeviceRef.current.get(k)
    if (!t) {
      const idx = (countersRef.current[kind] ?? 0)
      countersRef.current[kind] = idx + 1
      t = `${kind}-${idx}`
      tagByDeviceRef.current.set(k, t)
    }
    return t
  }, [])

  // build deterministic desired mapping
  const desired = useMemo(() => {
    const entries = Object.entries(slotAssignments || {})
    const micTags = []
    const camTags = []
    const screenTags = []

    for (const [slotId, a] of entries) {
      if (!a?.kind) continue
      const k = (a.kind || '').toLowerCase()

      if (/audio(?!out)/.test(k) && a.deviceId) {
        micTags.push({ slotId, deviceId: a.deviceId, tag: stableTag('mic', a.deviceId), a })
      } else if (/video|cam/.test(k) && a.deviceId) {
        camTags.push({ slotId, deviceId: a.deviceId, tag: stableTag('cam', a.deviceId), a })
      } else if (/display/.test(k)) {
        const key = a.deviceId || a.label || slotId
        screenTags.push({ slotId, label: a.label || '', tag: stableTag('screen', key), a })
      }
    }

    const slotToTag = {}
    micTags.forEach(m => { slotToTag[m.slotId] = m.tag })
    camTags.forEach(c => { slotToTag[c.slotId] = c.tag })
    screenTags.forEach(s => { slotToTag[s.slotId] = s.tag })

    const publishTags = Array.from(new Set([
      ...micTags.map(x => x.tag),
      ...camTags.map(x => x.tag),
      ...screenTags.map(x => x.tag)
    ]))

    const mixInputs = Array.from(new Set([
      ...micTags.map(x => x.tag),
      ...screenTags.map(x => x.tag)
    ]))

    return { micTags, camTags, screenTags, slotToTag, publishTags, mixInputs }
  }, [slotAssignments, stableTag])

  // ---- manage LOCAL preview streams ----
  useEffect(() => {
    let cancelled = false
    const current = streamsRef.current || {}

    const byKey = new Map(
      Object.entries(current)
        .map(([slotId, stream]) => {
          const a = slotAssignments[slotId]
          const k = assignKey(a)
          return k ? [k, { slotId, stream }] : null
        })
        .filter(Boolean)
    )

    const openFor = async (slotId, a) => {
      const kind = (a.kind || '').toLowerCase()
      if (/audio(?!out)/.test(kind)) {
        return await navigator.mediaDevices.getUserMedia({
          audio: a.deviceId ? { deviceId: a.deviceId } : true, video: false
        })
      }
      if (/video|cam/.test(kind)) {
        return await navigator.mediaDevices.getUserMedia({
          video: a.deviceId ? { deviceId: a.deviceId } : true, audio: false
        })
      }
      if (/display/.test(kind)) {
        return await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
      }
      return null
    }

    const reconcile = async () => {
      const next = { ...current }
      const toStop = []

      for (const [slotId, a] of Object.entries(slotAssignments)) {
        if (!a) continue
        if (next[slotId]) continue
        const k = assignKey(a); if (!k) continue

        const found = byKey.get(k)
        if (found && found.slotId !== slotId) {
          next[slotId] = found.stream
          delete next[found.slotId]
          byKey.set(k, { slotId, stream: found.stream })
          continue
        }

        // add preview streams to WeakSet so we know they're safe to stop later
        try {
          const stream = await openFor(slotId, a)
          if (stream) {
            previewSet.current.add(stream) // <-- mark preview-owned
            next[slotId] = stream
            byKey.set(k, { slotId, stream })
          }
        } catch {}
      }

      // stop preview streams only (not producer streams)
      for (const [slotId, stream] of Object.entries(next)) {
        if (!slotAssignments[slotId]) {
          toStop.push(stream)
          delete next[slotId]
        }
      }

      if (!cancelled) {
        setSlotStreamsLocal(next)
        toStop.forEach(s => {
          try {
            if (previewSet.current.has(s)) {
              s.getTracks?.().forEach(t => t.stop())
              previewSet.current.delete(s)
            }
          } catch {}
        })
      }
    }

    reconcile()
    return () => { cancelled = true }
  }, [slotAssignments])

  // ---------- start / stop publishing ----------
  const startPublishing = useCallback(async () => {
    if (!isOP || isPublishing) return
    const { camTags, micTags, screenTags, mixInputs, slotToTag } = desired

    const local = new Set(listLocalTags())
    const adds = []

    for (const c of camTags)  if (!local.has(c.tag)) { adds.push(c.tag); await addVideo(c.tag,  { deviceId: c.deviceId }) }
    for (const m of micTags)  if (!local.has(m.tag)) { adds.push(m.tag); await addAudio(m.tag,  { deviceId: m.deviceId }) }
    for (const s of screenTags) if (!local.has(s.tag)) { adds.push(s.tag); await addShare(s.tag, { systemAudio: true }) }

    if (mixInputs.length) await setMix(mixInputs)

    const after = new Set(listLocalTags())
    if (!after.has('audio-mix') && mixInputs.length) adds.push('audio-mix')

    if (adds.length) await publish({ tags: adds })

    // swap previews to manager streams (avoid double capture)
    const next = { ...streamsRef.current }
    for (const [slotId, tag] of Object.entries(slotToTag)) {
      const src = getSource(tag)
      if (src?.stream) next[slotId] = src.stream
    }
    setSlotStreamsLocal(next)

    setIsPublishing(true)
  }, [
    isOP, isPublishing, desired,
    listLocalTags, addVideo, addAudio, addShare,
    setMix, publish, getSource
  ])

  const stopPublishing = useCallback(async () => {
    if (!isOP) return
    try {
      const tags = listLocalTags()
      for (const t of tags) {
        try { await end(t) } catch {}
        try { await removeSource(t) } catch {}
      }
      try { await stopAll() } catch {}
      await publish({ tags: [] })
    } finally {
      setIsPublishing(false)
      // keep previews, or clear if you want:
      // Object.values(streamsRef.current).forEach(s => s?.getTracks?.().forEach(t => t.stop()))
      // setSlotStreamsLocal({})
    }
  }, [isOP, listLocalTags, end, removeSource, stopAll, publish])

  // ---------- publish/mix reconcile (only when capture config changes, NOT layout) ----------
  const runLock = useRef(false)
  const lastCfgRef = useRef({ publishTags: [], mixInputs: [], camKey: [], micKey: [], screenKey: [] })
  const sameArr = (a = [], b = []) => a.length === b.length && a.every((x, i) => x === b[i])

  useEffect(() => {
    if (!isPublishing || !isOP) return

    const { camTags = [], micTags = [], screenTags = [], publishTags = [], mixInputs = [], slotToTag = {} } = desired || {}

    // stable fingerprints for capture config (no slot order dependence)
    const camKey    = camTags.map(x => `${x.tag}:${x.deviceId}`)
    const micKey    = micTags.map(x => `${x.tag}:${x.deviceId}`)
    const screenKey = screenTags.map(x => `${x.tag}:${x.label || ''}`)
    const prev      = lastCfgRef.current

    const changed =
      !sameArr(prev.publishTags, publishTags) ||
      !sameArr(prev.mixInputs,   mixInputs)   ||
      !sameArr(prev.camKey,      camKey)      ||
      !sameArr(prev.micKey,      micKey)      ||
      !sameArr(prev.screenKey,   screenKey)

    if (!changed || runLock.current) {
      // even if capture config didn't change, still refresh previews for layout map
      const next = { ...streamsRef.current }
      for (const [slotId, tag] of Object.entries(slotToTag)) {
        const src = getSource(tag)
        if (src?.stream) next[slotId] = src.stream
      }
      setSlotStreamsLocal(next)
      return
    }

    runLock.current = true
    ;(async () => {
      try {
        const local = new Set(listLocalTags())
        const want  = new Set(publishTags)
        const adds  = []

        for (const c of camTags)    if (!local.has(c.tag)) { adds.push(c.tag); await addVideo(c.tag,  { deviceId: c.deviceId }) }
        for (const m of micTags)    if (!local.has(m.tag)) { adds.push(m.tag); await addAudio(m.tag,  { deviceId: m.deviceId }) }
        for (const s of screenTags) if (!local.has(s.tag)) { adds.push(s.tag); await addShare(s.tag,  { systemAudio: true }) }

        const localArr = Array.from(local)
        const toPrune  = localArr.filter(t => (/^(cam|mic|screen)-\d+$/i.test(t)) && !want.has(t))
        if (toPrune.length) {
          await Promise.all(toPrune.map(async t => { try { await end(t) } catch {}; try { await removeSource(t) } catch {} }))
        }

        if (!sameArr(prev.mixInputs, mixInputs) && mixInputs.length) {
          await setMix(mixInputs)
        }

        if (adds.length) await publish({ tags: adds })

        // refresh previews from manager streams
        const next = { ...streamsRef.current }
        for (const [slotId, tag] of Object.entries(slotToTag)) {
          const src = getSource(tag)
          if (src?.stream) next[slotId] = src.stream
        }
        setSlotStreamsLocal(next)

        lastCfgRef.current = { publishTags: [...publishTags], mixInputs: [...mixInputs], camKey, micKey, screenKey }
      } finally {
        runLock.current = false
      }
    })()
  }, [
    isPublishing, isOP, desired, // guarded by fingerprints
    listLocalTags, addVideo, addAudio, addShare,
    setMix, publish, end, removeSource, getSource
  ])

  return { startPublishing, stopPublishing, isPublishing, slotStreamsLocal }
}

/**
 * useReceiveStreams
 * - polls producers -> consumes by tag -> manages consumer lifecycle
 * - maps consumed streams to slots via provided `layoutMap`
 *
 * Params:
 *   isCardJoined : boolean         (required to start polling/consuming)
 *   layoutMap    : { [slotId]: tag }  (required for slotStreamsRemote)
 *
 * Returns:
 *   slotStreamsByTag  : { [tag]: MediaStream }
 *   slotStreamsRemote : { [slotId]: MediaStream }
 *   producers         : [{ tag, producerId }]
 *   refresh           : () => Promise<void>
 */
// useReceiveStreams.js

const REFRESH_MS_VISIBLE = 1500
const REFRESH_MS_HIDDEN = 10000
const ACCEPT_RE  = /^(cam|mic|screen)-\d+$|^audio-mix$/i

export function useReceiveStreams({ isCardJoined = false, layoutMap = {} }) {
  const shallowEqual = (a, b) => {
    if (a === b) return true
    const ak = Object.keys(a || {}), bk = Object.keys(b || {})
    if (ak.length !== bk.length) return false
    for (let i = 0; i < ak.length; i++) if (a[ak[i]] !== (b || {})[ak[i]]) return false
    return true
  }

  const { listProducers, consume } = useMedia()

  // pid -> { stream, consumer, kind, tag }
  const byPidRef  = useRef(new Map())
  // tag -> pid (newest wins)
  const tagIdxRef = useRef(new Map())
  // pid -> Promise (prevent double consume)
  const inflight  = useRef(new Map())

  const [producers, setProducers] = useState([])
  const [slotStreamsByTag, setSlotStreamsByTag] = useState({})
  const [slotStreamsRemote, setSlotStreamsRemote] = useState({})

  const ssbt = useRef(null)
  const ssbr = useRef(null)

  useEffect(() => { ssbt.current = slotStreamsByTag }, [slotStreamsByTag])
  useEffect(() => { ssbr.current = slotStreamsRemote }, [slotStreamsRemote])

  const acceptTag = useMemo(() => (t) => ACCEPT_RE.test(t || ''), [])

  const layoutKey = useMemo(() => Object.entries(layoutMap || {})
    .sort(([a],[b]) => (a > b ? 1 : -1))
    .map(([k,v]) => `${k}:${v}`).join('|'), [layoutMap])

  const nudgeAllStreams = useCallback(async () => {
    for (const [, rec] of byPidRef.current) { void nudge(rec.consumer) }
  })

  const nudge = useCallback(async (c) => {
    try { await c?.resume?.() } catch {}
    if (c?.kind === 'video') {
      try { await c.requestKeyFrame?.() } catch {}
      if (c.type === 'simulcast') {
        try { await c.setPreferredLayers?.({ spatialLayer: 0, temporalLayer: 0 }) } catch {}
      }
    }
  }, [])

  const snapshotByTag = useCallback(() => {
    const next = {}
    for (const [tag, pid] of tagIdxRef.current) {
      const rec = byPidRef.current.get(pid)
      next[tag] = rec?.stream || null
    }
    const isUpdateReady = !shallowEqual(ssbt?.current, next)
    if (isUpdateReady) {
      setSlotStreamsByTag(next)
    }
  }, [])

  const snapshotBySlot = useCallback(() => {
    const lm = layoutMap && typeof layoutMap === 'object' ? layoutMap : {}
    const next = {}
    for (const [slot, tag] of Object.entries(lm)) {
      const pid = tagIdxRef.current.get(tag)
      const rec = pid && byPidRef.current.get(pid)
      next[slot] = rec?.stream || null
    }
    const isUpdateReady = !shallowEqual(ssbr?.current, next)
    if (isUpdateReady) {
      setSlotStreamsRemote(next)
    }
  }, [layoutMap])

  // single refresh (debounced externally)
  const refresh = useCallback(async () => {
    if (!isCardJoined) return

    let list = []
    try { list = (await listProducers()) || [] } catch {}

    // normalize + sort (order-agnostic compare)
    const wanted = list
      .filter(p => acceptTag(p.tag))
      .map(p => ({ tag: p.tag, producerId: p.producerId, kind: p.kind }))
      .sort((a,b) => a.tag === b.tag
        ? (a.producerId > b.producerId ? 1 : -1)
        : (a.tag > b.tag ? 1 : -1))

    setProducers(prev => {
      const sameLen = prev.length === wanted.length
      const sameAll = sameLen && prev.every((x,i) =>
        x.tag === wanted[i].tag && x.producerId === wanted[i].producerId && x.kind === wanted[i].kind
      )
      return sameAll ? prev : wanted
    })

    // refresh tag index (latest wins)
    tagIdxRef.current.clear()
    const wantedPids = new Set()
    for (const w of wanted) {
      tagIdxRef.current.set(w.tag, w.producerId)
      wantedPids.add(w.producerId)
    }

    // consume new pids (guard overlap)
    for (const w of wanted) {
      if (byPidRef.current.has(w.producerId)) {
        // update metadata
        const rec = byPidRef.current.get(w.producerId)
        if (rec) { rec.tag = w.tag; rec.kind = rec.kind || w.kind }
        continue
      }
      if (inflight.current.has(w.producerId)) continue

      const p = (async () => {
        try {
          const { stream, consumer } = await consume(w.producerId)
          await nudge(consumer) // fast first frame / audio start
          byPidRef.current.set(w.producerId, { stream, consumer, kind: consumer.kind || w.kind, tag: w.tag })
        } catch {
          byPidRef.current.delete(w.producerId)
        } finally {
          inflight.current.delete(w.producerId)
        }
      })()
      inflight.current.set(w.producerId, p)
    }

    // wait new consumes before pruning/snapshot (prevents flicker)
    if (inflight.current.size) {
      await Promise.allSettled([...inflight.current.values()])
    }

    // prune stale pids
    for (const [pid, rec] of byPidRef.current) {
      if (wantedPids.has(pid)) continue
      try { rec.consumer?.close?.() } catch {}
      byPidRef.current.delete(pid)
    }

    snapshotByTag()
    snapshotBySlot()
  }, [isCardJoined, listProducers, consume, acceptTag, nudge, snapshotByTag, snapshotBySlot])

  // debounce refresh triggers (events can burst)
  const scheduleRef = useRef(null)
  const scheduleRefresh = useCallback(() => {
    if (!isCardJoined) return
    if (scheduleRef.current) return
    scheduleRef.current = setTimeout(() => {
      scheduleRef.current = null
      void refresh()
    }, 60)
  }, [isCardJoined, refresh])

  // wire server events (event-driven + polling fallback)
  useEffect(() => {
    if (!isCardJoined) return
    const onAvail = () => scheduleRefresh()
    const onEnded = () => scheduleRefresh()
    const onUpdate = () => scheduleRefresh()
    STREAM_SOCKET?.on?.('stream:available', onAvail)
    STREAM_SOCKET?.on?.('stream:ended', onEnded)
    STREAM_SOCKET?.on?.('stream:update', onUpdate)
    return () => {
      STREAM_SOCKET?.off?.('stream:available', onAvail)
      STREAM_SOCKET?.off?.('stream:ended', onEnded)
      STREAM_SOCKET?.off?.('stream:update', onUpdate)
    }
  }, [isCardJoined, scheduleRefresh])

  // polling fallback
  const refreshRef = useRef(refresh)
  useEffect(() => { refreshRef.current = refresh }, [refresh])
  useEffect(() => {
    if (!isCardJoined) return

    let refreshTimeout = null

    const scheduleRefresh = () => {
      const delay = document.visibilityState === 'visible'
        ? REFRESH_MS_VISIBLE
        : REFRESH_MS_HIDDEN
      refreshTimeout = setTimeout(() => {
        void refreshRef.current()
        scheduleRefresh()
      }, delay)
    }

    const handleVisibilityChange = () => {
      if (refreshTimeout) clearTimeout(refreshTimeout)
      if (document.visibilityState === 'visible') {
        void refreshRef.current()
      }
      scheduleRefresh()
    }

    void refreshRef.current()
    scheduleRefresh()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      if (refreshTimeout) clearTimeout(refreshTimeout)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [isCardJoined])

  // visibility nudge (browsers can stall decoders when tab hidden)
  useEffect(() => {
    if (!isCardJoined) return
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        // quick kick without full refresh
        nudgeAllStreams()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [isCardJoined, nudge])

  // cleanup on leave
  useEffect(() => {
    if (isCardJoined) return
    for (const [, rec] of byPidRef.current) { try { rec.consumer?.close?.() } catch {} }
    byPidRef.current.clear()
    tagIdxRef.current.clear()
    snapshotByTag(); snapshotBySlot()
  }, [isCardJoined, snapshotByTag, snapshotBySlot])

  // remap only when layout mapping actually changes
  const prevLayoutKeyRef = useRef()
  useEffect(() => {
    if (!isCardJoined || prevLayoutKeyRef.current === layoutKey) return
    prevLayoutKeyRef.current = layoutKey
    snapshotBySlot()
  }, [isCardJoined, layoutKey, snapshotBySlot])

  return { slotStreamsByTag, slotStreamsRemote, producers, refresh, nudgeAllStreams }
}
