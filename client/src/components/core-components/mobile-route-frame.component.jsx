// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */

import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { useDrag } from '@use-gesture/react'
import { useLocation, useNavigate } from 'react-router-dom'
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'
import AppLogoAccessMode from './app-logo-access-mode.component.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

export const MOBILE_APP_ROUTES = [
  { key: 'home', label: 'Home', path: '/app/home' },
  { key: 'streams', label: 'Live', path: '/app/streams' },
  { key: 'groups', label: 'Groups', path: '/app/groups' },
  { key: 'chat', label: 'Chat', path: '/app/chat' }
]

const SWIPE_THRESHOLD = 82
const SWIPE_VELOCITY_THRESHOLD = 0.5
const ROUTE_TRANSITION_MS = 190

const MobileRouteFrameContext = createContext({
  activeRouteKey: undefined,
  handleRouteEdgeDrag: () => {},
  setRouteLabelOverride: () => {},
  setRouteActions: () => {}
})

export const useMobileRouteFrame = () => useContext(MobileRouteFrameContext)

const FrameShell = styled.div`
  height: 100%;
  width: 100%;
  position: relative;
  overflow: hidden;
`

const ContentTrack = styled.div`
  height: 100%;
  width: 100%;
  position: relative;
  display: ${props => props.$isPaneTrack ? 'flex' : 'block'};
  transform: ${props => props.$isPaneTrack
    ? `translate3d(calc(${props.$activeIndex * -100}% + ${props.$x}px), 0, 0)`
    : `translate3d(${props.$x}px, 0, 0)`};
  transition: ${props => props.$isDragging ? 'none' : `transform ${ROUTE_TRANSITION_MS}ms cubic-bezier(0.22, 0.84, 0.24, 1)`};
  will-change: transform;
`

const ActiveRoutePane = styled.div`
  height: 100%;
  width: 100%;
  position: relative;
  z-index: 2;
`

const CachedRoutePane = styled.div`
  height: 100%;
  min-width: 100%;
  width: 100%;
  position: ${props => props.$isMobile ? 'relative' : 'absolute'};
  inset: ${props => props.$isMobile ? 'auto' : 0};
  display: ${props => props.$isMobile || props.$active ? 'block' : 'none'};
  pointer-events: ${props => props.$active ? 'auto' : 'none'};
  visibility: ${props => props.$isMobile || props.$active ? 'visible' : 'hidden'};
  overflow: hidden;
`

const MobileRouteNav = styled.nav`
  --mobile-route-actions-width: ${props => props.$hasActions ? '110px' : '0px'};
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  z-index: 1400;
  display: none;
  pointer-events: none;
  padding: calc(max(12px, env(safe-area-inset-top)) + 4px) 0 28px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: block;
  }
`

const RouteNavScroller = styled.div`
  width: calc(100% - var(--mobile-route-actions-width));
  overflow-x: auto;
  overflow-y: hidden;
  pointer-events: auto;
  touch-action: pan-x;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;

  &::-webkit-scrollbar {
    display: none;
  }
`

const RouteNavItems = styled.div`
  width: max-content;
  min-width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 14px;
  padding: 0 26px 0 15px;
  box-sizing: border-box;
`

const RouteNavActions = styled.div`
  position: absolute;
  top: calc(max(12px, env(safe-area-inset-top)) + 2px);
  right: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  pointer-events: auto;
  width: var(--mobile-route-actions-width);
  box-sizing: border-box;
  padding: 0 14px 0 6px;
  min-height: 24px;
  border-left: 1px solid rgba(255, 255, 255, 0.26);
`

const RouteNavButton = styled.button`
  appearance: none;
  border: none;
  background: transparent;
  color: #fff;
  margin: 0;
  padding: 2px 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  opacity: ${props => props.$active ? 1 : 0.4};
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  text-shadow:
    0 1px 2px rgba(0, 0, 0, 0.95),
    0 2px 8px rgba(0, 0, 0, 0.86),
    0 0 18px rgba(0, 0, 0, 0.72);
`

const RouteNavLogoButton = styled.button`
  appearance: none;
  border: none;
  background: transparent;
  margin: 0;
  padding: 4px 2px 4px 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0.92;
  filter:
    drop-shadow(0 1px 2px rgba(0, 0, 0, 0.95))
    drop-shadow(0 2px 8px rgba(0, 0, 0, 0.86));

  svg {
    height: 14px;
    width: auto;
    fill: #fff;
  }
`

const RouteNavSubLabel = styled.span`
  font-weight: 200;
  opacity: 0.5;
`

const getRouteIndex = (pathname) =>
  MOBILE_APP_ROUTES.findIndex(route => pathname === route.path || (route.key === 'chat' && pathname.startsWith('/app/chat')))

const getRouteKey = (pathname) => {
  if (pathname.startsWith('/app/chat')) return 'chat'
  return MOBILE_APP_ROUTES.find(route => pathname === route.path)?.key
}

const isInteractiveGestureTarget = (target) =>
  Boolean(target?.closest?.([
    'button',
    'a',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '[role="separator"]',
    '[data-mobile-route-nav]',
    '[data-mobile-panel-pager]',
    '[data-swipe-ignore]'
  ].join(',')))

const getSwipeDirection = (movement, direction) => {
  if (movement !== 0) return movement < 0 ? 1 : -1
  return direction < 0 ? 1 : -1
}

const handleRouteNavWheel = (event) => {
  const navScroller = event.currentTarget
  const maxScrollLeft = navScroller.scrollWidth - navScroller.clientWidth
  if (maxScrollLeft <= 0) return

  const scrollDelta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
    ? event.deltaX
    : event.deltaY
  if (!scrollDelta) return

  event.preventDefault()
  navScroller.scrollLeft = Math.max(0, Math.min(maxScrollLeft, navScroller.scrollLeft + scrollDelta))
}

export default
function MobileRouteFrame ({ children, panes }) {
  const location = useLocation()
  const navigate = useNavigate()
  const isMobile = useMobileViewport()
  const [dragX, setDragX] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isCommitting, setIsCommitting] = useState(false)
  const [routeLabelOverrides, setRouteLabelOverrides] = useState({})
  const [routeActions, setRouteActionsState] = useState({})
  const commitTimerRef = useRef(null)
  const pendingRoutePathRef = useRef(null)

  const hasCachedPanes = Array.isArray(panes) && panes.length > 0
  const activeRouteIndex = useMemo(() => getRouteIndex(location.pathname), [location.pathname])
  const activeRouteKey = useMemo(() => getRouteKey(location.pathname), [location.pathname])
  const activeRouteActions = activeRouteKey ? routeActions[activeRouteKey] : undefined
  const isSwipeRoute = isMobile && activeRouteIndex >= 0

  const setRouteActions = useCallback((key, actions) => {
    if (!key) return

    setRouteActionsState(previous => {
      if (!actions) {
        if (!Object.prototype.hasOwnProperty.call(previous, key)) return previous

        const next = { ...previous }
        delete next[key]
        return next
      }

      if (previous[key] === actions) return previous
      return { ...previous, [key]: actions }
    })
  }, [])

  useEffect(() => () => {
    if (commitTimerRef.current) clearTimeout(commitTimerRef.current)
  }, [])

  useLayoutEffect(() => {
    if (pendingRoutePathRef.current !== location.pathname) return

    pendingRoutePathRef.current = null
    setIsDragging(true)
    setDragX(0)
    setIsCommitting(false)

    requestAnimationFrame(() => {
      setIsDragging(false)
    })
  }, [location.pathname])

  const frameContextValue = useMemo(() => ({
    activeRouteKey,
    handleRouteEdgeDrag: ({
      active,
      last,
      movement,
      direction: gestureDirection,
      velocity
    }) => {
      if (!isSwipeRoute || isCommitting) return

      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth || 1 : 1
      const maxIndex = MOBILE_APP_ROUTES.length - 1
      const isAtLeftEdge = activeRouteIndex === 0 && movement > 0
      const isAtRightEdge = activeRouteIndex === maxIndex && movement < 0
      const resistance = isAtLeftEdge || isAtRightEdge ? 0.28 : 1

      if (active) setIsDragging(true)
      setDragX(active ? movement * resistance : 0)

      if (!last) return

      const displacedIndex = Math.round(activeRouteIndex - (movement / viewportWidth))
      const routeDirection = getSwipeDirection(movement, gestureDirection)
      const shouldCommit = displacedIndex !== activeRouteIndex || Math.abs(movement) > SWIPE_THRESHOLD || velocity > SWIPE_VELOCITY_THRESHOLD
      const nextIndex = displacedIndex !== activeRouteIndex
        ? displacedIndex
        : activeRouteIndex + routeDirection
      const canCommit = shouldCommit && nextIndex >= 0 && nextIndex <= maxIndex

      if (canCommit) {
        finishRouteCommit(nextIndex, routeDirection)
      } else {
        setIsDragging(false)
        setIsCommitting(false)
        setDragX(0)
      }
    },
    setRouteLabelOverride: (key, label) => {
      setRouteLabelOverrides(previous => {
        if (!label) {
          const next = { ...previous }
          delete next[key]
          return next
        }

        return { ...previous, [key]: label }
      })
    },
    setRouteActions
  }), [activeRouteIndex, activeRouteKey, isCommitting, isSwipeRoute, setRouteActions])

  const finishRouteCommit = (nextIndex, direction) => {
    if (commitTimerRef.current) clearTimeout(commitTimerRef.current)

    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0
    setIsCommitting(true)
    setIsDragging(false)
    setDragX(direction * -viewportWidth)
    commitTimerRef.current = setTimeout(() => {
      pendingRoutePathRef.current = MOBILE_APP_ROUTES[nextIndex].path
      navigate(pendingRoutePathRef.current)
      commitTimerRef.current = null
    }, ROUTE_TRANSITION_MS)
  }

  const bind = useDrag((state) => {
    const {
      active,
      first,
      last,
      movement: [mx],
      direction: [xDir],
      velocity: [vx],
      event
    } = state

    if (!isSwipeRoute || isCommitting || isInteractiveGestureTarget(event?.target)) return
    if (event?.cancelable && Math.abs(mx) > 4) event.preventDefault()

    if (first) setIsDragging(true)

    const maxIndex = MOBILE_APP_ROUTES.length - 1
    const isAtLeftEdge = activeRouteIndex === 0 && mx > 0
    const isAtRightEdge = activeRouteIndex === maxIndex && mx < 0
    const resistance = isAtLeftEdge || isAtRightEdge ? 0.28 : 1
    setDragX(active ? mx * resistance : 0)

    if (last) {
      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth || 1 : 1
      const displacedIndex = Math.round(activeRouteIndex - (mx / viewportWidth))
      const direction = getSwipeDirection(mx, xDir)
      const shouldCommit = displacedIndex !== activeRouteIndex || Math.abs(mx) > SWIPE_THRESHOLD || vx > SWIPE_VELOCITY_THRESHOLD
      const nextIndex = displacedIndex !== activeRouteIndex
        ? displacedIndex
        : activeRouteIndex + direction
      const canCommit = shouldCommit && nextIndex >= 0 && nextIndex <= maxIndex

      if (canCommit) {
        finishRouteCommit(nextIndex, direction)
      } else {
        setIsDragging(false)
        setIsCommitting(false)
        setDragX(0)
      }
    }
  }, {
    axis: 'x',
    filterTaps: true,
    pointer: { touch: true },
    eventOptions: { passive: false }
  })

  return (
    <FrameShell>
      <MobileRouteFrameContext.Provider value={frameContextValue}>
        {hasCachedPanes
          ? (
            <ContentTrack
              {...bind()}
              $x={isMobile ? dragX : 0}
              $isDragging={isDragging}
              $isPaneTrack={isMobile}
              $activeIndex={Math.max(activeRouteIndex, 0)}
            >
              {panes.map(pane => (
                <CachedRoutePane
                  key={pane.key}
                  $active={activeRouteKey === pane.key}
                  $isMobile={isMobile}
                  aria-hidden={activeRouteKey !== pane.key}
                >
                  {pane.render()}
                </CachedRoutePane>
              ))}
            </ContentTrack>
          )
          : (
            <ContentTrack
              {...bind()}
              $x={isMobile ? dragX : 0}
              $isDragging={isDragging}
              $isPaneTrack={false}
              $activeIndex={0}
            >
              <ActiveRoutePane>
                {children}
              </ActiveRoutePane>
            </ContentTrack>
          )
        }
      </MobileRouteFrameContext.Provider>

      {isMobile && activeRouteKey && (
        <MobileRouteNav aria-label='Mobile app routes' data-mobile-route-nav $hasActions={Boolean(activeRouteActions)}>
          {activeRouteActions && (
            <RouteNavActions>
              {activeRouteActions}
            </RouteNavActions>
          )}
          <RouteNavScroller onWheel={handleRouteNavWheel}>
            <RouteNavItems>
              <RouteNavLogoButton
                type='button'
                aria-label='Home'
                onClick={() => navigate('/app/home')}
              >
                <AppLogoAccessMode height={14}/>
              </RouteNavLogoButton>
              {MOBILE_APP_ROUTES.map(route => (
                <RouteNavButton
                  key={route.key}
                  type='button'
                  $active={activeRouteKey === route.key}
                  onClick={() => navigate(route.path)}
                >
                  {route.key === 'chat' && routeLabelOverrides[route.key]
                    ? (
                      <>
                        Chat <RouteNavSubLabel>{routeLabelOverrides[route.key].replace('Chat ', '')}</RouteNavSubLabel>
                      </>
                    )
                    : (routeLabelOverrides[route.key] || route.label)}
                </RouteNavButton>
              ))}
            </RouteNavItems>
          </RouteNavScroller>
        </MobileRouteNav>
      )}
    </FrameShell>
  )
}
