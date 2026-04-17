// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { useEffect, useMemo, useRef, useState, useCallback } from 'react'

export function useWebAudioMusic({loop=true}) {
  const ctxRef = useRef(null)
  const gainRef = useRef(null)
  const hpRef = useRef(null)        // optional high-pass
  const bufRef = useRef(null)
  const srcRef = useRef(null)

  const [isReady, setReady] = useState(false)
  const [isPlaying, setPlaying] = useState(false)

  const ensureCtx = useCallback(() => {
    if (!ctxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext
      const ctx = new Ctx()
      const gain = ctx.createGain()
      // default chain: source -> gain -> destination (no filters by default)
      gain.connect(ctx.destination)
      ctxRef.current = ctx
      gainRef.current = gain
    }
    return ctxRef.current
  }, [])

  // reconnect helper to rebuild the tail of the graph after gain
  const _reconnectChain = useCallback(() => {
    const ctx = ctxRef.current
    const gain = gainRef.current
    if (!ctx || !gain) return
    gain.disconnect()
    // if a highpass exists, insert it: source -> hp -> gain -> dest
    if (hpRef.current) {
      hpRef.current.disconnect()
      hpRef.current.connect(gain)
      gain.connect(ctx.destination)
    } else {
      gain.connect(ctx.destination)
    }
  }, [])

  const enableHighpass = useCallback(({ startHz = 5000, q = 1 } = {}) => {
    const ctx = ensureCtx()
    if (!hpRef.current) {
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = Math.max(10, startHz)
      hp.Q.value = q
      hpRef.current = hp
    } else {
      hpRef.current.type = 'highpass'
      hpRef.current.frequency.value = Math.max(10, startHz)
      hpRef.current.Q.value = q
    }
    _reconnectChain()
  }, [ensureCtx, _reconnectChain])

  const disableHighpass = useCallback(() => {
    if (!hpRef.current) return
    try { hpRef.current.disconnect() } catch {}
    hpRef.current = null
    _reconnectChain()
  }, [_reconnectChain])

  const disconnectFilters = useCallback(() => {
    disableHighpass()
  }, [disableHighpass])

  const load = useCallback(async (url) => {
    const ctx = ensureCtx()
    const res = await fetch(url)
    const arr = await res.arrayBuffer()
    const buffer = await ctx.decodeAudioData(arr)
    bufRef.current = buffer
    setReady(true)
  }, [ensureCtx])

  const makeSource = useCallback(() => {
    const ctx = ensureCtx()
    const src = ctx.createBufferSource()
    src.buffer = bufRef.current
    src.loop = loop
    // source connects either to hp (if enabled) or straight to gain
    const tail = hpRef.current || gainRef.current
    src.connect(tail)
    return src
  }, [ensureCtx, loop])

  const play = useCallback(async ({ offset = 0 } = {}) => {
    const ctx = ensureCtx()
    if (ctx.state !== 'running') await ctx.resume()
    if (!bufRef.current) return

    try { srcRef.current && srcRef.current.stop() } catch {}
    srcRef.current = makeSource()
    srcRef.current.start(0, Math.max(0, offset))
    setPlaying(true)

    if (!loop && srcRef.current) {
      srcRef.current.onended = () => setPlaying(false)
    }
  }, [ensureCtx, makeSource, loop])

  const pause = useCallback(() => {
    try { srcRef.current && srcRef.current.stop() } catch {}
    srcRef.current = null
    setPlaying(false)
  }, [])

  const stop = useCallback(() => pause(), [pause])

  // volume expects 0..1
  const setVolume = useCallback((v) => {
    if (gainRef.current) gainRef.current.gain.value = Math.max(0, Math.min(1, v))
  }, [])

  const fadeTo = useCallback(({ to, ms = 300 } = {}) => {
    const ctx = ctxRef.current
    const gain = gainRef.current
    if (!ctx || !gain) return
    const now = ctx.currentTime
    const current = gain.gain.value
    const target = Math.max(0, Math.min(1, to))
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(current, now)
    gain.gain.linearRampToValueAtTime(target, now + ms / 1000)
  }, [])

  // optional EQ controls (only do anything if highpass was enabled)
  const setHighpass = useCallback((hz) => {
    if (hpRef.current) hpRef.current.frequency.value = Math.max(10, hz)
  }, [])

  const sweepHighpass = useCallback(({ fromHz, toHz, ms = 500 } = {}) => {
    const ctx = ctxRef.current
    const hp = hpRef.current
    if (!ctx || !hp) return
    const now = ctx.currentTime
    hp.frequency.cancelScheduledValues(now)
    hp.frequency.setValueAtTime(Math.max(10, fromHz), now)
    hp.frequency.linearRampToValueAtTime(Math.max(10, toHz), now + ms / 1000)
  }, [])

  const currentTime = useMemo(() => {
    return () => (ctxRef.current ? ctxRef.current.currentTime : 0)
  }, [])

  useEffect(() => {
    return () => {
      try { srcRef.current && srcRef.current.stop() } catch {}
      srcRef.current = null
      if (ctxRef.current && ctxRef.current.state === 'running') {
        ctxRef.current.close()
      }
      ctxRef.current = null
    }
  }, [])

  return {
    isReady,
    isPlaying,
    currentTime,
    load,
    play,
    pause,
    stop,
    setVolume,
    fadeTo,

    // filters (opt-in)
    enableHighpass,
    disableHighpass,
    disconnectFilters,
    setHighpass,
    sweepHighpass,

    // raw nodes if you want to poke them
    context: ctxRef.current,
    gain: gainRef.current,
    highpass: hpRef.current,
  }
}