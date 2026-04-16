// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
// Orb.jsx
import React from 'react'
import styled, { keyframes } from 'styled-components'

const spinAndRaise = keyframes`
  0%   { top: 0px; }
  25%  { top: 4px; }
  50%  { top: 10px; }
  75%  { top: 4px; }
  100% { transform: rotate(360deg); top: 0px; }
`

const spin = keyframes`
  0%   { }
  100% { transform: rotate(360deg); }
`

const OrbWrapper = styled.div`
  display: grid;
  place-items: center;
  z-index: 10;
  ${props=>props?.sx}
`

const Orb = styled.div`
  position: relative;
  width: ${props => props.size || '200px'};
  height: ${props => props.size || '200px'};
  border-radius: 50%;
  animation: ${props => props.animation === 'spinAndRaise' ? spinAndRaise : spin} 2s linear infinite;
  animation-delay: ${props => props.delay || '0s'};
  box-shadow:
    inset 0 0 50px #fff,
    inset 20px 0 60px violet,
    inset -20px 0 60px ${props => props.color || 'blue'},
    inset 20px 0 300px violet,
    inset -20px 0 300px ${props => props.color || 'blue'},
    0 0 50px #fff,
    -10px 0 60px violet,
    10px 0 60px ${props => props.color || 'blue'};
`

export default
function OrbComponent({
  size = '200px',
  color = 'blue',
  delay = '0s',
  animation = 'spinAndRaise',
  sx = {}
}) {
  return (
    <OrbWrapper sx={sx}>
      <Orb size={size} color={color} delay={delay} animation={animation} />
    </OrbWrapper>
  )
}