// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useId } from 'react'
import PropTypes from 'prop-types'
import styled, { keyframes } from 'styled-components'

const hoverTumble = keyframes`
  0%, 100% { transform: translateY(-5%) scale(1); }
  50%      { transform: translateY(6%) scale(1.01); }
`

const spin = keyframes`
  0%   { transform: rotateZ(0deg); }
  100% { transform: rotateZ(360deg); }
`

const shimmer = keyframes`
  0%, 100% { opacity: 0.42; transform: translate(-9px, -8px) rotate(-20deg) scale(0.94); }
  50%      { opacity: 0.95; transform: translate(4px, 2px) rotate(-20deg) scale(1.08); }
`

const StarBitWrapper = styled.div`
  display: grid;
  place-items: center;
  position: relative;
  width: ${props => props.size || '200px'};
  height: ${props => props.size || '200px'};
  perspective: 640px;
  z-index: 10;
  ${props=>props?.sx}
`

const StarBitGem = styled.svg`
  width: 100%;
  height: 100%;
  overflow: visible;
  transform-style: preserve-3d;
  transform-origin: center;
  animation: ${spin} 14s linear infinite;
  animation-delay: ${props => props.delay || '0s'};
  filter:
    drop-shadow(0 0 4px ${props => props.glowColor || '#fff6d8'})
    drop-shadow(0 0 11px ${props => props.glowColor || '#fff6d8'});
`

const StarBitMotion = styled.div`
  width: 86%;
  height: 86%;
  animation: ${hoverTumble} 5.6s ease-in-out infinite;
  animation-delay: ${props => props.delay || '0s'};
  transform-style: preserve-3d;
`

const Glint = styled.ellipse`
  animation: ${shimmer} 2.4s ease-in-out infinite;
  animation-delay: ${props => props.delay || '0s'};
  transform-origin: center;
`

const Halo = styled.div`
  position: absolute;
  inset: 10%;
  border-radius: 50%;
  background: radial-gradient(circle, ${props => props.glowColor || '#fff6d8'}7A 0%, transparent 62%);
  filter: blur(8px);
  opacity: 0.48;
`

export default
function StarBits({
  size = '200px',
  color = '#8f4cff',
  glowColor = '#8452c652',
  colors,
  delay = '0s',
  animation = 'spinAndRaise',
  sx = {}
}) {
  const uid = useId().replace(/:/g, '')
  const palette = colors?.length ? colors : [
    color,
    '#ffffff',
    '#ff7df1',
    '#5ff2ff',
    '#fff07a',
    '#2b0f58'
  ]
  const [base, shine, warmFacet, coolFacet, goldFacet, shadow] = palette

  return (
    <StarBitWrapper size={size} sx={sx}>
      <Halo glowColor={glowColor}/>
      <StarBitMotion delay={delay}>
        <StarBitGem
          color={base}
          glowColor={glowColor}
          delay={delay}
          animation={animation}
          viewBox='0 0 100 100'
          role='img'
          aria-label='Star Bit'
        >
          <defs>
            <path
              id={`star-bit-shape-${uid}`}
              d='M50 5 C56 5 59 21 62 29 C68 23 76 17 80 20 C84 24 79 33 75 39 C84 40 96 43 97 49 C98 55 84 59 76 62 C80 70 84 79 80 83 C76 87 68 80 61 74 C59 84 55 97 49 98 C43 99 40 84 38 74 C31 80 22 87 18 83 C14 79 19 70 24 62 C15 59 3 55 3 49 C3 43 15 40 24 37 C20 29 15 21 19 17 C23 13 32 21 38 28 C41 19 44 5 50 5 Z'
            />
            <clipPath id={`star-bit-clip-${uid}`}>
              <use href={`#star-bit-shape-${uid}`}/>
            </clipPath>
            <radialGradient id={`body-${uid}`} cx='35%' cy='28%' r='76%'>
              <stop offset='0%' stopColor={shine} stopOpacity='0.95'/>
              <stop offset='18%' stopColor={warmFacet} stopOpacity='0.86'/>
              <stop offset='52%' stopColor={base}/>
              <stop offset='100%' stopColor={shadow}/>
            </radialGradient>
            <linearGradient id={`facet-a-${uid}`} x1='18%' y1='12%' x2='86%' y2='88%'>
              <stop offset='0%' stopColor={shine} stopOpacity='0.82'/>
              <stop offset='42%' stopColor={coolFacet} stopOpacity='0.58'/>
              <stop offset='100%' stopColor={shadow} stopOpacity='0.32'/>
            </linearGradient>
            <linearGradient id={`facet-b-${uid}`} x1='84%' y1='18%' x2='12%' y2='82%'>
              <stop offset='0%' stopColor={goldFacet} stopOpacity='0.76'/>
              <stop offset='54%' stopColor={warmFacet} stopOpacity='0.42'/>
              <stop offset='100%' stopColor={shadow} stopOpacity='0.22'/>
            </linearGradient>
          </defs>

          <use
            href={`#star-bit-shape-${uid}`}
            fill={`url(#body-${uid})`}
            stroke={shadow}
            strokeOpacity='0.74'
            strokeWidth='1.45'
            strokeLinejoin='round'
          />
          <g clipPath={`url(#star-bit-clip-${uid})`}>
            <polygon points='50,8 62,30 50,49 38,29' fill={shine} opacity='0.24'/>
            <polygon points='62,30 95,49 52,49' fill={`url(#facet-a-${uid})`} opacity='0.54'/>
            <polygon points='95,49 76,62 52,49' fill={coolFacet} opacity='0.28'/>
            <polygon points='76,62 50,96 52,49' fill={`url(#facet-b-${uid})`} opacity='0.5'/>
            <polygon points='50,96 24,62 52,49' fill={shadow} opacity='0.24'/>
            <polygon points='24,62 4,49 50,49' fill={warmFacet} opacity='0.42'/>
            <polygon points='4,49 38,29 50,49' fill={goldFacet} opacity='0.28'/>
            <polygon points='38,29 15,13 50,49' fill={shine} opacity='0.18'/>
            <polyline points='19,17 38,29 50,8 62,30 80,20' fill='none' stroke='rgba(255,255,255,0.36)' strokeWidth='1.2' strokeLinecap='round' strokeLinejoin='round'/>
            <polyline points='4,49 24,62 50,49 76,62 97,49' fill='none' stroke='rgba(255,255,255,0.3)' strokeWidth='1.2' strokeLinecap='round' strokeLinejoin='round'/>
            <polyline points='24,62 50,96 76,62' fill='none' stroke='rgba(0,0,0,0.22)' strokeWidth='1.2' strokeLinecap='round' strokeLinejoin='round'/>
            <circle cx='34' cy='30' r='3.1' fill='white' opacity='0.9'/>
            <circle cx='42' cy='22' r='1.3' fill='white' opacity='0.7'/>
            <circle cx='63' cy='62' r='1.9' fill='white' opacity='0.62'/>
            <Glint cx='45' cy='41' rx='22' ry='5.8' fill='white' opacity='0.64' delay={delay}/>
          </g>
          <use
            href={`#star-bit-shape-${uid}`}
            fill='none'
            stroke={shine}
            strokeOpacity='0.18'
            strokeWidth='2.4'
            strokeLinejoin='round'
          />
        </StarBitGem>
      </StarBitMotion>
    </StarBitWrapper>
  )
}

StarBits.propTypes = {
  size: PropTypes.string,
  color: PropTypes.string,
  glowColor: PropTypes.string,
  colors: PropTypes.arrayOf(PropTypes.string),
  delay: PropTypes.string,
  animation: PropTypes.oneOf(['spinAndRaise', 'spin']),
  sx: PropTypes.object
}