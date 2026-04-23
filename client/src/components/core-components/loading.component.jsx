// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React from 'react'
import styled, { keyframes } from 'styled-components'
import PropTypes from 'prop-types'

const LoadingAnimationKeyframes = keyframes`
  0% { transform: scale(3) }
  50% {transform: scale(2.4) translate(-2px, -2spx) }
  80% {transform: scale(2.1) }
  100% {transform: scale(1.5) }
`

const LoadingDots = styled.div`

  width: 60px;
  height: 60px;
  position: absolute;
  top: 50%;
  left: 50%;
  margin: -30px 0 0 -30px;
  transform: rotate(45deg);
  
  & > div {
    width: 6px;
    height: 6px;
    background: white;
    border-radius: 0;
    margin: -2px;
    float: left;
    margin-bottom: 12px;
    animation: ${LoadingAnimationKeyframes} 3s ease-in-out infinite;
    
    &:not(:nth-child(4n+4)){
      margin-right: 12px;
    }
    
            //row 1
    &:nth-child(1){
      animation-delay: 0s
    }

            //row 2
    &:nth-child(2),
    &:nth-child(5){
      animation-delay: .1s;
    }
    
            //row 3
    &:nth-child(3),
    &:nth-child(6),
    &:nth-child(9) {
      animation-delay: .2s
    }
            //row 4
    &:nth-child(4),
    &:nth-child(7),
    &:nth-child(10),
    &:nth-child(13) {
      animation-delay: .3s
    }
            //row 5
    &:nth-child(8),
    &:nth-child(11),
    &:nth-child(14) {
      animation-delay: .4s
    }
            //row 6
    &:nth-child(12),
    &:nth-child(15) {
      animation-delay: .5s
    }
            //row 7
    &:nth-child(16) {
      animation-delay: .6s
    }
    
  }
  
`

export default
function LoadingAnimation (props) {
  const handleDotRender = () => {
    const dots = []

    for (let i = 0; i < 16; i++) { dots.push(<div/>) }

    return dots
  }
  return (
    <div
      style={{
        position: 'relative',
        height: '100px',
        width: '100px',
        transform: `scale(${props.scale})`,
        ...props.sx
      }}
    >
      <LoadingDots>
        {handleDotRender().map(dot => dot)}
      </LoadingDots>
    </div>
  )
}

LoadingAnimation.displayName = 'Loading Animation'
LoadingAnimation.propTypes = {
  scale: PropTypes.number,
  sx: PropTypes.object
}
LoadingAnimation.defaultProps = {
  scale: 1,
  sx: {}
}
