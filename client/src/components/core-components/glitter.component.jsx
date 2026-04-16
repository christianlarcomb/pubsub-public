// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import styled from 'styled-components'
import React from 'react'

const Glitter = styled.div`
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  overflow: hidden;
  perspective: 800px;

  height: 100%;
  width: 100%;

  transform: scale(${props => props.scale}) rotate(${props => props.deg});

  opacity: 0.8;
`

const Spark = styled.span`
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  mix-blend-mode: screen;
  will-change: transform, opacity;
  background: radial-gradient(circle, rgba(var(--rgb),1) 0%, rgba(var(--rgb),0.6) 45%, rgba(var(--rgb),0) 70%);

  /* one animation = no transform conflict */
  animation: sparkle var(--dur) ease-in-out infinite;
  animation-delay: var(--delay);

  @keyframes sparkle {
    0% {
      opacity: 0;
      transform: translateZ(var(--z)) scale(0.6) rotateX(0) rotateY(0) rotateZ(0);
    }
    50% {
      opacity: 1;
      transform: translateZ(var(--z)) scale(1.25) rotateX(var(--rx)) rotateY(var(--ry)) rotateZ(var(--rz));
    }
    100% {
      opacity: 0;
      transform: translateZ(var(--z)) scale(0.6) rotateX(360deg) rotateY(360deg) rotateZ(360deg);
    }
  }
`

export function Glitter3D({ count = 24, hue = [255, 0, 150], scale = '110%', deg = '90deg' }) {
  const rgb = `${hue[0]},${hue[1]},${hue[2]}`
  return (
    <Glitter scale={scale} deg={deg}>
      {Array.from({ length: count }).map((_, i) => {
        const x = Math.random() * 100
        const y = Math.random() * 100
        const size = (Math.random() * 2 + 2).toFixed(1) + 'px'
        const z = (Math.random() * 80 - 40).toFixed(0) + 'px'
        const dur = (2.2 + Math.random() * 2.6).toFixed(2) + 's'
        const delay = (Math.random() * 3).toFixed(2) + 's'
        const rx = (120 + Math.random() * 180).toFixed(0) + 'deg'
        const ry = (120 + Math.random() * 180).toFixed(0) + 'deg'
        const rz = (90 + Math.random() * 180).toFixed(0) + 'deg'

        return (
          <Spark
            key={i}
            style={{
              '--x': `${x}%`,
              '--y': `${y}%`,
              '--size': size,
              '--z': z,
              '--dur': dur,
              '--delay': delay,
              '--rx': rx,
              '--ry': ry,
              '--rz': rz,
              '--rgb': rgb
            }}
          />
        )
      })}
    </Glitter>
  )
}