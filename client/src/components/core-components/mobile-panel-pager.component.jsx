// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */

import React, { useMemo, useState } from 'react'
import styled from 'styled-components'
import { useDrag } from '@use-gesture/react'

const SWIPE_THRESHOLD = 72
const SWIPE_VELOCITY_THRESHOLD = 0.45
const GESTURE_INTENT_THRESHOLD = 8

const PagerViewport = styled.div`
  height: 100%;
  width: 100%;
  overflow: hidden;
  touch-action: pan-y;
`

const PagerTrack = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  transform: translate3d(calc(${props => props.$index * -100}% + ${props => props.$dragX || 0}px), 0, 0);
  transition: ${props => props.$isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
  will-change: transform;
`

const PagerPanel = styled.div`
  height: 100%;
  min-width: 100%;
  width: 100%;
  box-sizing: border-box;
  padding: 0;
  overflow: hidden;
  background-color: ${props => props.theme.void};

  & > * {
    width: 100%;
    min-width: 0;
    height: 100%;
    border: none !important;
  }

  & > * > * {
    border: none !important;
  }
`

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

const isInteractiveGestureTarget = target =>
  Boolean(target?.closest?.('input,textarea,select,[role="separator"],[data-swipe-ignore]'))

const getGestureIntent = (mx, my) => {
  const absX = Math.abs(mx)
  const absY = Math.abs(my)
  if (Math.max(absX, absY) < GESTURE_INTENT_THRESHOLD) return 'pending'
  return absX > absY ? 'horizontal' : 'vertical'
}

const getSwipeDirection = (movement, direction) => {
  if (movement !== 0) return movement < 0 ? 1 : -1
  return direction < 0 ? 1 : -1
}

export default
function MobilePanelPager ({
  isMobile,
  activeIndex,
  onActiveIndexChange,
  onEdgeSwipe,
  onRouteEdgeDrag,
  panels,
  children
}) {
  const [dragX, setDragX] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const maxIndex = Math.max(0, panels.length - 1)
  const safeActiveIndex = clamp(activeIndex || 0, 0, maxIndex)
  const renderedPanels = useMemo(() => isMobile
    ? panels.map(panel => ({
      key: panel.key,
      node: panel.render()
    }))
    : [],
  [isMobile, panels])

  const bind = useDrag((state) => {
    const {
      active,
      first,
      last,
      movement: [mx, my],
      direction: [xDir],
      velocity: [vx],
      event
    } = state

    if (isInteractiveGestureTarget(event?.target)) return

    const gestureIntent = getGestureIntent(mx, my)
    if (gestureIntent === 'pending') return
    if (gestureIntent === 'vertical') {
      setIsDragging(false)
      setDragX(0)
      return
    }

    const isAtLeftEdge = safeActiveIndex === 0 && mx > 0
    const isAtRightEdge = safeActiveIndex === maxIndex && mx < 0
    const isRouteEdgeDrag = isAtLeftEdge || isAtRightEdge

    event?.stopPropagation?.()
    if (event?.cancelable && Math.abs(mx) > 4) event.preventDefault()

    if (isRouteEdgeDrag && onRouteEdgeDrag) {
      setIsDragging(false)
      setDragX(0)
      onRouteEdgeDrag({
        active,
        first,
        last,
        movement: mx,
        direction: xDir,
        velocity: vx,
        event
      })
      return
    }

    if (active) setIsDragging(true)

    const resistance = isAtLeftEdge || isAtRightEdge ? 0.28 : 1
    setDragX(active ? mx * resistance : 0)

    if (last) {
      const viewportWidth = window.innerWidth || 1
      const displacedIndex = Math.round(safeActiveIndex - (mx / viewportWidth))
      const shouldCommit = displacedIndex !== safeActiveIndex || Math.abs(mx) > SWIPE_THRESHOLD || vx > SWIPE_VELOCITY_THRESHOLD

      if (shouldCommit) {
        const direction = getSwipeDirection(mx, xDir)
        const nextIndex = displacedIndex !== safeActiveIndex
          ? displacedIndex
          : safeActiveIndex + direction
        if (nextIndex < 0 || nextIndex > maxIndex) {
          onEdgeSwipe?.({ direction })
        } else {
          onActiveIndexChange(clamp(nextIndex, 0, maxIndex))
        }
      }
      setIsDragging(false)
      setDragX(0)
    }
  }, {
    filterTaps: true,
    pointer: { touch: true },
    eventOptions: { passive: false }
  })

  if (!isMobile) return children

  return (
    <PagerViewport {...bind()} data-mobile-panel-pager>
      <PagerTrack
        $index={safeActiveIndex}
        $dragX={dragX}
        $isDragging={isDragging}
      >
        {renderedPanels.map(panel => (
          <PagerPanel key={panel.key}>
            {panel.node}
          </PagerPanel>
        ))}
      </PagerTrack>
    </PagerViewport>
  )
}
