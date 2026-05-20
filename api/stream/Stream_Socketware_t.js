// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import Socketware_t  from './ps_modules/Socketware_t.js'
import { LogInfo, LogErr, LogWarn, LogDebug }   from './ps_modules/LogMessage_t.js'
import PubSubClock_t from './ps_modules/PubSubClock_t.js'

import * as mediasoup from 'mediasoup'
import { normalizeSnowflakeId } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Stream_Socketware_t.js'
const MAX_VIDEO_PRODUCERS_PER_PEER = 3
const MAX_AUDIO_PRODUCERS_PER_PEER = 3

const QUALITY_BUCKET_KEYS = Object.freeze([
  '480p_60fps',
  '480p_120fps',
  '720p_60fps',
  '720p_120fps',
  '1080p_60fps',
  '1080p_120fps',
  '1440p_60fps',
  '1440p_120fps',
  '2160p_60fps',
  '2160p_120fps'
])

/**
 * Stream Socketware - Socket.IO event handlers for Stream node with WebRTC SFU
 *
 * This class extends Socketware_t to provide Socket.IO event handlers for the Stream microservice.
 * It manages WebRTC streaming via mediasoup SFU (Selective Forwarding Unit), handles stream
 * publishing/consuming, watch-seconds tracking, and layout management.
 *
 * @class Stream_Socketware_t
 * @extends {Socketware_t}
 *
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Content, Streams, Users, WatchSeconds Map, Layouts, etc.)
 * @param {Object} appConfig.cache - In-memory cache
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.middleware - Common socket middleware instance
 * @param {Object} appConfig.parentComp - Parent component reference (Session node)
 *
 * @property {Object} sfu - SFU state object
 * @property {mediasoup.Worker} sfu.worker - mediasoup worker instance
 * @property {Map<string, Object>} sfu.rooms - Map of contentId -> { router, peers, producers }
 * @property {Array<Object>} mediaCodecs - Supported media codecs (Opus, VP8, H264)
 *
 * @example
 * const streamSocketware = new Stream_Socketware_t({
 *   meta: { name: 'Stream', ip: '127.0.0.1', port: 3005, rootDir: '/path/to/stream' },
 *   storage: { Content: [], Streams: [], Users: [], WatchSeconds: new Map(), Layouts: [] },
 *   cache: {},
 *   drivers: { socket: io },
 *   middleware: commonSocketMiddleware,
 *   parentComp: sessionNode
 * })
 */
export default
class Stream_Socketware_t extends Socketware_t {
  /**
   * Creates an instance of Stream_Socketware_t
   *
   * @param {Object} appConfig - Application configuration object
   */
  constructor (appConfig) {
    super(appConfig)
    // Perform preflight checks before initialization
    this.preflightChecks()

    this.sfu = { worker: null, rooms: new Map() } // contentId -> { router, peers, producers }
    this.mediaCodecs = [
      { kind: 'audio', mimeType: 'audio/opus', clockRate: 48000, channels: 2 },
      { kind: 'video', mimeType: 'video/VP8',  clockRate: 90000 },
      { kind: 'video', mimeType: 'video/H264', clockRate: 90000,
        parameters: { 'packetization-mode': 1, 'profile-level-id': '42e01f', 'level-asymmetry-allowed': 1 } }
    ]
    this.count = 0
  }

  /**
   * Initializes the Stream Socketware
   *
   * Creates mediasoup worker, configures middleware, and registers all socket event handlers.
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Creates mediasoup worker via _initWorker()
   * - Configures socket middleware via super.configure_Middleware()
   * - Registers event handlers via perform_EventRegistrations()
   */
  async initialize () {
    await this._initWorker()
    super.configure_Middleware()
    this.perform_EventRegistrations()
    super.initialize()
  }

  /**
   * Initializes mediasoup worker for WebRTC SFU
   *
   * Creates a mediasoup worker with configured RTC port range and sets up error handling.
   *
   * @private
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Creates mediasoup worker and stores in this.sfu.worker
   * - Sets up 'died' event handler to exit process on worker failure
   *
   * @note
   * - Uses SFU_RTC_MIN and SFU_RTC_MAX environment variables for port range
   * - Default port range: 45000-49999
   * - Process exits if worker dies (critical failure)
   */
  async _initWorker () {
    this.sfu.worker = await mediasoup.createWorker({
      rtcMinPort: parseInt(process.env.SFU_RTC_MIN || '45000'),
      rtcMaxPort: parseInt(process.env.SFU_RTC_MAX || '49999')
    })
    this.sfu.worker.on('died', () => {
      LogErr(this.appConfig.meta.name, __filename, 'mediasoup worker died, exiting')
      process.exit(1)
    })
  }

  /**
   * Registers socket event handlers for Stream node
   *
   * Registers the following events:
   * - `join#stream`: User joins a stream room (Content)
   * - `leave#stream`: User leaves a stream room
   * - `provide#stream`: Publisher actions (prepare, connect, produce, end)
   * - `update#stream`: Stream updates (pause, resume, layers)
   * - `receive#streams`: Consumer actions (prepare, connect, list, consume, resume, pause)
   * - `disconnect#streams`: Cleanup stream connections
   * - `fetch#layout`: Fetch stream layout configuration
   * - `update#layout`: Update stream layout configuration
   * - `disconnect`: Cleanup on socket disconnect
   *
   * @returns {void}
   *
   * @sideeffects
   * - Registers socket event listeners via super.registerEvent()
   * - Logs registration start and completion
   * - Calls super.perform_EventRegistrations() for base handlers
   */
  perform_EventRegistrations () {
    LogInfo(this.appConfig.meta.name, __filename, 'performing stream socket.on event registrations...')

    // Content-specific Logic
    super.registerEvent(socket => { socket.on('join#stream',  (data, cb) => this.handle_JoinStream  (socket, data, cb)) })
    super.registerEvent(socket => { socket.on('leave#stream', (data, cb) => this.handle_LeaveStream (socket, data, cb)) })

    // Stream-specific Management
    super.registerEvent(socket => { socket.on('provide#stream',      (data, cb) => this.handle_ProvideStream    (socket, data, cb)) })
    super.registerEvent(socket => { socket.on('update#stream',       (data, cb) => this.handle_UpdateStream     (socket, data, cb)) })
    super.registerEvent(socket => { socket.on('receive#streams',     (data, cb) => this.handle_ReceiveStreams   (socket, data, cb)) })
    super.registerEvent(socket => { socket.on('disconnect#streams',  (data, cb) => this.handle_StreamDisconnect (socket, data, cb)) })

    // Layout Map Management
    super.registerEvent(socket => { socket.on('fetch#layout',  (data, cb) => this.handle_FetchLayout (socket, data, cb)) })
    super.registerEvent(socket => { socket.on('update#layout', (data, cb) => this.handle_UpdateLayout (socket, data, cb)) })

    // Generic
    super.registerEvent(socket => { socket.on('disconnect', () => this.handle_LeaveStream(socket).catch(()=>{}) ) })

    LogInfo(this.appConfig.meta.name, __filename, 'stream socket.on event registrations complete.')
    super.perform_EventRegistrations()
  }

  // logging helpers
  MONITOR_MS = 1000
  kbps(bytesDelta, msDelta) {
    if (!msDelta) return 0
    return Math.max(0, (bytesDelta * 8) / (msDelta / 1000)) / 1000
  }
  logProducerStats(tag, producer) {
    let prev = null
    setInterval(async () => {
      try {
        const stats = await producer.getStats()
        const rtp = stats.find(s => s.type === 'outbound-rtp') || stats[0]
        if (!rtp) return

        const bytesNow = rtp.byteCount ?? 0
        const tsNow    = rtp.timestamp ?? Date.now()

        if (prev) {
          const upKbps = this.kbps(bytesNow - prev.bytes, tsNow - prev.ts)
          const scores = Array.isArray(producer.score)
            ? producer.score.map(s => `${s.rid ?? 'na'}:${s.score}`).join(', ')
            : (producer.score?.score ?? '?')

          LogDebug(this.appConfig.meta.name, __filename, `[PRODUCER:${tag}] stats`, {
            upKbps: upKbps.toFixed(1),
            scores,
            pli: rtp.pliCount ?? 0,
            fir: rtp.firCount ?? 0
          })
        }

        prev = { bytes: bytesNow, ts: tsNow }
      } catch (e) {
        console.warn('producer stats err', e.message)
      }
    }, this.MONITOR_MS)
  }
  logConsumerStats(tag, consumer) {
    let prev = null
    setInterval(async () => {
      try {
        const stats = await consumer.getStats()
        const rtp = stats.find(s => s.type === 'inbound-rtp') || stats[0]
        if (!rtp) return

        const bytesNow = rtp.byteCount ?? 0
        const tsNow    = rtp.timestamp ?? Date.now()

        if (prev) {
          const downKbps = this.kbps(bytesNow - prev.bytes, tsNow - prev.ts)
          LogDebug(this.appConfig.meta.name, __filename, `[CONSUMER:${tag}] stats`, {
            downKbps: downKbps.toFixed(1),
            packetsLost: rtp.packetsLost ?? 0,
            jitter: rtp.jitter ?? 0,
            score: rtp.score ?? '?'
          })
        }

        prev = { bytes: bytesNow, ts: tsNow }
      } catch (e) {
        console.warn('consumer stats err', e.message)
      }
    }, this.MONITOR_MS)
  }

  /* ---------- helpers ---------- */
  getContentId (socket) {
    return normalizeSnowflakeId(socket?.locals?.references?.db?.contentDocRef?._id)
  }
  async ensureRoom (contentId) {
    let room = this.sfu.rooms.get(contentId)
    if (!room) {
      const router = await this.sfu.worker.createRouter({ mediaCodecs: this.mediaCodecs })
      room = { router, peers: new Map(), producers: new Map() } // producerId -> { tag, socketId, kind }
      this.sfu.rooms.set(contentId, room)
    }
    return room
  }
  ensurePeer (room, socketId) {
    let peer = room.peers.get(socketId)
    if (!peer) {
      peer = {
        sendTransport: null,
        recvTransport: null,
        producers: new Map(), // tag -> producer
        consumers: new Map()  // producerId -> consumer
      }
      room.peers.set(socketId, peer)
    }
    return peer
  }
  async createWebRtcTransport (router) {
    const { SFU_ANNOUNCED_IP } = process.env
    const transport = await router.createWebRtcTransport({
      listenIps: [{ ip: '0.0.0.0', announcedIp: SFU_ANNOUNCED_IP }],
      enableUdp: true,
      enableTcp: true,
      preferUdp: true,
      initialAvailableOutgoingBitrate: 12_000_000
    })
    return {
      transport,
      params: {
        id: transport.id,
        iceParameters: transport.iceParameters,
        iceCandidates: transport.iceCandidates,
        dtlsParameters: transport.dtlsParameters,
        sctpParameters: transport.sctpParameters
      }
    }
  }

  /* ---------- watch-second quality policy helpers ---------- */
  // Policy uses target spatial/temporal layers (indexes) for simulcast consumers.
  // Notes:
  // - client attempts five VP8 simulcast encodings in full -> low order,
  //   falling back to three encodings if the browser rejects the full ladder.
  // - spatial layer choice is derived from producer encoding scale + source height.
  // - temporalLayer: 0≈~30fps, 1≈~60fps, 2≈~120fps (depends on scalabilityMode)
  // - We'll clamp chosen layers to what the consumer actually supports at runtime.
  QUALITY_LAYER_POLICY = Object.freeze({
    '480p_60fps': { allow: true, layers: [
      { s: 4, t: 1 }, { s: 4, t: 0 }, { s: 2, t: 0 }
    ] },
    '480p_120fps': { allow: true, layers: [
      { s: 4, t: 2 }, { s: 4, t: 1 }, { s: 4, t: 0 }
    ] },
    '720p_60fps': { allow: true, layers: [
      { s: 3, t: 1 }, { s: 3, t: 0 }, { s: 4, t: 1 }
    ] },
    '720p_120fps': { allow: true, layers: [
      { s: 3, t: 2 }, { s: 3, t: 1 }, { s: 4, t: 1 }
    ] },
    '1080p_60fps': { allow: true, layers: [
      { s: 2, t: 1 }, { s: 2, t: 0 }, { s: 3, t: 1 }
    ] },
    '1080p_120fps': { allow: true, layers: [
      { s: 2, t: 2 }, { s: 2, t: 1 }, { s: 3, t: 1 }
    ] },
    '1440p_60fps': { allow: true, layers: [
      { s: 1, t: 1 }, { s: 1, t: 0 }, { s: 2, t: 1 }
    ] },
    '1440p_120fps': { allow: true, layers: [
      { s: 1, t: 2 }, { s: 1, t: 1 }, { s: 2, t: 1 }
    ] },
    '2160p_60fps': { allow: true, layers: [
      { s: 0, t: 1 }, { s: 0, t: 0 }, { s: 1, t: 1 }
    ] },
    '2160p_120fps': { allow: true, layers: [
      { s: 0, t: 2 }, { s: 0, t: 1 }, { s: 1, t: 1 }
    ] }
  })

  getActiveQualityFromWatchSeconds (socket) {
    const ws = socket?.locals?.references?.db?.userDocRef?.status?.balances?.watchSeconds || {}
    for (let i = QUALITY_BUCKET_KEYS.length - 1; i >= 0; i--) {
      if ((+ws[QUALITY_BUCKET_KEYS[i]] || 0) > 0) return QUALITY_BUCKET_KEYS[i]
    }
    return null
  }

  parseTemporalLayers (rtpParameters) {
    try {
      const sm = rtpParameters?.encodings?.[0]?.scalabilityMode || ''
      const m = /T(\d+)/.exec(sm)
      const n = m ? parseInt(m[1], 10) : 1
      return Math.max(1, n)
    } catch (_) { return 1 }
  }

  getQualitySpec (qualityKey) {
    const m = /^(\d+)p_(60|120)fps$/.exec(qualityKey || '')
    if (!m) return null
    return { height: Number(m[1]), fps: Number(m[2]) }
  }

  pickPreferredLayers (consumer, policy, qualityKey, producerMeta) {
    if (!policy?.allow) return null
    const producerEncodings = Array.isArray(producerMeta?.rtpParameters?.encodings)
      ? producerMeta.rtpParameters.encodings
      : []
    const encCount = producerEncodings.length ||
      (Array.isArray(consumer?.rtpParameters?.encodings) ? consumer.rtpParameters.encodings.length : 1)
    const maxSpatial = Math.max(0, encCount - 1)
    const maxTemporal = Math.max(0, this.parseTemporalLayers(producerMeta?.rtpParameters || consumer?.rtpParameters) - 1)
    const spec = this.getQualitySpec(qualityKey)
    const sourceHeight = Number(producerMeta?.sourceSettings?.height || 0)

    const spatialLayer = spec && sourceHeight > 0
      ? (() => {
        const layers = Array.from({ length: maxSpatial + 1 }, (_, s) => {
          const scale = Number(producerEncodings?.[s]?.scaleResolutionDownBy || 1)
          return { s, height: sourceHeight / Math.max(1, scale) }
        })
        const notAboveTarget = layers
          .filter(layer => layer.height <= spec.height + 24)
          .sort((a, b) => b.height - a.height)
          .at(0)
        return (notAboveTarget || layers.sort((a, b) => a.height - b.height).at(0))?.s ?? 0
      })()
      : Math.min(maxSpatial, Math.max(0, policy.layers?.[0]?.s ?? 0))

    const desiredTemporal = spec?.fps >= 120 ? 2 : 1
    return {
      spatialLayer,
      temporalLayer: Math.min(maxTemporal, desiredTemporal)
    }
  }

  getEffectiveQualityKey ({ producerMeta, preferredLayers, requestedQualityKey }) {
    const sourceSettings = producerMeta?.sourceSettings || {}
    const encodings = producerMeta?.rtpParameters?.encodings || []
    const spatialLayer = Math.max(0, preferredLayers?.spatialLayer ?? 0)
    const temporalLayer = Math.max(0, preferredLayers?.temporalLayer ?? 0)
    const sourceHeight = Number(sourceSettings.height || 0)
    const sourceFps = Number(sourceSettings.frameRate || 0)
    const scale = Number(encodings?.[spatialLayer]?.scaleResolutionDownBy || 1)

    const fallbackHeight = encodings.length > 1
      ? ({ 0: 2160, 1: 1440, 2: 1080, 3: 720, 4: 480 }[spatialLayer] || 480)
      : (this.getQualitySpec(requestedQualityKey)?.height || 1080)

    const deliveredHeight = sourceHeight > 0
      ? sourceHeight / Math.max(1, scale)
      : fallbackHeight

    const deliveredFps = sourceFps > 0
      ? temporalLayer >= 2 ? sourceFps : temporalLayer >= 1 ? Math.min(sourceFps, 60) : Math.min(sourceFps, 30)
      : /120fps$/.test(requestedQualityKey || '') && temporalLayer >= 2 ? 120 : 60

    const heightBucket = [
      { height: 2160, label: '2160p' },
      { height: 1440, label: '1440p' },
      { height: 1080, label: '1080p' },
      { height: 720,  label: '720p' },
      { height: 480,  label: '480p' }
    ].find(bucket => deliveredHeight + 24 >= bucket.height)?.label || '480p'

    const fpsBucket = deliveredFps >= 90 ? '120fps' : '60fps'
    const qualityKey = `${heightBucket}_${fpsBucket}`
    return QUALITY_BUCKET_KEYS.includes(qualityKey) ? qualityKey : '480p_60fps'
  }
  /**
   * Tears down a peer's WebRTC connections and cleans up resources
   *
   * Closes all producers and consumers for a peer, removes them from room state,
   * closes transports, and notifies other users in the room of stream endings.
   *
   * @param {Object} socket - Socket.IO socket object
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.sfu.rooms
   * - Writes to: this.sfu.rooms[contentId].peers (removes peer), this.sfu.rooms[contentId].producers (removes producers)
   * - Closes: mediasoup producers, consumers, transports
   * - Emits socket events: 'stream:ended' to other users in room for each closed producer
   *
   * @note
   * - Called on socket disconnect and explicit stream disconnect
   * - Gracefully handles missing room/peer (idempotent)
   * - All cleanup operations are wrapped in try-catch to prevent errors
   */
  async teardownPeer (socket) {
    const contentId = this.getContentId(socket)
    const room = contentId && this.sfu.rooms.get(contentId)
    if (!room) return

    const peer = room.peers.get(socket.id)
    if (!peer) return

    // close producers and notify
    for (const [tag, prod] of peer.producers.entries()) {
      try { prod.close() } catch {}
      room.producers.delete(prod.id)
      socket.to(contentId).emit('stream:ended', { producerId: prod.id, publisherId: socket.id, tag })
    }

    // close consumers
    for (const [, c] of peer.consumers.entries()) {
      try { c.close() } catch {}
    }

    try { peer.sendTransport?.close() } catch {}
    try { peer.recvTransport?.close() } catch {}

    room.peers.delete(socket.id)
  }

  /**
   * Ensures a given socket only has an active SFU peer in the current content room.
   *
   * This is a safety guard against SPA content switches (or buggy clients) where a socket's
   * locals may move to a new content without fully tearing down mediasoup resources from a
   * previous content. Without this, the old peer could continue consuming/producing and
   * burn egress.
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {string} currentContentId - Content ID that should be the ONLY active SFU room
   */
  async teardownPeerInOtherRooms (socket, currentContentId) {
    const cur = normalizeSnowflakeId(currentContentId)
    if (!cur) return

    for (const [roomContentIdRaw, room] of this.sfu.rooms.entries()) {
      const roomContentId = normalizeSnowflakeId(roomContentIdRaw)
      if (!room || roomContentId === cur) continue

      const peer = room.peers?.get(socket.id)
      if (!peer) continue

      LogWarn('Stream', __filename, 'Tearing down peer in non-current room (safety).', {
        socketId: socket?.id,
        fromContentId: roomContentId,
        toContentId: cur
      })

      // close producers and notify
      for (const [tag, prod] of peer.producers.entries()) {
        try { prod.close() } catch {}
        room.producers?.delete(prod.id)
        socket.to(roomContentId).emit('stream:ended', { producerId: prod.id, publisherId: socket.id, tag })
      }

      // close consumers
      for (const [, c] of peer.consumers.entries()) {
        try { c.close() } catch {}
      }

      try { peer.sendTransport?.close() } catch {}
      try { peer.recvTransport?.close() } catch {}

      room.peers.delete(socket.id)
    }
  }

  buildStreamPresencePayload (streamRef) {
    const connected_uuids = streamRef?.impressions?.uuids ? [...streamRef.impressions.uuids] : []
    return {
      connected_uuids,
      viewer_count: connected_uuids.length
    }
  }

  /**
   * Enforces a single active stream consumer per user across ALL Stream sockets.
   *
   * Called by a socket that is about to consume/resume; we teardown any existing SFU peers
   * for the same user on other sockets (any content) before proceeding.
   */
  async enforceSingleConsumerPerUser (socket, currentContentId) {
    const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
    if (!uuid) return

    const socketsMap = this.appConfig?.drivers?.socket?.sockets?.sockets
    if (!socketsMap) return

    for (const [, other] of socketsMap) {
      if (!other || other.id === socket.id) continue

      const otherUuid = normalizeSnowflakeId(other?.locals?.authentication?.ajwtData?.ids?.uuid)
      if (otherUuid !== uuid) continue

      const otherContentId = this.getContentId(other)
      if (!otherContentId) continue

      const otherRoom = this.sfu.rooms.get(normalizeSnowflakeId(otherContentId))
      const hasPeer = !!otherRoom?.peers?.get(other.id)
      if (!hasPeer) continue

      LogWarn('Stream', __filename, 'Enforcing single consumer per user: tearing down other socket peer.', {
        uuid,
        keepContentId: normalizeSnowflakeId(currentContentId),
        dropContentId: normalizeSnowflakeId(otherContentId),
        keepSocketId: socket.id,
        dropSocketId: other.id
      })

      // Repurposing the leave stream logic if a connection exists elsewhere
      await this.handle_LeaveStream(other)
    }
  }
  /**
   * Guards watch-seconds tracking for stream consumption
   *
   * Manages watch-seconds accumulator for stream consumers, tracking active consumers
   * and handling pause/resume states for accrual.
   *
   * @param {Object} params - Watch-seconds guard parameters
   * @param {string} params.action - Action type: 'consume', 'resume', 'pause'
   * @param {Object} params.socket - Socket.IO socket object
   * @param {Object} params.peer - Peer object from room
   * @param {Object} [params.consumer] - mediasoup consumer object (consume action)
   * @param {string} [params.producerId] - Producer ID (resume, pause actions)
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.WatchSeconds
   * - Writes to: this.appConfig.storage.WatchSeconds (creates/updates accumulator, consumers Map)
   * - Registers: Consumer stats polling intervals, event handlers
   *
   * @note
   * - Creates accumulator key: `${uuid}:${cuid}`
   * - Stats polling: polls consumer stats every 2 seconds to detect activity
   * - Activity window: 8 seconds for watch-second accrual eligibility
   * - Cleanup: removes consumer tracking on transport/producer close
   */
  async watchSecondsGuard({ action, socket, peer, consumer, producerId, qualityKey }) {
    const userRef = socket?.locals?.references?.db?.userDocRef
    const contentRef = socket?.locals?.references?.db?.contentDocRef
    const uuid = normalizeSnowflakeId(userRef?._id)
    const cuid = normalizeSnowflakeId(contentRef?._id)
    const key = `${uuid}:${cuid}`

    let acc = this.appConfig.storage.WatchSeconds.get(key)
    if (!acc) {
      acc = {
        userDocRef: userRef,
        contentDocRef: contentRef,
        pending_pool: 0,
        pending_by_quality: {},
        consumers: new Map(),
        lastTickAt: Date.now()
      }
      this.appConfig.storage.WatchSeconds.set(key, acc)
    }

    const now = Date.now()

    const touch = (id, setPaused) => {
      const cs = this.appConfig.storage.WatchSeconds.get(key)?.consumers.get(id)
      if (!cs) return
      if (setPaused === true)  cs.paused = true
      if (setPaused === false) cs.paused = false
      cs.lastPktAt = Date.now()
    }
    const wireStatsPolling = (cons) => {
      // init entry
      acc.consumers.set(cons.id, {
        kind: cons.kind,
        qualityKey,
        lastPktAt: Date.now(),
        lastAccruedAt: Date.now(),
        paused: !!cons.paused
      })

      // fallback liveness: poll getStats every 2s; refresh when counters rise
      if (!cons._wsTimer) {
        cons._wsPk = 0
        cons._wsBy = 0
        cons._wsTimer = setInterval(async () => {
          try {
            const stats = await cons.getStats()
            const rtp = Array.isArray(stats)
              ? stats.find(s => ['outbound-rtp', 'inbound-rtp'].includes(s.type))
              : ['outbound-rtp', 'inbound-rtp'].includes(stats?.type) ? stats : null
            if (!rtp) return

            const packets = Number(rtp.packetCount ?? rtp.packetsSent ?? rtp.packetsReceived ?? 0)
            const bytes   = Number(rtp.byteCount   ?? rtp.bytesSent   ?? rtp.bytesReceived   ?? 0)

            if (packets > cons._wsPk || bytes > cons._wsBy) {
              cons._wsPk = packets
              cons._wsBy = bytes
              touch(cons.id)
            }
          } catch (_) { /* ignore transient errors */ }
        }, 2000)
      }

      // reflect pause/resume to keep accrual logic accurate
      cons.on?.('trace', () => touch(cons.id))
      cons.on?.('producerresume', () => touch(cons.id, false))
      cons.on?.('producerpause',  () => touch(cons.id, true))

      // cleanup
      const stop = () => {
        if (cons._wsTimer) { clearInterval(cons._wsTimer); cons._wsTimer = null }
        acc.consumers.delete(cons.id)
      }
      cons.on?.('transportclose', stop)
      cons.on?.('producerclose',  stop)
    }

    if (action === 'consume' && consumer) {
      wireStatsPolling(consumer)
      return
    }

    if (action === 'resume') {
      const c  = peer.consumers.get(producerId)
      const cs = c ? acc.consumers.get(c.id) : null
      if (cs) {
        if (qualityKey) cs.qualityKey = qualityKey
        cs.paused = false
        cs.lastPktAt = now
        cs.lastAccruedAt = now
      }
      return
    }

    if (action === 'pause') {
      const c  = peer.consumers.get(producerId)
      const cs = c ? acc.consumers.get(c.id) : null
      if (cs) {
        cs.paused = true
      }
      return
    }
  }

  /* ---------- api handlers ---------- */

  /**
   * Handles user joining a stream room (Content)
   *
   * Validates user permissions, checks watch-seconds balance, updates impression tracking,
   * and joins the socket to the Content room. Similar to Chat join but with watch-seconds validation.
   *
   * Socket Event: `join#stream`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Join request data
   * @param {string} data.contentId - Content ID to join
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: this.appConfig.storage.Content, this.appConfig.storage.Streams, socket.locals
   * - Writes to: streamRef.impressions (count, uuids Set), socket.locals.references
   * - Emits socket events: 'join#stream-ack' to other users in the room
   * - Joins socket to Content room
   *
   * @throws {callback} { success: false, message: string, errors: Array } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Validates Content accessibility and user permissions
   * - Checks watch-seconds balance (via isUserPermissableCheck with watchSecondsCheck option)
   * - Checks for stream-level suspensions (separate from Content-level)
   * - Prevents double connection (idempotent)
   * - Updates impression tracking (unique user count)
   */
  handle_JoinStream (socket, data, callback)
  {
    // Grab current time object
    const psClock     = new PubSubClock_t()
    const currentTime = psClock?.getDateTimeAsEpoch()

    // Useful vars
    const { contentId=undefined } = data
    const selfId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    // Check join readiness flag
    const readinessFlag = this.appConfig.cache.JoinReadinessFlags[selfId]
    if (!readinessFlag || readinessFlag.expiresAt < currentTime || readinessFlag.contentId !== contentId)
    {
      callback && callback({ success: false, message: 'Join not authorized. Please join via Session first.' })
      return
    }

    // # Content validation(s)
    const { isAccessible, roomRef: streamRef, contentRef, errors: content_errs } = this.middleware.isContentAccessibleCheck(contentId, 'Streams', { validityCheck: false, capacityCheck: true, userId: selfId })
    if (!isAccessible)
    {
      callback && callback({ success: false, message: 'Something went wrong.', errors: content_errs })
      return
    }

    // # User Validation(s)
    // ## Application Level
    const { isAvail: isPermissable, errors: user_errs } = this.middleware.isUserPermissableCheck(socket, contentRef, { watchSecondsCheck: true })
    if (!isPermissable)
    {
      callback && callback({ success: false, message: 'Something went wrong.', errors: user_errs })
      return
    }
    // ## Content Level
    const userExpirationRef = streamRef?.meta?.member_statuses?.suspended?.find(usr => normalizeSnowflakeId(usr?.uuid) === normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id))
    const isUserSuspendedFromChat = userExpirationRef?.expiration === -1 || userExpirationRef?.expiration >= currentTime
    if (isUserSuspendedFromChat)
    {
      callback && callback({ success: false, message: 'You cannot join content you have been suspended from!' })
      return
    }

    // ~~~ VALIDATION COMPLETE - Continue... ~~~

    // 0. Useful vars

    // Update impression tracking
    const isImpressionNotAccountedFor = !streamRef.impressions.uuids.has(selfId)
    if (isImpressionNotAccountedFor) {
      streamRef.impressions.uuids.add(selfId)
      streamRef.impressions.count = [...streamRef.impressions.uuids].length
    }

    // 3.) Update Socket Locals
    socket.locals.references.db.contentDocRef    = streamRef?.meta?.contentRef
    socket.locals.references.stream.streamRef = streamRef

    // 5. Join room
    const isAlreadyWithinRoom = socket?.rooms?.has(contentId)
    !isAlreadyWithinRoom && socket?.join(contentId)

    const streamPresencePayload = this.buildStreamPresencePayload(streamRef)

    this.io.to(contentId).emit('join#stream-ack', {
      status: 'OK',
      message: 'User has joined',
      data: streamPresencePayload
    })

    // Consume the one-use readiness token once Stream join succeeds.
    delete this.appConfig.cache.JoinReadinessFlags[selfId]

    // 8.) SELF RETURN - stream information
    callback && callback({ success: true, message: 'Successfully joined via Stream.', data: streamPresencePayload })
  }

  /**
   * Handles user leaving a stream room (Content)
   *
   * Removes user from impression tracking, leaves the socket room, and notifies
   * other users in the room. Similar to Chat leave.
   *
   * Socket Event: `leave#stream`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Leave request data (unused)
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Streams
   * - Writes to: streamRef.impressions (count, uuids Set), socket.locals.references (clears)
   * - Emits socket events: 'leave#stream-ack' to other users in the room
   * - Leaves socket from Content room
   *
   * @throws {callback} { success: false, message: string } - Validation failed or nothing to do
   * @throws {callback} { success: true, message: string } - Success
   *
   * @note
   * - Validates Content accessibility and user permissions
   * - Disables capacity check for leave operations
   * - Disables already-connected check for leave operations
   */
  async handle_LeaveStream (socket, data, callback)
  {
    // Assumed to be populated.
    let contentId = normalizeSnowflakeId(socket?.locals?.references?.db?.contentDocRef?._id)
    let selfId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    // Check if nothing to do
    if (!contentId) { return callback && callback({ success: false, message: 'Nothing to do.' }) }

    // # Content validation(s)
    const { isAccessible, roomRef: streamRef, contentRef, errors: content_errs } = this.middleware.isContentAccessibleCheck(contentId, 'Streams', { capacityCheck: false }) // opt: disable cap check
    if (!isAccessible)
    {
      callback && callback({ success: false, message: content_errs.join('|') })
      return
    }

    // # User Validation(s)
    const { isAvail: isPermissable, errors: user_errs } = this.middleware.isUserPermissableCheck(socket, contentRef, { alreadyConnCheck: false }) // opt: disable already conn check
    if (!isPermissable)
    {
      callback && callback({ success: false, message: user_errs.join('|') })
      return
    }

    // ~~~ VALIDATION COMPLETE - Continue... ~~~

    try { await this.teardownPeer(socket) } catch {}

    // 1.) Leave Room
    socket.leave(contentId)

    // 2.) Purge self from connected UUIDs set
    streamRef?.impressions?.uuids?.delete(selfId)
    streamRef.impressions.count = [...streamRef.impressions.uuids].length

    // 3.) Update socket locals Content document reference
    socket.locals.references.db.contentDocRef = undefined
    socket.locals.references.stream.streamRef = undefined

    const streamPresencePayload = this.buildStreamPresencePayload(streamRef)

    // 4.) Emit updated stream presence to everyone in the room
    this.io.to(contentId).emit('leave#stream-ack', {
      status: 'OK',
      message: 'User has left',
      data: streamPresencePayload
    })

    // 5.) Send success ack
    callback && callback({ success: true, message: 'Successfully left the Stream!', data: streamPresencePayload })
  }

  /**
   * Updates stream layout configuration for a Content
   *
   * Stores layout configuration (layouts array and layoutMap) for a Content and
   * broadcasts the update to all users in the stream room.
   *
   * Socket Event: `update#layout`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Layout update data
   * @param {Array} data.layouts - Array of layout configurations
   * @param {Object} data.layoutMap - Layout mapping object
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Content, this.appConfig.storage.Layouts
   * - Writes to: this.appConfig.storage.Layouts (updates or creates layout entry)
   * - Emits socket events: 'update#layout-ack' to all users in Content room
   *
   * @throws {callback} { success: false, error: string } - Validation failed
   * @throws {callback} { success: true } - Success
   *
   * @note
   * - Requires valid layouts array and layoutMap object
   * - Stores Content reference for future lookups
   * - Updates existing layout or creates new one
   */
  async handle_UpdateLayout (socket, data, callback)
  {
    try {
      let { layouts, layoutMap } = data

      // validate payload
      if (!layouts[0] || !layouts[0]) throw new Error('invalid layouts provided')
      if (!layoutMap || typeof layoutMap !== 'object') throw new Error('invalid layoutMap provided')

      // fetch or init room state
      const contentId = this.getContentId(socket)
      if (!contentId) throw new Error('no content id')

      // fetch content ref
      const contentRef = this.appConfig.storage.Content.find(doc => normalizeSnowflakeId(doc._id) === normalizeSnowflakeId(contentId))

      // prevent non-op users from updating layout
      const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      const isOP = normalizeSnowflakeId(contentRef?.meta?.poster?.uuid) === uuid
      if (!isOP) throw new Error('only content owner can update layout')

      // update to include contentid for future reference
      const storagePayload = {
        contentId,
        contentRef,
        layoutMap,
        layouts,
        ts: Date.now()
      }

      // locate in storage
      const idx = this.appConfig.storage.Layouts.findIndex(layout => layout.contentId === contentId)

      // handle accordingly
      if (idx >= 0) {
        this.appConfig.storage.Layouts[idx] = { ...this.appConfig.storage.Layouts[idx], ...storagePayload }
      } else {
        this.appConfig.storage.Layouts.push(storagePayload)
      }

      // notify peers
      const dataToReturn = structuredClone(storagePayload)
      delete dataToReturn.contentRef
      const payload = {
        success: true,
        message: 'layout updated',
        data: dataToReturn
      }

      // send out to all
      this.appConfig.drivers.socket.to(contentId).emit('update#layout-ack', payload)

      return callback?.({ success: true })
    } catch (err) {
      LogErr('Stream', 'Stream_Socketware_t.js', 'Update layout failed:', err?.message)
      return callback?.({ success: false, error: 'internal error' })
    }
  }

  /**
   * Fetches stream layout configuration for a Content
   *
   * Retrieves the current layout configuration (layouts and layoutMap) for the
   * Content that the user is currently connected to.
   *
   * Socket Event: `fetch#layout`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Fetch request data (unused)
   * @param {Function} callback - Callback function for response
   *
   * @returns {void}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Layouts
   *
   * @throws {callback} { success: false, message: string } - Validation failed or layout not found
   * @throws {callback} { success: true, message: string, data: Object } - Success
   *
   * @note
   * - Requires user to be connected to a Content
   * - Returns layout data without Content reference (sanitized)
   */
  handle_FetchLayout (socket, data, callback)
  {
    try {
      // fetch connected content
      const contentId = this.getContentId(socket)
      if (!contentId) throw new Error('no content id')

      // fetch current layout
      const layout = this.appConfig.storage.Layouts.find(layout => layout.contentId === contentId)
      if (!layout) throw new Error('no layout found')

      // purge moot info
      const payload = structuredClone(layout)
      delete payload.contentRef

      // respond to user
      callback && callback({ success: true, message: 'layout fetch success', data: payload })
    } catch (e) {
      callback && callback({ success: false, message: e?.message || 'layout fetch failed' })
    }
  }

  /**
   * Handles stream publishing (publisher side)
   *
   * Manages WebRTC transport creation, connection, and media production for stream publishers.
   * Supports actions: prepare (create transport), connect-send (connect transport),
   * produce (create producer), end (close producer).
   *
   * Socket Event: `provide#stream`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Stream provide data
   * @param {string} data.action - Action type: 'prepare', 'connect-send', 'produce', 'end'
   * @param {Object} [data.dtlsParameters] - DTLS parameters for transport connection (connect-send)
   * @param {string} [data.kind] - Media kind: 'audio' or 'video' (produce)
   * @param {Object} [data.rtpParameters] - RTP parameters for producer (produce)
   * @param {string} [data.tag] - Producer tag identifier (produce, end)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.sfu.rooms
   * - Writes to: this.sfu.rooms[contentId].peers[socket.id] (sendTransport, producers)
   * - Creates: WebRTC transport, mediasoup producer
   * - Emits socket events: 'stream:available' to other users in room (on produce)
   * - Emits socket events: 'stream:ended' to other users in room (on end)
   *
   * @throws {callback} { err: string } - Error occurred
   * @throws {callback} { transport: Object } - Transport parameters (prepare)
   * @throws {callback} { ok: true } - Success (connect-send, end)
   * @throws {callback} { producerId: string } - Producer ID (produce)
   *
   * @note
   * - Video producers must use simulcast (multiple encodings)
   * - Producer tag is used to identify and replace existing producers with same tag
   * - Transport is created per peer and reused for multiple producers
   * - Producer cleanup hooks are registered for transport/peer disconnection
   */
  async handle_ProvideStream (socket, data = {}, callback = ()=>{}) {
    function addProducer(producers, key, obj) {
      for (const [k, v] of producers) {
        if (v.tag === obj.tag) {
          producers.delete(k) // remove old producer w/ same tag
          break
        }
      }
      producers.set(key, obj)
    }

    try {
      const uuid = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)
      const contentId = this.getContentId(socket)
      if (!contentId) return callback({ err: 'no content id' })

      const { action } = data || {}
      const validActions = ['prepare', 'connect-send', 'produce', 'end']
      if (!validActions.includes(action)) {
        LogErr('Stream', 'Stream_Socketware_t.js', 'Bad action provided for providing streams. uuid:', uuid)
        return callback({ err: 'bad action' })
      }

      const contentRef = this.appConfig.storage.Content.find(doc => normalizeSnowflakeId(doc?._id) === normalizeSnowflakeId(contentId))
      const isOP = normalizeSnowflakeId(contentRef?.meta?.poster?.uuid) === uuid

      if (!isOP) {
        LogWarn('Stream', 'Stream_Socketware_t.js', `Rejected non-OP stream publish action (${action}) for content (${contentId}) by user (${uuid})`)
        return callback({ err: 'only content owner can provide streams' })
      }

      // Safety: if SPA moved this socket between content, ensure old SFU peer is killed
      if (['prepare', 'connect-send', 'produce'].includes(action)) {
        await this.teardownPeerInOtherRooms(socket, contentId)
      }

      const room = await this.ensureRoom(contentId)
      const peer = this.ensurePeer(room, socket.id)

      if (action === 'prepare') {
        if (!peer.sendTransport) {
          const { transport } = await this.createWebRtcTransport(room.router)
          peer.sendTransport = transport
          LogInfo('Stream', 'Stream_Socketware_t.js', `Send transport added for content (${contentId}) by user (${uuid})!`)
        }
        return callback({
          transport: {
            id: peer.sendTransport.id,
            iceParameters: peer.sendTransport.iceParameters,
            iceCandidates: peer.sendTransport.iceCandidates,
            dtlsParameters: peer.sendTransport.dtlsParameters,
            sctpParameters: peer.sendTransport.sctpParameters
          }
        })
      }

      if (action === 'connect-send') {
        const { dtlsParameters } = data
        await peer.sendTransport?.connect({ dtlsParameters })
        return callback({ ok: true })
      }

      if (action === 'produce') {
        const { kind, rtpParameters, tag, sourceSettings } = data
        if (!peer.sendTransport) {
          LogErr('Stream', 'Stream_Socketware_t.js', 'No send transport available for peer object. Was prepare action called first?')
          return callback({ err: 'no send transport' })
        }

        if (kind === 'video' || kind === 'audio') {
          const existingSameTag = peer.producers.get(tag)
          const activeKindCount = Array
            .from(peer.producers.entries())
            .filter(([producerTag, producer]) => producerTag !== tag && producer?.kind === kind)
            .length
          const maxKindCount = kind === 'video' ? MAX_VIDEO_PRODUCERS_PER_PEER : MAX_AUDIO_PRODUCERS_PER_PEER

          if (!existingSameTag && activeKindCount >= maxKindCount) {
            LogWarn('Stream', 'Stream_Socketware_t.js', `Rejecting ${kind} producer over per-peer limit (${maxKindCount}).`)
            return callback({ err: `${kind}_producer_limit` })
          }
        }

        const producer = await peer.sendTransport.produce({ kind, rtpParameters, appData: { tag } })

        // Enforce simulcast for camera video to guarantee dynamic quality selection.
        if (kind === 'video') {
          const encCount = Array.isArray(rtpParameters?.encodings) ? rtpParameters.encodings.length : 0
          const isSim = producer.type === 'simulcast' || encCount > 1
          if (!isSim) {
            LogWarn('Stream', 'Stream_Socketware_t.js', 'Rejecting non-simulcast video producer (simulcast required).')
            try { producer.close() } catch {}
            return callback({ err: 'simulcast_required' })
          }
        }
        addProducer(peer.producers, tag, producer)
        addProducer(room.producers, producer.id, { tag, socketId: socket.id, kind, rtpParameters, sourceSettings })

        // notify listeners that a new stream is available - beats relying totaly on polling
        this.appConfig.drivers.socket.to(contentId).emit('stream:available', {
          producerId: producer.id,
          publisherId: socket.id,
          tag,
          kind
        })

        // cleanup hooks
        producer.on('transportclose', () => {
          peer.producers.delete(tag)
          room.producers.delete(producer.id)
        })

        LogInfo('Stream', 'Stream_Socketware_t.js', `User (${uuid}) is producing for content (${contentId}) via producerId(${producer.id})!`)

        { // extra logging
          // console.log('[produce:init]', {
          //   tag,
          //   producerId: producer.id,
          //   kind: producer.kind,
          //   paused: producer.paused,
          //   closed: producer.closed,
          //   appData: producer.appData,
          //   type: producer.type,
          //   score: Array.isArray(producer.score)
          //     ? producer.score.map(s => `${s.rid ?? 'na'}:${s.score}`).join(', ')
          //     : (producer.score?.score ?? '?')
          // })
          // // event hooks
          // producer.on('transportclose', () => {
          //   console.warn('[producer:event]', {
          //     tag,
          //     producerId: producer.id,
          //     evt: 'transportclose'
          //   })
          // })
          // producer.on('score', (scores) => {
          //   try {
          //     const s = Array.isArray(scores)
          //       ? scores.map(x => `${x.rid ?? 'na'}:${x.score}`).join(', ')
          //       : String(scores?.score ?? '?')
          //     console.log('[producer:score]', {
          //       tag,
          //       producerId: producer.id,
          //       scores: s
          //     })
          //   } catch (e) {
          //     console.warn('score log error', e.message)
          //   }
          // })
          // producer.on('close', () => {
          //   console.warn('[producer:event]', {
          //     tag,
          //     producerId: producer.id,
          //     evt: 'close'
          //   })
          // })
          // this.logProducerStats(tag, producer)
        }

        return callback({ producerId: producer.id })
      }

      if (action === 'end') {
        const { tag } = data
        const prod = peer.producers.get(tag)
        if (prod) {
          prod.close()
          peer.producers.delete(tag)
          room.producers.delete(prod.id)
          socket.to(contentId).emit('stream:ended', { producerId: prod.id, publisherId: socket.id, tag })
        }
        return callback({ ok: true })
      }

    } catch (e) {
      LogErr('Stream', 'Stream_Socketware_t.js', 'Something went wrong with handle_ProvideStreams: ', e.message)
      return callback({ err: e.message || 'provide error' })
    }
  }

  /**
   * Handles stream consumption (listener side)
   *
   * Manages WebRTC transport creation, connection, and media consumption for stream listeners.
   * Supports actions: prepare (create transport), connect-recv (connect transport),
   * list (get available producers), consume (create consumer), resume, pause.
   * Applies quality-bucket selection based on watch-seconds balance.
   *
   * Socket Event: `receive#streams`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Stream receive data
   * @param {string} data.action - Action type: 'prepare', 'connect-recv', 'list', 'consume', 'resume', 'pause'
   * @param {Object} [data.dtlsParameters] - DTLS parameters for transport connection (connect-recv)
   * @param {string} [data.producerId] - Producer ID to consume (consume, resume, pause)
   * @param {Object} [data.rtpCapabilities] - RTP capabilities for consumption (consume)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.sfu.rooms, this.appConfig.storage.WatchSeconds
   * - Writes to: this.sfu.rooms[contentId].peers[socket.id] (recvTransport, consumers)
   * - Creates: WebRTC transport, mediasoup consumer
   * - Updates: Watch-seconds accumulator (via watchSecondsGuard)
   * - Emits socket events: 'stream:ended' to socket (on producer close)
   *
   * @throws {callback} { err: string } - Error occurred
   * @throws {callback} { transport: Object, rtpCapabilities: Object } - Transport and capabilities (prepare)
   * @throws {callback} { ok: true } - Success (connect-recv, resume, pause)
   * @throws {callback} { list: Array } - List of available producers (list)
   * @throws {callback} { consumer: Object } - Consumer parameters (consume)
   *
   * @note
   * - Content owners (OPs) cannot consume their own streams
   * - Tier-based quality selection: applies preferred layers based on watch-seconds tier
   * - Watch-seconds tracking: registers consumer for time tracking
   * - Consumers are created paused and must be resumed
   * - Simulcast consumers can have preferred layers adjusted dynamically
   * - Insufficient tier users are denied video consumption
   */
  async handle_ReceiveStreams (socket, data = {}, callback = ()=>{}) {
    try {
      const contentId = this.getContentId(socket)
      if (!contentId) {
        LogErr('Stream', 'Stream_Socketware_t.js', 'No content id available to receive streams.')
        return callback({ err: 'no content id' })
      }

      const contentRef = this.appConfig.storage.Content.find(doc => normalizeSnowflakeId(contentId) === normalizeSnowflakeId(doc._id))
      const uuid = socket.locals.authentication.ajwtData.ids.uuid
      const isOP = normalizeSnowflakeId(contentRef.meta.poster.uuid) === normalizeSnowflakeId(uuid)

      const { action } = data || {}

      // Safety: if SPA moved this socket between content, ensure old SFU peer is killed
      if (['prepare', 'connect-recv', 'consume', 'resume'].includes(action)) {
        await this.teardownPeerInOtherRooms(socket, contentId)
      }

      const room = await this.ensureRoom(contentId)
      const peer = this.ensurePeer(room, socket.id)

      if (action === 'prepare') {
        if (!peer.recvTransport) {
          const { transport } = await this.createWebRtcTransport(room.router)
          peer.recvTransport = transport
        }
        return callback({
          transport: {
            id: peer.recvTransport.id,
            iceParameters: peer.recvTransport.iceParameters,
            iceCandidates: peer.recvTransport.iceCandidates,
            dtlsParameters: peer.recvTransport.dtlsParameters,
            sctpParameters: peer.recvTransport.sctpParameters
          },
          rtpCapabilities: room.router.rtpCapabilities
        })
      }

      if (action === 'connect-recv') {
        const { dtlsParameters } = data
        await peer.recvTransport?.connect({ dtlsParameters })
        return callback({ ok: true })
      }

      if (action === 'list') {
        const list = [...room.producers.entries()].map(([producerId, meta]) => ({
          producerId,
          publisherId: meta.socketId,
          tag: meta.tag,
          kind: meta.kind
        }))

        if (!list?.length) LogWarn('Stream', 'Stream_Socketware_t.js', 'No producers available to list within sfu room.')

        return callback({ list })
      }

      if (action === 'consume') {
        if (isOP) return callback({ err: 'op cannot receive own streams' })

        // Hard guarantee: only one stream consumer per user across all sockets
        await this.enforceSingleConsumerPerUser(socket, contentId)

        const { producerId, rtpCapabilities } = data
        if (!room.router.canConsume({ producerId, rtpCapabilities })) {
          LogErr('Stream', 'Stream_Socketware_t.js', 'Room router indicates not ready for consumption.')
          return callback({ err: 'cannot consume' })
        }

        if (!peer.recvTransport) {
          LogErr('Stream', 'Stream_Socketware_t.js', 'Consumption not possible - no resvTransport available.')
          return callback({ err: 'no recvTransport available' })
        }

        const consumer = await peer.recvTransport.consume({
          producerId,
          rtpCapabilities,
          paused: true
        })
        peer.consumers.set(producerId, consumer)

        let effectiveQualityKey = this.getActiveQualityFromWatchSeconds(socket)
        // Apply quality-bucket preferred layers (simulcast) before first resume
        try {
          const qualityKey = this.getActiveQualityFromWatchSeconds(socket)
          const policy     = this.QUALITY_LAYER_POLICY[qualityKey] || { allow: false }
          if (!policy.allow) {
            // deny video when no quality watch-seconds remain
            peer.consumers.delete(producerId)
            try { consumer.close() } catch {}
            return callback({ err: 'insufficient_tier' })
          }
          if (consumer.type === 'simulcast') {
            const pref = this.pickPreferredLayers(consumer, policy, qualityKey, room.producers.get(producerId))
            if (pref) {
              await consumer.setPreferredLayers(pref).catch(()=>{})
              effectiveQualityKey = this.getEffectiveQualityKey({
                producerMeta: room.producers.get(producerId),
                preferredLayers: pref,
                requestedQualityKey: qualityKey
              })
            }
          }
        } catch (_) {}

        // enable trace so I can periodically update "last packet sent" time for watch-seconds
        try { consumer.enableTrace({ types: ['rtp', 'keyframe', 'pli', 'fir', 'nack'] }) } catch (_) { /* some mediasoup builds don't expose this */ }

        consumer.on('transportclose', () => {
          peer.consumers.delete(producerId)
        })
        consumer.on('producerclose', () => {
          peer.consumers.delete(producerId)
          socket.emit('stream:ended', { producerId })
        })

        // handle watch-seconds upon stream consumption
        await this.watchSecondsGuard({ action: 'consume', socket, room, peer, consumer, producerId: data.producerId, qualityKey: effectiveQualityKey })

        { // extra logging
          // const meta = room.producers.get(producerId)
          // this.logConsumerStats(meta?.tag, consumer)
        }

        return callback({
          consumer: {
            id: consumer.id,
            producerId,
            kind: consumer.kind,
            rtpParameters: consumer.rtpParameters,
            type: consumer.type
          }
        })
      }

      if (action === 'resume') {
        const { producerId } = data
        const c = peer.consumers.get(producerId)
        if (!c) return callback({ err: 'no consumer' })

        // Hard guarantee: only one stream consumer per user across all sockets
        await this.enforceSingleConsumerPerUser(socket, contentId)

        let effectiveQualityKey = this.getActiveQualityFromWatchSeconds(socket)
        // Re-apply preferred layers according to current quality bucket before resuming
        try {
          if (c.type === 'simulcast') {
            const qualityKey = this.getActiveQualityFromWatchSeconds(socket)
            const policy     = this.QUALITY_LAYER_POLICY[qualityKey] || { allow: false }
            if (!policy.allow) return callback({ err: 'insufficient_tier' })
            const pref = this.pickPreferredLayers(c, policy, qualityKey, room.producers.get(producerId))
            if (pref) {
              await c.setPreferredLayers(pref).catch(()=>{})
              effectiveQualityKey = this.getEffectiveQualityKey({
                producerMeta: room.producers.get(producerId),
                preferredLayers: pref,
                requestedQualityKey: qualityKey
              })
            }
          }
        } catch (_) {}
        await c.resume()
        await c.requestKeyFrame?.().catch(()=>{})

        // handle watch-seconds upon stream resume
        await this.watchSecondsGuard({ action: 'resume', socket, room, peer, producerId: data.producerId, qualityKey: effectiveQualityKey })

        return callback({ ok: true })
      }

      if (action === 'pause') {
        const { producerId } = data
        const c = peer.consumers.get(producerId)
        if (!c) return callback({ err: 'no consumer' })
        await c.pause().catch(()=>{})

        // watch-seconds: mark paused / keep accumulator
        await this.watchSecondsGuard({ action: 'pause', socket, room, peer, producerId: data.producerId })

        return callback({ ok: true })
      }

      LogErr('Stream', 'Stream_Socketware_t.js', 'Bad action provided for receiving streams. uuid:', uuid)
      return callback({ err: 'bad action' })
    } catch (e) {
      LogErr('Stream', 'Stream_Socketware_t.js', 'Something went wrong with handle_ReceiveStreams: ', e.message)
      return callback({ err: e.message || 'receive error' })
    }
  }

  /**
   * Handles stream updates (pause, resume, layer selection)
   *
   * Manages producer pause/resume and consumer layer selection for stream quality control.
   *
   * Socket Event: `update#stream`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Stream update data
   * @param {string} data.action - Action type: 'pause', 'resume', 'layers'
   * @param {string} [data.tag] - Producer tag (pause, resume)
   * @param {string} [data.producerId] - Producer ID (layers)
   * @param {number} [data.spatialLayer] - Spatial layer index (layers)
   * @param {number} [data.temporalLayer] - Temporal layer index (layers)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Reads from: socket.locals.references, this.sfu.rooms
   * - Updates: mediasoup producer/consumer state
   * - Emits socket events: 'stream:update' to other users in room (pause/resume)
   *
   * @throws {callback} { err: string } - Error occurred
   * @throws {callback} { ok: true } - Success
   *
   * @note
   * - Pause/resume: affects producer (publisher side)
   * - Layers: affects all consumers of a producer in the room (listener side)
   * - Layer selection only applies to simulcast consumers
   */
  async handle_UpdateStream (socket, data = {}, callback = ()=>{}) {
    try {
      const contentId = this.getContentId(socket)
      if (!contentId) {
        LogErr('Stream', 'Stream_Socketware_t.js', 'handle_UpdateStream | No content id available attempting to update stream.')
        return callback({ err: 'no content id' })
      }

      const room = this.sfu.rooms.get(contentId)
      if (!room) {
        LogErr('Stream', 'Stream_Socketware_t.js', `handle_UpdateStream | No 'room' found.`)
        return callback({ err: 'no room' })
      }

      const peer = room.peers.get(socket.id)
      if (!peer) {
        LogErr('Stream', 'Stream_Socketware_t.js', `handle_UpdateStream | No 'peer' available.`)
        return callback({ err: 'no peer' })
      }

      const { action } = data || {}

      if (action === 'pause') {
        const { tag } = data
        const prod = peer.producers.get(tag)
        if (!prod) {
          LogErr('Stream', 'Stream_Socketware_t.js', `handle_UpdateStream | No 'producer' available to 'pause'.`)
          return callback({ err: 'no producer' })
        }
        await prod.pause()
        socket.to(contentId).emit('stream:update', { publisherId: socket.id, tag, state: { paused: true } })
        return callback({ ok: true })
      }

      if (action === 'resume') {
        const { tag } = data
        const prod = peer.producers.get(tag)
        if (!prod) {
          LogErr('Stream', 'Stream_Socketware_t.js', `handle_UpdateStream | No 'producer' available to 'resume'.`)
          return callback({ err: 'no producer' })
        }
        await prod.resume()
        socket.to(contentId).emit('stream:update', { publisherId: socket.id, tag, state: { paused: false } })
        return callback({ ok: true })
      }

      if (action === 'layers') {
        const { producerId, spatialLayer, temporalLayer } = data
        // set preferred layers on all consumers of this producer in this room
        for (const [, p] of room.peers.entries()) {
          const c = p.consumers.get(producerId)
          if (c && c.type === 'simulcast') {
            await c.setPreferredLayers({
              spatialLayer: Number.isInteger(spatialLayer) ? spatialLayer : undefined,
              temporalLayer: Number.isInteger(temporalLayer) ? temporalLayer : undefined
            })
          }
        }
        return callback({ ok: true })
      }

      return callback({ err: 'bad action' })
    } catch (e) {
      return callback({ err: e.message || 'update error' })
    }
  }

  /**
   * Handles explicit stream disconnection
   *
   * Tears down all WebRTC connections for a peer when explicitly requested.
   *
   * Socket Event: `disconnect#streams`
   *
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Disconnect request data (unused)
   * @param {Function} callback - Callback function for response
   *
   * @returns {Promise<void>}
   *
   * @sideeffects
   * - Calls teardownPeer() to clean up all peer resources
   *
   * @throws {callback} { err: string } - Error occurred
   * @throws {callback} { ok: true } - Success
   *
   * @note
   * - Also called automatically on socket disconnect event
   * - Gracefully handles errors during teardown
   */
  async handle_StreamDisconnect (socket, data, callback = ()=>{})
  {
    try {
      await this.teardownPeer(socket)
      callback && callback({ ok: true })
    } catch (e) {
      callback && callback({ err: e.message || 'disconnect error' })
    }
  }
}
