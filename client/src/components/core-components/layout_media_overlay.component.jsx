// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// LayoutMediaOverlay.jsx
import React, { useRef, useCallback, useContext, useEffect, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { createPortal } from 'react-dom'
import PropTypes from 'prop-types'
import { useMedia } from '../../state_management/contexts/MediaContextProvider.js'
import Button from './button.component.jsx'

import TrashSVG from '../../assets/svgs/trash-solid.svg?react'
import ArrowSVG from '../../assets/svgs/long-arrow.svg?react'
const VidWrapper = styled.div`
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: auto;
  touch-action: none;
  cursor: ${props => props?.isOP ? 'grab' : 'default'};
  user-select: none;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255);
  background-color: ${props => props?.theme?.deepSpaceBay ?? 'rgba(0,0,0,.35)'};
  color: ${props => props?.theme.textino ? `${props?.theme.textino}4f` : 'rgba(255,255,255,.4)'};
  font-size: 10px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-style: solid;
  border-width: 3px;
  border-color: ${props => props?.theme?.deepSpaceBay};
`

const VidOverlay = styled.div`
  height: 100%;
  width: 100%;
  background-color: ${props => props?.atmosphericBay + 'D0'};
  backdrop-filter: blur(20px);
  position: absolute;

  z-index: 7;

  display: ${props => props?.isHovered ? 'flex' : 'none'};
  justify-content: center;
  align-items: center;
`

// tiny <video/> that binds a MediaStream
const Vid = ({ stream, muted = true, isOP=true }) => {
  const { ensurePlaying } = useMedia()
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.srcObject !== stream) el.srcObject = stream || null
    return () => { if (ref.current) ref.current.srcObject = null }
  }, [stream, muted])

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
    const onEmpty  = () => { void kick() }

    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('waiting', onStall)
    el.addEventListener('stalled', onStall)
    el.addEventListener('suspend', onStall)
    el.addEventListener('emptied', onEmpty)
    el.addEventListener('error', onStall)

    void kick()

    return () => {
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('waiting', onStall)
      el.removeEventListener('stalled', onStall)
      el.removeEventListener('suspend', onStall)
      el.removeEventListener('emptied', onEmpty)
      el.removeEventListener('error', onStall)
    }
  }, [stream, ensurePlaying])

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        zIndex: 6
      }}
    />
  )
}
Vid.propTypes = { stream: PropTypes.any, muted: PropTypes.bool, isOP: PropTypes.bool }

// stem: "L0L0" from "L0L0S3"
const stemOf = (id) => (id.match(/^(L\d+L\d+)S\d+$/) || [])[1] || ''

export default function LayoutMediaOverlay({
  slotStreams = {},
  isOP = true,
  muted = true,
  onSnap,
  onRemove
}) {
  const theme = useContext(ThemeContext) || {}
  const dragRef = useRef(null)

  const [isHovered, setHovered] = useState({})

  const getHost = (id) => document.getElementById(`media-anchor-key=${id}`)

  // find nearest other slot center within same LxLy stem
  const nearestOther = useCallback((fromId, gx, gy) => {
    const base = stemOf(fromId)
    if (!base) return null
    // query only anchors with same stem
    const nodes = Array.from(document.querySelectorAll(`[id^="media-anchor-key=${base}S"]`))
    let bestId = null
    let bestD = Infinity
    for (const n of nodes) {
      const id = (n.id || '').split('media-anchor-key=').pop()
      if (!id || id === fromId) continue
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
  const onPointerMove = useCallback((e) => {
    const d = dragRef.current
    if (!d) return
    d.ghost.style.transform = `translate(${e.clientX - d.startX}px, ${e.clientY - d.startY}px)`
  }, [])

  const cleanupDrag = useCallback(() => {
    const d = dragRef.current
    if (!d) return
    try { d.ghost?.remove() } catch {}
    dragRef.current = null
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    window.removeEventListener('keydown', onKeyDown)
  }, [onPointerMove])

  const onPointerCancel = useCallback(() => cleanupDrag(), [cleanupDrag])
  const onKeyDown = useCallback((e) => { if (e.key === 'Escape') cleanupDrag() }, [cleanupDrag])

  const onPointerUp = useCallback((e) => {
    const d = dragRef.current
    e.currentTarget?.releasePointerCapture?.(e.pointerId)
    if (!d) return cleanupDrag()

    const moved = Math.hypot(e.clientX - d.startX, e.clientY - d.startY)
    const gr = d.ghost.getBoundingClientRect()
    const gx = gr.left + d.w / 2 + window.scrollX
    const gy = gr.top + d.h / 2 + window.scrollY
    const toId = moved >= 6 ? nearestOther(d.id, gx, gy) : null

    // allow assignment even if taken; parent handles swap
    if (toId && toId !== d.id) {
      try { onSnap?.(d.id, toId) } finally { cleanupDrag() }
    } else {
      cleanupDrag()
    }
  }, [cleanupDrag, nearestOther, onSnap, slotStreams])

  const beginDrag = useCallback((id, e) => {
    if (!isOP) return
    if (e.button !== 0) return
    if (e.target.closest('[data-no-drag]')) return

    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)

    const host = getHost(id)
    if (!host) return
    const r = host.getBoundingClientRect()

    const ghost = document.createElement('div')
    ghost.style.cssText = `
      position:fixed; left:${r.left}px; top:${r.top}px; width:${r.width}px; height:${r.height}px;
      z-index:2147483647; pointer-events:none; border:2px dashed #60a5fa;
      background: rgba(96,165,250,.12);
      transform: translate(0,0);
    `
    document.body.appendChild(ghost)

    dragRef.current = { id, ghost, w: r.width, h: r.height, startX: e.clientX, startY: e.clientY }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('keydown', onKeyDown)
  }, [isOP, onPointerMove, onPointerUp, onPointerCancel, onKeyDown])

  // render portals for all known keys (immediate on prop change)
  const slotIds = Object.keys(slotStreams)

  // clear all hover state per slot upon slot assignment updates
  useEffect(() => { setHovered({}) }, [slotStreams])

  return (<>
    {slotIds.map(id => {
      const host = getHost(id)
      if (!host) return null // anchor not in dom yet

      return createPortal(
        <VidWrapper
          isOP={isOP}
          theme={theme}

          title={isOP ? 'drag to empty slot in this layer' : undefined}

          data-overlay-slot={id}

          onMouseEnter={_=>setHovered(p=>({ ...p, [id]: true }))}
          onMouseLeave={_=>setHovered(({ [id]: _, ...r }) => r)}

          onPointerDown={(e) => beginDrag(id, e)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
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
          </VidOverlay>
          <Vid stream={slotStreams[id]} muted={muted} isOP={isOP}/>
        </VidWrapper>,
        host
      )
    })}
  </>)
}

LayoutMediaOverlay.propTypes = {
  slotStreams: PropTypes.object, // { [slotId]: MediaStream }
  isOP: PropTypes.bool,
  muted: PropTypes.bool,
  onSnap: PropTypes.func,
  onRemove: PropTypes.func
}

LayoutMediaOverlay.defaultProps = {
  slotStreams: {},
  isOP: true,
  muted: true,
  onSnap: () => {},
  onRemove: () => {}
}