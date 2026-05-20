// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// LayoutMediaOverlay.jsx
import React, { useRef, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import { useDrag } from '@use-gesture/react'
import { useMedia } from '../../state_management/contexts/MediaContextProvider.js'
import Button from './button.component.jsx'

import TrashSVG from '../../assets/svgs/trash-solid.svg?react'
import ArrowSVG from '../../assets/svgs/long-arrow.svg?react'

const OverlayPlane = styled.div`
  position: absolute;
  inset: 0;
  z-index: ${props => props?.zIndex ?? 6};
  pointer-events: none;
`

const VidWrapper = styled.div`
  position: absolute;
  box-sizing: border-box;
  z-index: ${props => props?.isDragging || props?.isSettling ? 6 : 5};
  pointer-events: auto;
  touch-action: none;
  cursor: ${props => props?.isOP ? (props?.isDragging ? 'grabbing' : 'grab') : 'default'};
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  box-shadow:
    inset 0 0 0 1px ${props => props?.theme?.textino ? `${props.theme.textino}24` : 'rgba(255,255,255,.14)'},
    ${props => props?.isDragging || props?.isSettling ? `0 18px 35px ${props?.theme?.deepSpaceBay ? `${props.theme.deepSpaceBay}80` : 'rgba(0,0,0,.35)'}` : 'none'};
  background-color: ${props => props?.theme?.deepSpaceBay ?? 'rgba(0,0,0,.35)'};
  color: ${props => props?.theme.textino ? `${props?.theme.textino}4f` : 'rgba(255,255,255,.4)'};
  font-size: 10px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-style: solid;
  border-width: 3px;
  border-color: ${props => props?.theme?.deepSpaceBay};
  border-radius: ${props => props?.slotBorderRadius || '5px'};
  overflow: hidden;
  transform: scale(${props => props?.isDragging ? 1.015 : 1});
  transition: ${props => props?.isDragging || props?.isSettling
    ? 'none'
    : 'left 160ms ease, top 160ms ease, width 220ms ease, height 220ms ease, transform 160ms ease, box-shadow 160ms ease'};
`

const VidOverlay = styled.div`
  height: 100%;
  width: 100%;
  border-radius: inherit;
  background-color: ${props => props?.atmosphericBay + 'D0'};
  backdrop-filter: blur(20px);
  position: absolute;

  z-index: 7;

  display: ${props => props?.isHovered ? 'flex' : 'none'};
  justify-content: center;
  align-items: center;
`

const LoadingTile = styled.div`
  position: absolute;
  inset: 0;
  border-radius: inherit;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${props => props?.theme?.deepSpaceBay};
  color: ${props => `${props.theme.textino}99`};
`

const LoadingSpinner = styled.div`
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid ${props => `${props.theme.textino}26`};
  border-top-color: ${props => `${props.theme.textino}AA`};
  animation: psSpin 800ms linear infinite;

  @keyframes psSpin {
    to { transform: rotate(360deg); }
  }
`

// tiny <video/> that binds a MediaStream
const Vid = ({ stream, muted = true, isOP=true, theme = {}, isHovered = false }) => {
  const { ensurePlaying, getStreamStats } = useMedia()
  const ref = useRef(null)
  const [isReady, setReady] = useState(false)
  const [stats, setStats] = useState(null)

  // Poll stream stats when hovered
  useEffect(() => {
    if (!isHovered || !stream || !getStreamStats) {
      setStats(null)
      return
    }
    let interval = null
    const poll = async () => {
      const s = await getStreamStats(stream)
      setStats(s)
    }
    void poll()
    interval = setInterval(poll, 1000)
    return () => clearInterval(interval)
  }, [stream, isHovered, getStreamStats])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    setReady(false)
    if (el.srcObject !== stream) el.srcObject = stream || null
    return () => { if (ref.current) ref.current.srcObject = null }
  }, [stream])

  // Mark the tile ready only once the video element has real frames to paint.
  useEffect(() => {
    const el = ref.current
    if (!el || !stream) return

    const markReady = () => setReady(true)
    const markLoading = () => setReady(false)

    el.addEventListener('loadeddata', markReady)
    el.addEventListener('canplay', markReady)
    el.addEventListener('playing', markReady)
    el.addEventListener('waiting', markLoading)
    el.addEventListener('stalled', markLoading)
    el.addEventListener('emptied', markLoading)
    el.addEventListener('error', markLoading)

    return () => {
      el.removeEventListener('loadeddata', markReady)
      el.removeEventListener('canplay', markReady)
      el.removeEventListener('playing', markReady)
      el.removeEventListener('waiting', markLoading)
      el.removeEventListener('stalled', markLoading)
      el.removeEventListener('emptied', markLoading)
      el.removeEventListener('error', markLoading)
    }
  }, [stream])

  // nudge on mount/change + on player stall-y events
  useEffect(() => {
    if (isOP) return

    const el = ref.current
    if (!el || !stream) return

    const kick = async () => {
      await ensurePlaying(stream)
      // autoplay fix once metadata lands
      el.play?.().catch(() => {})
    }

    const onMeta   = () => el.play?.().catch(() => {})
    const onStall  = () => { void kick() }

    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('waiting', onStall)
    el.addEventListener('stalled', onStall)
    el.addEventListener('suspend', onStall)
    el.addEventListener('emptied', onStall)
    el.addEventListener('error', onStall)

    void kick()

    return () => {
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('waiting', onStall)
      el.removeEventListener('stalled', onStall)
      el.removeEventListener('suspend', onStall)
      el.removeEventListener('emptied', onStall)
      el.removeEventListener('error', onStall)
    }
  }, [isOP, stream, ensurePlaying])

  return (
    <>
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: isReady ? 1 : 0,
          zIndex: 6
        }}
      />
      {!isReady && (
        <LoadingTile theme={theme}>
          <LoadingSpinner theme={theme} aria-label='Loading stream'/>
        </LoadingTile>
      )}
      {isHovered && stats && (
        <div style={{
          position: 'absolute',
          top: 6,
          left: 6,
          backgroundColor: 'rgba(0,0,0,0.65)',
          color: theme.textino || '#fff',
          padding: '2px 6px',
          borderRadius: 4,
          fontSize: 10,
          zIndex: 8,
          pointerEvents: 'none',
          whiteSpace: 'nowrap'
        }}>
          {stats.width}x{stats.height} • {Math.round(stats.fps)}fps
        </div>
      )}
    </>
  )
}
Vid.propTypes = { stream: PropTypes.any, muted: PropTypes.bool, isOP: PropTypes.bool, theme: PropTypes.object, isHovered: PropTypes.bool }

// layer: "L0" from "L0L0S3"
const layerOf = (id) => (id.match(/^(L\d+)L\d+S\d+$/) || [])[1] || ''
const DRAG_ACTIVATION_DISTANCE = 6
const SNAP_GRAVITY = 0.075
const SNAP_FRICTION = 0.72
const SNAP_MAX_RELEASE_SPEED = 38
const SNAP_SETTLE_DISTANCE = 0.45
const SNAP_SETTLE_SPEED = 0.45
const SNAP_MAX_TIME_MS = 1100
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const normalizeVector = (x, y) => {
  const length = Math.hypot(x, y)
  return length ? [x / length, y / length] : [0, 0]
}

export default function LayoutMediaOverlay({
  slotStreams = {},
  rootRef,
  isOP = true,
  muted = true,
  onSnap,
  onRemove,
  zIndex = 6
}) {
  const theme = useContext(ThemeContext) || {}
  const dragRef = useRef(null)
  const syncFrameRef = useRef(null)
  const moveFrameRef = useRef(null)
  const settleFrameRef = useRef(null)
  const streamKeysRef = useRef(new WeakMap())
  const streamKeyCountRef = useRef(0)

  const [isHovered, setHovered] = useState({})
  const [draggingId, setDraggingId] = useState(null)
  const [settlingId, setSettlingId] = useState(null)
  const [positions, setPositions] = useState({})

  const getHost = (id) => document.getElementById(`media-anchor-key=${id}`)

  const getStreamKey = useCallback((stream, fallback) => {
    if (!stream || typeof stream !== 'object') return fallback
    const existing = streamKeysRef.current.get(stream)
    if (existing) return existing

    const next = `stream-${streamKeyCountRef.current++}`
    streamKeysRef.current.set(stream, next)
    return next
  }, [])

  const readAnchorPosition = useCallback((id) => {
    const root = rootRef?.current
    const host = getHost(id)
    if (!root || !host) return null

    const rootRect = root.getBoundingClientRect()
    const hostRect = host.getBoundingClientRect()
    const hostStyle = window.getComputedStyle(host)

    return {
      left:   hostRect.left - rootRect.left,
      top:    hostRect.top  - rootRect.top,
      width:  hostRect.width,
      height: hostRect.height,
      borderRadius: hostStyle?.borderRadius || '5px'
    }
  }, [rootRef])

  const syncAnchorPositions = useCallback(() => {
    setPositions(prev => {
      const next = {}
      let changed = false

      Object.keys(slotStreams).forEach(id => {
        const position = readAnchorPosition(id)
        if (!position) return

        const streamKey = getStreamKey(slotStreams[id], id)
        const previous = prev[streamKey]

        next[streamKey] = dragRef.current?.key === streamKey && previous
          ? previous
          : position

        changed =
          changed ||
          !previous ||
          previous.left   !== next[streamKey].left   ||
          previous.top    !== next[streamKey].top    ||
          previous.width  !== next[streamKey].width  ||
          previous.height !== next[streamKey].height ||
          previous.borderRadius !== next[streamKey].borderRadius
      })

      changed = changed || Object.keys(prev).length !== Object.keys(next).length
      return changed ? next : prev
    })
  }, [getStreamKey, readAnchorPosition, slotStreams])

  const scheduleAnchorSync = useCallback(() => {
    if (syncFrameRef.current) return
    syncFrameRef.current = requestAnimationFrame(() => {
      syncFrameRef.current = null
      syncAnchorPositions()
    })
  }, [syncAnchorPositions])

  // Find nearest slot within the same layer. Dragging over another layer should not retarget there.
  const nearestAnchor = useCallback((fromId, gx, gy) => {
    const layer = layerOf(fromId)
    if (!layer) return null
    const nodes = Array.from(document.querySelectorAll(`[id^="media-anchor-key=${layer}L"]`))
    let bestId = null
    let bestD = Infinity
    for (const n of nodes) {
      const id = (n.id || '').split('media-anchor-key=').pop()
      if (!id) continue
      const r = n.getBoundingClientRect()
      const cx = r.left + r.width / 2 + window.scrollX
      const cy = r.top + r.height / 2 + window.scrollY
      const dx = cx - gx, dy = cy - gy
      const d = dx*dx + dy*dy
      if (d < bestD) { bestD = d; bestId = id }
    }
    return bestId
  }, [])

  // --- drag handlers (no cached anchors; resolve by id when needed) ---
  const flushDragPosition = useCallback(() => {
    moveFrameRef.current = null
    const d = dragRef.current
    if (!d) return

    setPositions(prev => ({
      ...prev,
      [d.key]: {
        ...d.origin,
        left: d.origin.left + d.dx,
        top:  d.origin.top  + d.dy
      }
    }))
  }, [])

  const cleanupDrag = useCallback(() => {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    setDraggingId(null)
    if (moveFrameRef.current) {
      cancelAnimationFrame(moveFrameRef.current)
      moveFrameRef.current = null
    }
    window.removeEventListener('keydown', onKeyDown)
  }, [])

  const settleDrag = useCallback((targetPosition, onSettled, release) => {
    const d = dragRef.current
    if (!d) return cleanupDrag()
    const { key } = d
    const currentPosition = {
      ...d.origin,
      left: d.origin.left + d.dx,
      top:  d.origin.top  + d.dy
    }
    const [fallbackX, fallbackY] = normalizeVector(d.dx, d.dy)
    const [directionX, directionY] = normalizeVector(
      release?.direction?.[0] || fallbackX,
      release?.direction?.[1] || fallbackY
    )
    const releaseSpeed = Array.isArray(release?.velocity)
      ? Math.hypot(release.velocity[0] || 0, release.velocity[1] || 0)
      : Number(release?.velocity) || 0
    const initialSpeed = release
      ? clamp(releaseSpeed * 38, 0, SNAP_MAX_RELEASE_SPEED)
      : 0

    let left = currentPosition.left
    let top = currentPosition.top
    let velocityX = directionX * initialSpeed
    let velocityY = directionY * initialSpeed
    let startedAt = null
    let lastAt = null

    setPositions(prev => ({
      ...prev,
      [key]: currentPosition
    }))
    setSettlingId(key)
    cleanupDrag()

    if (settleFrameRef.current) cancelAnimationFrame(settleFrameRef.current)

    const animate = (now) => {
      if (!startedAt) startedAt = now
      if (!lastAt) lastAt = now
      const step = Math.min((now - lastAt) / 16.67, 2)
      lastAt = now

      velocityX = (velocityX + (targetPosition.left - left) * SNAP_GRAVITY * step) * Math.pow(SNAP_FRICTION, step)
      velocityY = (velocityY + (targetPosition.top - top) * SNAP_GRAVITY * step) * Math.pow(SNAP_FRICTION, step)
      left += velocityX * step
      top += velocityY * step

      const distance = Math.hypot(targetPosition.left - left, targetPosition.top - top)
      const speed = Math.hypot(velocityX, velocityY)
      const isSettled = distance < SNAP_SETTLE_DISTANCE && speed < SNAP_SETTLE_SPEED
      const timedOut = now - startedAt > SNAP_MAX_TIME_MS

      setPositions(prev => ({
        ...prev,
        [key]: {
          ...targetPosition,
          left: isSettled || timedOut ? targetPosition.left : left,
          top:  isSettled || timedOut ? targetPosition.top  : top
        }
      }))

      if (isSettled || timedOut) {
        settleFrameRef.current = null
        setSettlingId(null)
        onSettled?.()
        return
      }

      settleFrameRef.current = requestAnimationFrame(animate)
    }

    settleFrameRef.current = requestAnimationFrame(animate)
  }, [cleanupDrag])

  const onKeyDown = useCallback((e) => {
    if (e.key !== 'Escape') return
    const d = dragRef.current
    if (!d) return cleanupDrag()
    settleDrag(d.origin)
  }, [cleanupDrag, settleDrag])

  const releaseDrag = useCallback((x, y, release) => {
    const d = dragRef.current
    if (!d) return cleanupDrag()

    const moved = Math.hypot(d.dx, d.dy)
    const gx = d.origin.left + (x - d.startX) + d.origin.width  / 2 + (rootRef?.current?.getBoundingClientRect()?.left || 0) + window.scrollX
    const gy = d.origin.top  + (y - d.startY) + d.origin.height / 2 + (rootRef?.current?.getBoundingClientRect()?.top  || 0) + window.scrollY
    const toId = moved >= DRAG_ACTIVATION_DISTANCE ? nearestAnchor(d.id, gx, gy) : null

    // allow assignment even if taken; parent handles swap
    if (toId && toId !== d.id) {
      const targetPosition = readAnchorPosition(toId)
      if (targetPosition) {
        settleDrag(targetPosition, () => onSnap?.(d.id, toId), release)
        return
      }
    }

    settleDrag(d.origin)
  }, [cleanupDrag, nearestAnchor, onSnap, readAnchorPosition, rootRef, settleDrag])

  const beginDrag = useCallback((id, x, y, event, cancel) => {
    if (!isOP || event?.target?.closest?.('[data-no-drag]') || (event?.button !== undefined && event.button !== 0)) {
      cancel?.()
      return false
    }
    if (settleFrameRef.current) {
      cancelAnimationFrame(settleFrameRef.current)
      settleFrameRef.current = null
      setSettlingId(null)
    }

    event?.preventDefault?.()
    event?.stopPropagation?.()

    const host = getHost(id)
    if (!host) return false
    const streamKey = getStreamKey(slotStreams[id], id)
    const origin = positions[streamKey] || readAnchorPosition(id)
    if (!origin) return false

    setDraggingId(streamKey)
    dragRef.current = { id, key: streamKey, origin, startX: x, startY: y, dx: 0, dy: 0 }

    window.addEventListener('keydown', onKeyDown)
    return true
  }, [getStreamKey, isOP, onKeyDown, positions, readAnchorPosition, slotStreams])

  const bindDrag = useDrag(({
    args: [id],
    first,
    last,
    movement: [mx, my],
    velocity,
    direction,
    xy: [x, y],
    event,
    cancel,
    canceled
  }) => {
    if (first && !beginDrag(id, x, y, event, cancel)) return

    const d = dragRef.current
    if (!d) return

    event?.preventDefault?.()
    event?.stopPropagation?.()

    d.dx = mx
    d.dy = my
    if (!moveFrameRef.current) moveFrameRef.current = requestAnimationFrame(flushDragPosition)

    if (last) {
      if (canceled) settleDrag(d.origin)
      else releaseDrag(x, y, { velocity, direction })
    }
  }, {
    enabled: isOP,
    pointer: { capture: true },
    eventOptions: { passive: false }
  })

  // Render tiles in one floating plane; anchors only provide geometry.
  const slotIds = useMemo(() => Object.keys(slotStreams), [slotStreams])
  const slotLayoutKey = useMemo(
    () => slotIds.map(id => `${id}:${getStreamKey(slotStreams[id], id)}`).join('|'),
    [getStreamKey, slotIds, slotStreams]
  )

  useLayoutEffect(() => {
    syncAnchorPositions()
  }, [slotLayoutKey, syncAnchorPositions])

  useEffect(() => {
    const update = () => scheduleAnchorSync()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [scheduleAnchorSync])

  useEffect(() => {
    const root = rootRef?.current
    if (!root || typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver(() => scheduleAnchorSync())
    observer.observe(root)
    slotIds
      .map(getHost)
      .filter(Boolean)
      .forEach(node => observer.observe(node))

    scheduleAnchorSync()

    return () => observer.disconnect()
  }, [rootRef, scheduleAnchorSync, slotIds, slotLayoutKey])

  useEffect(() => () => {
    if (syncFrameRef.current) {
      cancelAnimationFrame(syncFrameRef.current)
      syncFrameRef.current = null
    }
    if (moveFrameRef.current) {
      cancelAnimationFrame(moveFrameRef.current)
      moveFrameRef.current = null
    }
    if (settleFrameRef.current) {
      cancelAnimationFrame(settleFrameRef.current)
      settleFrameRef.current = null
    }
  }, [])

  // clear all hover state per slot upon slot assignment updates
  useEffect(() => { setHovered({}) }, [slotStreams])

  return (
    <OverlayPlane zIndex={zIndex}>
      {slotIds.map(id => {
        const stream = slotStreams[id]
        const isLoading = !stream
        const streamKey = getStreamKey(stream, id)
        const position = positions[streamKey]
        if (!position) return null

        return (
          <VidWrapper
            key={streamKey}
            isOP={isOP}
            isDragging={draggingId === streamKey}
            isSettling={settlingId === streamKey}
            slotBorderRadius={position.borderRadius}
            theme={theme}
            style={{
              left:   position.left,
              top:    position.top,
              width:  position.width,
              height: position.height
            }}

            title={isOP ? 'drag to nearest slot in this layer' : undefined}

            data-overlay-slot={id}

            onMouseEnter={_=>setHovered(p=>({ ...p, [id]: true }))}
            onMouseLeave={_=>setHovered(({ [id]: _, ...r }) => r)}

            {...bindDrag(id)}
          >
            <VidOverlay
              isHovered={isOP && !!isHovered[id]}
              theme={theme}
            >
              <>
                {/* up */}
                <ArrowSVG style={{
                  position: 'absolute',
                  top: 15,
                  left: '50%',
                  transform: 'translate(-50%, -50%) rotate(-90deg)',
                  height: '15px',
                  width: '15px',
                  fill: theme.textino + '30'
                }}/>

                {/* right */}
                <ArrowSVG style={{
                  position: 'absolute',
                  top: '50%',
                  right: 15,
                  transform: 'translate(50%, -50%) rotate(0deg)',
                  height: '15px',
                  width: '15px',
                  fill: theme.textino + '30'
                }}/>

                {/* down */}
                <ArrowSVG style={{
                  position: 'absolute',
                  bottom: 15,
                  left: '50%',
                  transform: 'translate(-50%, 50%) rotate(90deg)',
                  height: '15px',
                  width: '15px',
                  fill: theme.textino + '30'
                }}/>

                {/* left */}
                <ArrowSVG style={{
                  position: 'absolute',
                  top: '50%',
                  left: 15,
                  transform: 'translate(-50%, -50%) rotate(180deg)',
                  height: '15px',
                  width: '15px',
                  fill: theme.textino + '30'
                }}/>
              </>
  
              <div data-no-drag>
                <Button
                  style={{ position: 'relative', zIndex: 7 }}
                  margin={'0px'}
                  padding={'5px'}
                  borderWidth={'0 0 2px 0'}
                  backgroundColor={'rgba(0,0,0,0)'}
                  borderColor={theme.textino + '50'}
                  height={'35px'}
                  zIndex={7}
                  onClick={_=>onRemove(id)}
                  contents={<TrashSVG style={{ height: 18, width: 18, fill: theme.textino, flexShrink: 0 }}/>}
                  tooltipContents={'Remove Stream'}
                />
              </div>
            </VidOverlay>
            {isLoading
              ? (
                <LoadingTile theme={theme}>
                  <LoadingSpinner theme={theme} aria-label='Loading stream'/>
                </LoadingTile>
              )
              : <Vid stream={slotStreams[id]} muted={muted} isOP={isOP} theme={theme} isHovered={!!isHovered[id]}/>}
          </VidWrapper>
        )
      })}
    </OverlayPlane>
  )
}

LayoutMediaOverlay.propTypes = {
  slotStreams: PropTypes.object, // { [slotId]: MediaStream }
  rootRef: PropTypes.object,
  isOP: PropTypes.bool,
  muted: PropTypes.bool,
  onSnap: PropTypes.func,
  onRemove: PropTypes.func,
  zIndex: PropTypes.number
}

LayoutMediaOverlay.defaultProps = {
  slotStreams: {},
  rootRef: undefined,
  isOP: true,
  muted: true,
  onSnap: () => {},
  onRemove: () => {},
  zIndex: 6
}