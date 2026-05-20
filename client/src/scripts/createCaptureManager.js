// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import * as mediasoupClient from 'mediasoup-client'

export function createCaptureManager ({ socket }) {
  const DEFAULT_VIDEO_WIDTH = 3840
  const DEFAULT_VIDEO_HEIGHT = 2160
  const DEFAULT_VIDEO_FRAME_RATE = 120
  const VIDEO_SIMULCAST_ENCODINGS = Object.freeze([
    // Keep the browser/SFU order full -> low; server derives actual layer height from scale.
    { rid: 'f', scaleResolutionDownBy: 1,   maxBitrate: 8_000_000, scalabilityMode: 'L1T3' },
    { rid: 'u', scaleResolutionDownBy: 1.5, maxBitrate: 5_000_000, scalabilityMode: 'L1T3' },
    { rid: 'm', scaleResolutionDownBy: 2,   maxBitrate: 2_500_000, scalabilityMode: 'L1T3' },
    { rid: 'h', scaleResolutionDownBy: 3,   maxBitrate: 1_200_000, scalabilityMode: 'L1T3' },
    { rid: 'q', scaleResolutionDownBy: 4.5, maxBitrate: 500_000,   scalabilityMode: 'L1T3' }
  ])
  const VIDEO_SIMULCAST_FALLBACK_ENCODINGS = Object.freeze([
    { rid: 'f', scaleResolutionDownBy: 1, maxBitrate: 8_000_000, scalabilityMode: 'L1T3' },
    { rid: 'h', scaleResolutionDownBy: 2, maxBitrate: 2_500_000, scalabilityMode: 'L1T3' },
    { rid: 'q', scaleResolutionDownBy: 4, maxBitrate: 500_000,   scalabilityMode: 'L1T3' }
  ])
  // ---- webrtc pc hook (dev only) ----
  // if (typeof window !== 'undefined' && !window.__pcs) {
  //   window.__pcs = [];
  //   (function hookPC(){
  //     const Orig = window.RTCPeerConnection || window.webkitRTCPeerConnection;
  //     if (!Orig) return;
  //     const Patched = function(...args){
  //       const pc = new Orig(...args);
  //       window.__pcs.push(pc);
  //       // noisy but helpful:
  //       pc.addEventListener?.('iceconnectionstatechange', () => {
  //         console.log('[pc]', window.__pcs.indexOf(pc), 'ice=', pc.iceConnectionState, 'conn=', pc.connectionState);
  //       });
  //       return pc;
  //     };
  //     Patched.prototype = Orig.prototype;
  //     window.RTCPeerConnection = Patched;
  //   })();

  //   // quick helpers for console
  //   window.__dumpPC = async (pc, label='pc') => {
  //     if (!pc) return console.warn(label, 'no pc');
  //     const stats = await pc.getStats();
  //     const arr = Array.from(stats.values());
  //     const transport = arr.find(r => r.type === 'transport' && r.selectedCandidatePairId);
  //     let pair = arr.find(r => r.type === 'candidate-pair' && r.nominated);
  //     if (!pair && transport) pair = arr.find(r => r.id === transport.selectedCandidatePairId);
  //     const lc = pair && arr.find(r => r.id === pair.localCandidateId);
  //     const rc = pair && arr.find(r => r.id === pair.remoteCandidateId);
  //     console.log(`[${label}]`, {
  //       ice: pc.iceConnectionState, conn: pc.connectionState,
  //       local:  lc && `${lc.address||lc.ip}:${lc.port} ${lc.protocol}/${lc.candidateType}`,
  //       remote: rc && `${rc.address||rc.ip}:${rc.port} ${rc.protocol}/${rc.candidateType}`,
  //       bytesSent: pair?.bytesSent, bytesRecv: pair?.bytesReceived
  //     });
  //   };
  //   window.__dumpAll = async () => {
  //     for (let i=0;i<window.__pcs.length;i++) await window.__dumpPC(window.__pcs[i], `pc${i}`);
  //   };
  // }
  // ---- end hook ----

  // local sources: tag -> { kind:'video'|'audio'|'share', stream }
  const sources = new Map()
  // produced tracks: tag -> { producer, serverProducerId }
  const producers = new Map()
  // consumer map: producerId -> consumer
  const consumers = new Map()

  // add these here
  const _track2c  = new WeakMap()
  const _stream2c = new WeakMap()

  // mediasoup state
  let device = null
  let sendTransport = null
  let recvTransport = null

  // audio mix (optional)
  let audioCtx = null
  let mixDest = null
  let volumeCtx = null
  const sourceGainNodes = new Map()
  const MIX_TAG = 'audio-mix'

  // ===== DEBUG STREAMS =====
  // const __recvDebug = {
  //   video: null,
  //   consumer: null,
  //   int: null,
  //   evs: ['loadedmetadata','canplay','playing','waiting','stalled','error','pause'],
  //   last: { bytes: 0, frames: 0, ts: 0 },
  //   // keep a ref of consumers we create
  //   registry: new Map(), // producerId -> Consumer
  //   register(id, c) { this.registry.set(id, c) },
  //   start({ videoEl = document.querySelector('video'), producerId } = {}) {
  //     if (!videoEl) { console.warn('[recvDebug] no <video> element'); return }
  //     const c = producerId ? this.registry.get(producerId) : [...this.registry.values()][0]
  //     if (!c) { console.warn('[recvDebug] no consumer found'); return }

  //     this.stop() // cleanup previous
  //     this.video = videoEl
  //     this.consumer = c

  //     // element events
  //     const logEv = (e) =>
  //       console.log(`[recv:vid] ${e.type} rs=${this.video.readyState} vw=${this.video.videoWidth} vh=${this.video.videoHeight}`)
  //     this._onEv = logEv
  //     this.evs.forEach(ev => this.video.addEventListener(ev, logEv))

  //     // autoplay-safe
  //     this.video.muted = true
  //     this.video.setAttribute('playsinline','')
  //     this.video.play?.().catch(()=>{})

  //     // stats loop via mediasoup Consumer
  //     this.last = { bytes: 0, frames: 0, ts: performance.now() }
  //     this.int = setInterval(async () => {
  //       try {
  //         const raw = await this.consumer.getStats()
  //         // normalize: Map → array
  //         const arr = Array.from(raw.values ? raw.values() : raw)
  //         const rtp = arr.find(
  //           s => (s.type === 'inbound-rtp' && s.kind === 'video') || s.kind === 'video'
  //         )
  //         if (!rtp) return
  //         const now = performance.now()
  //         const bytes = rtp.bytesReceived ?? rtp.bytes ?? 0
  //         const frames = rtp.framesDecoded ?? rtp.framesReceived ?? 0
  //         const db = bytes - this.last.bytes
  //         const df = frames - this.last.frames
  //         const dt = (now - this.last.ts) / 1000
  //         const kbps = dt > 0 ? Math.round((db * 8 / 1000) / dt) : 0
  //         this.last = { bytes, frames, ts: now }
  //         console.log(`[recv:rtp] +${df} frames | ${kbps} kbps | totalFrames=${frames} bytes=${bytes}`)
  //         if (df === 0 && kbps === 0) {
  //           console.warn('[recv] no inbound frames → resume consumer? request keyframe? producer paused? layers?')
  //         }
  //       } catch (e) {
  //         console.warn('[recvDebug] getStats failed', e)
  //       }
  //     }, 1000)

  //     // helpers
  //     this.requestKeyframe = async () => {
  //       try { await this.consumer.requestKeyFrame?.(); console.log('[recv] keyframe requested') } catch (e) { console.warn(e) }
  //     }
  //     this.resume = async () => {
  //       try { await this.consumer.resume?.(); console.log('[recv] consumer resumed') } catch (e) { console.warn(e) }
  //     }
  //     this.pause = async () => {
  //       try { await this.consumer.pause?.(); console.log('[recv] consumer paused') } catch (e) { console.warn(e) }
  //     }

  //     console.log('[recvDebug] started', { producerId: [...this.registry.entries()].find(([id, cc]) => cc===c)?.[0] })
  //   },
  //   stop() {
  //     if (this.int) clearInterval(this.int)
  //     if (this.video && this._onEv) this.evs.forEach(ev => this.video.removeEventListener(ev, this._onEv))
  //     this.video = null
  //     this.consumer = null
  //     this.int = null
  //     console.log('[recvDebug] stopped')
  //   }
  // }
  // window.cmRecvDebug = __recvDebug

  // stream management
  function getConsumerFor(obj) {
    if (!obj) return null
    if (obj instanceof MediaStreamTrack) return _track2c.get(obj)  || null
    if (obj instanceof MediaStream)      return _stream2c.get(obj) || null
    return null
  }

  const ensurePlaying = async (obj) => {
    const c = getConsumerFor(obj)
    if (!c) return false
    try { await c.resume?.() } catch {}
    if (c.kind === 'video') {
      try { await c.requestKeyFrame?.() } catch {}
    }
    // wait until unmuted (first real frames)
    const t = c.track
    if (t && (t.muted || t.readyState !== 'live')) {
      await new Promise(res => {
        let to
        const on = () => { t.removeEventListener?.('unmute', on); clearTimeout(to); res() }
        t.addEventListener?.('unmute', on)
        to = setTimeout(on, 500) // safety
      })
    }
    return true
  }

  const getStreamStats = async (obj) => {
    const c = getConsumerFor(obj)
    if (!c || c.kind !== 'video') return null
    try {
      const stats = await c.getStats()
      const arr = Array.from(stats.values ? stats.values() : stats)
      const rtp = arr.find(s => (s.type === 'inbound-rtp' && s.kind === 'video') || s.kind === 'video')
      if (!rtp) return null
      return {
        width: rtp.frameWidth,
        height: rtp.frameHeight,
        fps: rtp.framesPerSecond
      }
    } catch {
      return null
    }
  }

  // Note: Boil-up errors to client upon api errors
  const rpc = (event, data) => new Promise((res, rej) => {
    socket?.emit(event, data, r => r?.err ? rej(new Error(r.err)) : res(r))
  })

  const stopStream = s => { try { s?.getTracks().forEach(t => t.stop()) } catch {} }
  const clampVolume = value => Math.max(0, Math.min(1.2, Number(value) || 0))

  const ensureVolumeCtx = () => {
    volumeCtx ||= new (window.AudioContext || window.webkitAudioContext)()
    return volumeCtx
  }

  const createVolumeControlledAudioStream = (tag, rawStream, volume = 1) => {
    const track = rawStream?.getAudioTracks?.()[0]
    if (!track) return rawStream

    const ctx = ensureVolumeCtx()
    const sourceNode = ctx.createMediaStreamSource(rawStream)
    const gainNode = ctx.createGain()
    const dest = ctx.createMediaStreamDestination()

    gainNode.gain.value = clampVolume(volume)
    sourceNode.connect(gainNode)
    gainNode.connect(dest)
    sourceGainNodes.set(tag, { sourceNode, gainNode, dest })

    return dest.stream
  }

  const cleanupSourceGain = tag => {
    const rec = sourceGainNodes.get(tag)
    if (!rec) return
    try { rec.sourceNode.disconnect() } catch {}
    try { rec.gainNode.disconnect() } catch {}
    sourceGainNodes.delete(tag)
  }

  const getTrackSettings = track => {
    const settings = track?.getSettings?.() || {}
    return {
      width: settings.width,
      height: settings.height,
      frameRate: settings.frameRate
    }
  }

  const teardownMix = async () => {
    try { await audioCtx?.close() } catch {}
    audioCtx = null
    mixDest = null
    sources.delete(MIX_TAG)
    // if we previously published a mix, kill it
    if (producers.has(MIX_TAG)) {
      try { producers.get(MIX_TAG).producer.close() } catch {}
      try { await rpc('provide#stream', { action: 'end', tag: MIX_TAG }) } catch {}
      producers.delete(MIX_TAG)
    }
  }

  const ensureDeviceLoaded = async () => {
    if (device) return device
    const prepRecv = await rpc('receive#streams', { action: 'prepare' }) // gives rtpCapabilities
    device = new mediasoupClient.Device()
    await device.load({ routerRtpCapabilities: prepRecv.rtpCapabilities })
    return device
  }

  const ensureSendTransport = async () => {
    if (sendTransport) return sendTransport
    await ensureDeviceLoaded()
    const { transport } = await rpc('provide#stream', { action: 'prepare' })
    sendTransport = device.createSendTransport(transport)

    // DTLS connect
    sendTransport.on('connect', async ({ dtlsParameters }, cb, errb) => {
      try {
        await rpc('provide#stream', { action: 'connect-send', dtlsParameters })
        cb()
      } catch (e) { errb(e) }
    })

    // REQUIRED: produce handler
    sendTransport.on('produce', async ({ kind, rtpParameters, appData }, cb, errb) => {
      try {
      // appData.tag is whatever you passed to sendTransport.produce
        const { producerId } = await rpc('provide#stream', {
          action: 'produce',
          kind,
          rtpParameters,
          tag: appData?.tag,
          sourceSettings: appData?.sourceSettings
        })
        cb({ id: producerId }) // <-- must return the server-side producer id
      } catch (e) { errb(e) }
    })

    return sendTransport
  }

  const ensureRecvTransport = async () => {
    if (recvTransport) return recvTransport
    await ensureDeviceLoaded()
    const { transport } = await rpc('receive#streams', { action: 'prepare' })
    recvTransport = device.createRecvTransport(transport)
    recvTransport.on('connect', async ({ dtlsParameters }, cb, errb) => {
      try { await rpc('receive#streams', { action: 'connect-recv', dtlsParameters }); cb() } catch (e) { errb(e) }
    })
    return recvTransport
  }

  // -------- add sources (any count) --------
  const addVideo = async (tag, {
    deviceId,
    width = DEFAULT_VIDEO_WIDTH,
    height = DEFAULT_VIDEO_HEIGHT,
    frameRate = DEFAULT_VIDEO_FRAME_RATE
  } = {}) => {
    if (!tag) throw new Error('tag required')
    stopStream(sources.get(tag)?.stream)
    const video = { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: frameRate } }
    if (deviceId) video.deviceId = { exact: deviceId }
    const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false })
    sources.set(tag, { kind: 'video', stream })
    return stream
  }

  const addAudio = async (tag, { deviceId, ec = true, ns = true, agc = false } = {}) => {
    if (!tag) throw new Error('tag required')
    stopStream(sources.get(tag)?.stream)
    stopStream(sources.get(tag)?.rawStream)
    cleanupSourceGain(tag)
    const audio = { echoCancellation: ec, noiseSuppression: ns, autoGainControl: agc }
    if (deviceId) audio.deviceId = { exact: deviceId }
    const rawStream = await navigator.mediaDevices.getUserMedia({ audio, video: false })
    const stream = createVolumeControlledAudioStream(tag, rawStream)
    sources.set(tag, { kind: 'audio', stream, rawStream })
    return stream
  }

  const removeSource = async tag => {
    const src = sources.get(tag)
    if (!src?.external) stopStream(src?.stream)
    stopStream(src?.rawStream)
    cleanupSourceGain(tag)
    sources.delete(tag)
    if (producers.has(tag)) await end(tag)
  }

  const setSourceVolume = (tag, volume = 1) => {
    const rec = sourceGainNodes.get(tag)
    if (!rec) return false
    rec.gainNode.gain.value = clampVolume(volume)
    return true
  }

  // -------- mixing (optional) --------
  const setMix = async (audioTags = []) => {
    await teardownMix()
    if (!audioTags.length) return null
    audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    mixDest = audioCtx.createMediaStreamDestination()
    audioTags.forEach(t => {
      const src = sources.get(t)?.stream
      if (src?.getAudioTracks().length) {
        const node = audioCtx.createMediaStreamSource(src)
        node.connect(mixDest)
      }
    })
    sources.set(MIX_TAG, { kind: 'audio', stream: mixDest.stream, mixed: true })
    return mixDest.stream
  }

  // -------- produce helpers --------
  const produceTrack = async (track, tag, stopTracks = true) => {
    if (!track) return null
    await ensureSendTransport()

    const encodings = track.kind === 'video'
      ? VIDEO_SIMULCAST_ENCODINGS
      : undefined

    const produceOptions = {
      track,
      stopTracks,
      appData: { tag, sourceSettings: getTrackSettings(track) }, // forwarded to the 'produce' handler above
      encodings,
      codecOptions: track.kind === 'audio' ? { opusStereo: 1, opusDtx: 1 } : undefined
    }
    const producer = await sendTransport.produce(produceOptions).catch(async err => {
      if (track.kind !== 'video') throw err
      return await sendTransport.produce({
        ...produceOptions,
        encodings: VIDEO_SIMULCAST_FALLBACK_ENCODINGS
      })
    })

    producers.set(tag, { producer, serverProducerId: producer.id }) // producer.id is what the server returned
    producer.on('transportclose', () => producers.delete(tag))
    producer.on('trackended', async () => { try { await end(tag) } catch {} })
    return producer.id
  }

  // publish selected tags (or all)
  const publish = async ({ tags, mixAudioFrom, publishMixTag = MIX_TAG } = {}) => {
    const chosen = tags && tags.length ? tags : Array.from(sources.keys())

    // optional mix
    if (mixAudioFrom && mixAudioFrom.length) {
      const mixStream = await setMix(mixAudioFrom)
      if (mixStream?.getAudioTracks().length) {
        await produceTrack(mixStream.getAudioTracks()[0], publishMixTag, true)
      }
    }

    // produce each chosen source as its own tag (video or raw audio)
    for (const tag of chosen) {
      if (tag === publishMixTag) continue
      const src = sources.get(tag)
      if (!src) continue
      if (src.kind === 'video') {
        const vt = src.stream.getVideoTracks()[0]
        if (vt) await produceTrack(vt, tag, !src.external)
      } else if (src.kind === 'audio') {
        const at = src.stream.getAudioTracks()[0]
        if (at) await produceTrack(at, tag, !src.external)
      }
    }

    return Array.from(producers.keys())
  }

  const end = async tag => {
    const entry = producers.get(tag)
    try { entry?.producer?.close() } catch {}
    producers.delete(tag)
    await rpc('provide#stream', { action: 'end', tag })
  }

  const pause = async tag => {
    const p = producers.get(tag)?.producer
    if (!p) return
    await p.pause()
    await rpc('update#stream', { action: 'pause', tag })
  }

  const resume = async tag => {
    const p = producers.get(tag)?.producer
    if (!p) return
    await p.resume()
    await rpc('update#stream', { action: 'resume', tag })
  }

  // switch device on an existing source (keeps tag)
  const switchDevice = async (tag, { deviceId }) => {
    const src = sources.get(tag)
    if (!src) throw new Error('unknown tag')
    if (src.kind === 'video') {
      await addVideo(tag, { deviceId })
      const newTrack = sources.get(tag)?.stream.getVideoTracks()[0]
      const prod = producers.get(tag)?.producer
      if (prod && newTrack) await prod.replaceTrack({ track: newTrack })
    } else if (src.kind === 'audio') {
      await addAudio(tag, { deviceId })
      const newTrack = sources.get(tag)?.stream.getAudioTracks()[0]
      const prod = producers.get(tag)?.producer
      if (prod && newTrack) await prod.replaceTrack({ track: newTrack })
    } else {
      throw new Error('switchDevice not supported for this kind (use end/start)')
    }
  }

  // -------- consume side --------
  const listProducers = async () => {
    const { list } = await rpc('receive#streams', { action: 'list' })
    return list
  }

  const consume = async producerId => {
    await ensureRecvTransport()
    const { consumer } = await rpc('receive#streams', {
      action: 'consume',
      producerId,
      rtpCapabilities: device.rtpCapabilities
    })
    const c = await recvTransport.consume({
      id: consumer.id,
      producerId: consumer.producerId,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters
    })

    // safety net: try local resume too (no harm if already resumed server-side)
    try { await c.resume?.() } catch {}
    // Ask for a keyframe after the server-selected quality layer is applied.
    try { await c.requestKeyFrame?.() } catch {}

    consumers.set(producerId, c)
    await rpc('receive#streams', { action: 'resume', producerId })
    const stream = new MediaStream([c.track])

    // update state
    _track2c.set(c.track, c)
    _stream2c.set(stream, c)

    // handlers
    c.on('transportclose', () => { try { c.close() } catch {}; consumers.delete(producerId) })
    c.on('trackended', () => { try { c.close() } catch {}; consumers.delete(producerId) })

    return { kind: c.kind, stream, consumer: c }
  }

  const setPreferredLayers = (producerId, opts) => rpc('update#stream', { action: 'layers', producerId, ...opts })

  // -------- teardown --------
  const stopAll = async () => {
    for (const [tag, entry] of producers.entries()) {
      try { entry.producer.close() } catch {}
      try { await rpc('provide#stream', { action: 'end', tag }) } catch {}
    }
    producers.clear()

    for (const [, c] of consumers.entries()) { try { c.close() } catch {} }
    consumers.clear()

    try { sendTransport?.close() } catch {}
    try { recvTransport?.close() } catch {}
    sendTransport = null
    recvTransport = null
    device = null

    for (const [tag, src] of sources.entries()) {
      stopStream(src.stream)
      stopStream(src.rawStream)
      cleanupSourceGain(tag)
    }
    sources.clear()

    await teardownMix()
    try { await rpc('disconnect#streams', {}) } catch {}
  }

  // expose
  return {
    // add/remove
    addVideo, addAudio, removeSource,
    // publish/controls
    publish, end, pause, resume, switchDevice, setMix, setSourceVolume,
    // viewing
    listProducers, consume, setPreferredLayers,
    // inspect
    getSource: tag => sources.get(tag),
    listLocalTags: () => Array.from(sources.keys()),
    // cleanup
    stopAll,

    ensurePlaying,
    getStreamStats
    
    // debugging
    // debugStart:    (opts) => __recvDebug.start(opts),
    // debugStop:     ()     => __recvDebug.stop(),
    // listConsumers: ()     => Array.from(consumers.keys())
  }
}
