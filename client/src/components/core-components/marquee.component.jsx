// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
// Marquee.jsx
import React, { useEffect, useRef, useState } from 'react'
import styled, { keyframes } from 'styled-components'

/**
 * <Marquee>
 * props:
 *   speedMs = 12000      // lower = faster
 *   gap = 32             // px gap between repeats
 *   pauseOnHover = true
 */
export default function Marquee({
  children,
  speedMs = 12000,
  gap = 32,
  pauseOnHover = false,
  className
}) {
  const ghostRef = useRef(null)
  const [w, setW] = useState(0)

  useEffect(() => {
    const r = () => setW(ghostRef.current?.getBoundingClientRect().width || 0)
    r()
    const obs = new ResizeObserver(r)
    if (ghostRef.current) obs.observe(ghostRef.current)
    return () => obs.disconnect()
  }, [children])

  return (
    <Wrap className={className} $pauseOnHover={pauseOnHover}>
      {/* measure once */}
      <Ghost ref={ghostRef}>{children}</Ghost>

      {/* two copies for seamless loop */}
      <Track
        $contentW={w}
        $gap={gap}
        $dur={Math.max(2000, speedMs)}
      >
        <Row style={{ paddingRight: gap }}>{children}</Row>
        <Row>{children}</Row>
      </Track>
    </Wrap>
  )
}

const scroll = keyframes`
  from { transform: translateX(0) }
  to   { transform: translateX(-50%) }
`

const Wrap = styled.div`
  position: relative;
  overflow: hidden;
  width: 100%;
  min-width: 0; /* important inside CSS grid */
  display: block;

  /* pause on hover when data-pause="1" */
  &[data-pause='1']:hover *[data-anim='track'] { animation-play-state: paused; }

  /* subtle edge fade */
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 24px, #000 calc(100% - 24px), transparent 100%);
`

const Ghost = styled.div`
  position: absolute;
  visibility: hidden;
  white-space: nowrap;
`

const Track = styled.div`
  display: inline-flex;
  white-space: nowrap;
  will-change: transform;
  animation: ${scroll} ${p => p.$dur}ms linear infinite;

  & > * { padding-right: ${p => p.$gap}px; }
`

const Row = styled.div`
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
  gap: 16px;
`