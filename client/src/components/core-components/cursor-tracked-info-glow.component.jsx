// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useRef, useState, useCallback } from 'react'
import styled from 'styled-components'

const HoverGate = styled.div`
  position: relative;
  isolation: isolate;
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;

  ${props => props?.sx}
`

const Content = styled.div`
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  transition: filter 120ms ease;
`

const InfoGlow = styled.div`
  position: absolute;
  inset: -15%;
  z-index: 0;
  pointer-events: none;
  filter: blur(48px);
  transition: opacity 220ms ease;

  background: radial-gradient(
    ellipse 120% 80% at var(--bx, 50%) var(--by, 50%),
    ${props => props.glowColor || 'red'} 0%,
    rgba(0,0,0,0) calc(${props => props.scale ?? 1} * 70%)
  );

  animation: glow 6s ease-in-out infinite alternate;

  @keyframes glow {
    0%   { transform: scale(0.96) translate(0,0); }
    50%  { transform: scale(1.04) translate(12px,-12px); }
    100% { transform: scale(0.96) translate(-12px,12px); }
  }

  transition: opacity 420ms ease-in-out;

  ${props => props?.sx}
`

export default function CursorTrackInfoGlow({
  children,
  glowColor = '#ff4d00',
  scale = 1,
  sx
}) {
  const hostRef = useRef(null)
  const glowRef = useRef(null)
  const [hovered, setHovered] = useState(false)

  const onMove = useCallback((e) => {
    const host = hostRef.current
    const glow = glowRef.current
    if (!host || !glow) return

    const r = host.getBoundingClientRect()
    const x = Math.min(Math.max(e.clientX - r.left, 0), r.width)
    const y = Math.min(Math.max(e.clientY - r.top, 0), r.height)

    glow.style.setProperty('--bx', `${(x / r.width) * 100}%`)
    glow.style.setProperty('--by', `${(y / r.height) * 100}%`)
  }, [])

  return (
    <HoverGate
      ref={hostRef}
      onPointerMove={onMove}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      sx={sx}
    >
      <InfoGlow
        ref={glowRef}
        glowColor={glowColor}
        scale={scale}
        sx={{
          animationPlayState: hovered ? 'running' : 'paused', 
          opacity: hovered ? 1 : 0
        }}
      />
      <Content>{children}</Content>
    </HoverGate>
  )
}