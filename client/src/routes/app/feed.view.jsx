// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// library imports
import React, { useContext, useRef, useEffect, useLayoutEffect, useState, useMemo, useCallback } from 'react'
import styled, { ThemeContext, keyframes, css } from 'styled-components'
import { useGesture } from '@use-gesture/react'
import { useNavigate } from 'react-router-dom'
import { useNavigator } from '../../state_management/contexts/NavigatorContext.js'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { emitter, emitModalPushEvent, emitModalPopEvent, emitNotificationEvent, emitContextMenuEvent } from '../../components/event-components/index.jsx'
import { Portal } from 'react-portal'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import Long from 'long'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'

// component imports
import ContentPreview from '../../components/core-components/content.preview.component.jsx'
import ProfileCard from '../../components/core-components/profile-card.component.jsx'
import ControlPanelModal from '../../modals/control-panel/index.jsx'
import ContentUnlockModal from '../../modals/purchase/content_unlock.modal.jsx'
import Button from '../../components/core-components/button.component.jsx'
import ContentCreateModal from '../../modals/content_create.modal.jsx'
import ReportSuspendModal from '../../modals/report_suspend.modal.jsx'

/* Core-Components */
import Field from '../../components/core-components/field.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'

/* Content Navbar */
import AddSVG from '../../assets/svgs/plus.svg?react'
import SearchSVG from '../../assets/svgs/search.svg?react'
import XSVG from '../../assets/svgs/x.svg?react'
import RefreshSVG from '../../assets/svgs/refresh.svg?react'
import AppLogoAccessMode from '../../components/core-components/app-logo-access-mode.component.jsx'
// icons
import ArrowLeftSVG from '../../assets/svgs/angle-left.svg?react'
import SignalStreamSVG from '../../assets/svgs/signal-stream.svg?react'
import UsersSVG from '../../assets/svgs/users.svg?react'
import ChatSVG from '../../assets/svgs/chat.svg?react'
import CursorTrackInfoGlow from '../../components/core-components/cursor-tracked-info-glow.component.jsx'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import FlagSVG from '../../assets/svgs/flag.svg?react'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import CheckSVG from '../../assets/svgs/check.svg?react'
import MiscMenuSVG from '../../assets/svgs/dots.svg?react'
import AngleLeftSVG from '../../assets/svgs/angle-left.svg?react'
import { useMobileRouteFrame } from '../../components/core-components/mobile-route-frame.component.jsx'
import { MOBILE_VIEWPORT_MEDIA, MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

import { DemoContent } from '../../misc/demo_data/data.js'

const FEED_MODE_ICON = {
  stream: SignalStreamSVG,
  group: UsersSVG,
  chat: ChatSVG,
}

const FeedModeIconStyled = styled.svg`
  height: 14px;
  width: 14px;
  fill: ${props => props.color};
  flex: 0 0 auto;
`

const FeedModeMenuShell = styled.div`
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  z-index: 20;
  width: 170px;
  padding: 8px;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  background: ${props => `${props.theme.deepSpaceBay}F4`};
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.24);
`

const FeedModeMenuButton = styled.button`
  width: 100%;
  min-height: 38px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  border: none;
  border-radius: 10px;
  background: ${props => props.$selected ? props.theme.atmosphericBay : 'transparent'};
  color: ${props => props.theme.textino};
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${props => props.theme.liteSpaceBay};
  }
`

const PreviewViewport = styled.div`
  height: 100%;
  width: auto;
  display: flex;
  &:hover { cursor: pointer; }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: none;
  }
`

const PreviewNavigation = styled.div`
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  margin-right: 5px;
`

const PreviewSlider = styled.div`
  height: calc(100% - 12px);
  width: max-content;
  min-width: 10px;
  max-width: 10px;
  flex: 0 0 auto;
  overflow: scroll;
  overflow-x: hidden;
  background-color: ${props => props.theme.atmosphericBay};
  margin: 6px;
  border-radius: 8px;
  transition: max-width 200ms ease;

  &:hover {
    max-width: 160px;
  }

  // Styling individual rows
  & > div {
    display: flex;
    gap: 4px;
    opacity: 0;
    transform: translateX(-8px);
    transform-origin: left center;
    pointer-events: none;
    transition: opacity 140ms ease, transform 200ms ease;
  }

  &:hover > div {
    opacity: 1;
    transform: translateX(0);
    pointer-events: auto;
  }

  &::-webkit-scrollbar {
    width: 0;
  }
`

const PreviewRow = styled.div`
  display: flex;
  gap: 4px;
  padding: 5px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 120ms ease, filter 120ms ease;
  background-color: ${({ $isCurrent, theme }) => $isCurrent ? `${theme.ashBay}C0` : 'transparent'};

  &:hover {
    background-color: ${({ $isCurrent, theme }) => $isCurrent ? `${theme.ashBay}E0` : `${theme.atmosphericBay}70`};
  }

  &:active {
    background-color: ${({ theme }) => `${theme.liteSpaceBay}D0`};
    filter: brightness(0.92);
  }
`

const ContentContainer = styled.div`
  position: relative;
  display: flex;
  height: 100%;
  width: 100%;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: block;
  }
`

const DataRenderWrapper = styled.div`
  height: 100%;
  width: 100%;

  display: flex;
  justify-content: center;
  align-items: center;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: block;
  }
`

const UsersList = styled.div`
  align-self: stretch;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: 30px;
  flex: 0 0 auto;
  min-height: 0;
  max-height: 100%;
  overflow-y: auto;
  box-sizing: border-box;
  padding: 10px;
`

const FeedUserColumn = styled.div`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 200px;
  gap: 10px;
  flex-shrink: 0;
`

const SocialMetricsShell = styled.div`
  display: flex;
  flex-direction: row;
  align-items: stretch;
  width: 100%;
  padding: 10px 8px;
  border-radius: 16px;
  border: 1px solid ${props => props.theme.ashBay};
  background: ${props => `${props.theme.atmosphericBay}C0`};
  box-sizing: border-box;
`

const SocialMetricStat = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-width: 0;
  gap: 2px;
`

const SocialMetricValue = styled.span`
  font-size: 15px;
  font-weight: 600;
  line-height: 1.15;
  color: ${props => props.theme.textino};
`

const SocialMetricLabel = styled.span`
  font-size: 10px;
  line-height: 1.15;
  font-weight: 500;
  color: ${props => props.theme.textino};
  opacity: 0.72;
`

const SocialMetricDivider = styled.div`
  width: 1px;
  align-self: stretch;
  margin: 2px 0;
  flex-shrink: 0;
  background: ${props => props.theme.ashBay};
`

const EngagementRail = styled.div`
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
`

const EngagementSlot = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  flex: 1 1 0;
  min-width: 0;
  gap: 4px;
`

const EngagementActionLabel = styled.span`
  font-size: 9px;
  line-height: 1.15;
  font-weight: 500;
  color: ${props => props.theme.textino};
  opacity: 0.72;
  text-align: center;
  max-width: 100%;
  white-space: nowrap;
`

const wheelCurrentFromBottom = keyframes`
  from {
    opacity: 0.32;
    filter: blur(2px);
    transform: translateY(56%) scale(0.9);
  }
  to {
    opacity: 1;
    filter: blur(0);
    transform: translateY(0) scale(1);
  }
`

const wheelCurrentFromTop = keyframes`
  from {
    opacity: 0.32;
    filter: blur(2px);
    transform: translateY(-56%) scale(0.9);
  }
  to {
    opacity: 1;
    filter: blur(0);
    transform: translateY(0) scale(1);
  }
`

const wheelGhostTopFromCenter = keyframes`
  from {
    top: 50%;
    opacity: 1;
    filter: blur(0);
    transform: translate(-50%, -50%) scale(1);
  }
  to {
    top: 12px;
    opacity: 0.32;
    filter: blur(2px);
    transform: translate(-50%, 0) scale(0.9);
  }
`

const wheelGhostTopFromAbove = keyframes`
  from {
    opacity: 0.12;
    transform: translate(-50%, -48px) scale(0.9);
  }
  to {
    opacity: 0.32;
    transform: translate(-50%, 0) scale(0.9);
  }
`

const wheelGhostBottomFromBelow = keyframes`
  from {
    opacity: 0.12;
    transform: translate(-50%, 48px) scale(0.9);
  }
  to {
    opacity: 0.32;
    transform: translate(-50%, 0) scale(0.9);
  }
`

const wheelGhostBottomFromCenter = keyframes`
  from {
    bottom: 50%;
    opacity: 1;
    filter: blur(0);
    transform: translate(-50%, 50%) scale(1);
  }
  to {
    bottom: 12px;
    opacity: 0.32;
    filter: blur(2px);
    transform: translate(-50%, 0) scale(0.9);
  }
`

const RollingWheelViewport = styled.div`
  position: relative;
  height: 100%;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
`

const RollingWheelStage = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    transform: translate3d(0, ${props => props.$pullRevealPx || 0}px, 0);
    transition: ${props => props.$suppressPullRevealTransition ? 'none' : 'transform 220ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
  }
`

const MobilePullRefreshLane = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: ${props => props.$revealPx}px;
  padding-left: max(0px, env(safe-area-inset-left));
  padding-right: max(0px, env(safe-area-inset-right));
  padding-top: max(0px, env(safe-area-inset-top));
  pointer-events: none;
`

const mobilePullRefreshSpin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`
const MOBILE_PULL_REFRESH_SPIN_DURATION_S = 1.05

const MobilePullRefreshIndicator = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  pointer-events: none;
  opacity: ${props => props.$opacity};
  transition: ${props => props.$instant ? 'none' : 'opacity 160ms ease'};

  svg {
    width: 22px;
    height: 22px;
    fill: ${props => props.theme.textino};
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.35));
    transform: rotate(${props => props.$progress * 120}deg);
    animation: ${props => props.$spinning ? css`${mobilePullRefreshSpin} ${MOBILE_PULL_REFRESH_SPIN_DURATION_S}s linear infinite` : 'none'};
  }
`

const WheelRow = styled.div`
  display: ${props => props.$useMobileGrid ? 'grid' : 'flex'};
  grid-template-columns: ${props => props.$useMobileGrid ? 'repeat(2, minmax(0, 1fr))' : 'none'};
  grid-template-rows: ${props => props.$useMobileGrid ? 'repeat(2, minmax(0, 1fr))' : 'none'};
  align-items: center;
  justify-content: center;
  gap: 10px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 100%;
    width: 100%;
    gap: ${props => props.$useMobileGrid ? '1px' : '0'};
  }
`

const WheelCenterRow = styled(WheelRow)`
  position: relative;
  z-index: 2;
  transform: translate3d(0, ${props => props.$dragY || 0}px, 0);
  transition: ${props => props.$isDragging ? 'none' : 'transform 190ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
  animation: ${({ $animate, $direction }) => {
    if (!$animate || !$direction) return 'none'
    return $direction > 0
      ? css`${wheelCurrentFromBottom} 280ms cubic-bezier(0.22, 0.84, 0.24, 1)`
      : css`${wheelCurrentFromTop} 280ms cubic-bezier(0.22, 0.84, 0.24, 1)`
  }};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 100%;
    width: 100%;
  }
`

const WheelGhostRow = styled(WheelRow)`
  position: absolute;
  left: 50%;
  transform: translateX(-50%) scale(0.9);
  opacity: 0.32;
  filter: blur(2px);
  pointer-events: none;
  z-index: 1;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 100%;
    width: 100%;
    opacity: 1;
    filter: none;
    transform: translate3d(-50%, 0, 0);
  }
`

const WheelGhostTopRow = styled(WheelGhostRow)`
  top: 12px;
  animation: ${({ $animate, $direction }) => {
    if (!$animate || !$direction) return 'none'
    return $direction > 0
      ? css`${wheelGhostTopFromCenter} 280ms cubic-bezier(0.22, 0.84, 0.24, 1)`
      : css`${wheelGhostTopFromAbove} 250ms cubic-bezier(0.2, 0.72, 0.2, 1)`
  }};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    top: 0;
    transform: translate3d(-50%, calc(-100% + ${props => props.$dragY || 0}px), 0);
    transition: ${props => props.$isDragging ? 'none' : 'transform 190ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
    animation: none;
  }
`

const WheelGhostBottomRow = styled(WheelGhostRow)`
  bottom: 12px;
  animation: ${({ $animate, $direction }) => {
    if (!$animate || !$direction) return 'none'
    return $direction > 0
      ? css`${wheelGhostBottomFromBelow} 250ms cubic-bezier(0.2, 0.72, 0.2, 1)`
      : css`${wheelGhostBottomFromCenter} 280ms cubic-bezier(0.22, 0.84, 0.24, 1)`
  }};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    top: 0;
    bottom: auto;
    transform: translate3d(-50%, calc(100% + ${props => props.$dragY || 0}px), 0);
    transition: ${props => props.$isDragging ? 'none' : 'transform 190ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
    animation: none;
  }
`

const NavBarContainer = styled.div`
  display: flex;
  height:  100%;
  width:   calc(100% - 20px);
  justify-content: space-between;
  align-items: center;
  padding: 0 10px 0 10px;

  -webkit-user-select: none; /* chrome/safari */
  -moz-user-select: none;    /* firefox */
  -ms-user-select: none;     /* ie/edge */
  user-select: none;         /* modern browsers */

  section {
    display: flex;

    div {
      margin: 0 8px;
    }
  }
`

const MobileSearchDock = styled.div`
  position: relative;
  height: 100%;
  width: 100%;
  z-index: 1600;
  box-sizing: border-box;
  overflow: hidden;
  background: ${props => `${props.theme.void}F7`};
  color: ${props => props.theme.textino};
`

const MobileSearchHeader = styled.div`
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 3;
  padding: calc(max(12px, env(safe-area-inset-top)) + 8px) 14px 18px;
  box-sizing: border-box;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: ${props => `linear-gradient(
      to bottom,
      ${props.theme.void}F4 0%,
      ${props.theme.void}D8 56%,
      ${props.theme.void}60 84%,
      ${props.theme.void}00 100%
    )`};
    backdrop-filter: blur(14px) saturate(120%);
    -webkit-backdrop-filter: blur(14px) saturate(120%);
  }

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: ${props => `linear-gradient(
      to bottom,
      ${props.theme.void}78 0%,
      ${props.theme.void}24 72%,
      ${props.theme.void}00 100%
    )`};
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }

  & > * {
    position: relative;
    z-index: 1;
  }
`

const MobileSearchFieldRow = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 2px;
`

/** Mirrors desktop suggestion footer: bias / feed type / nsfw from account prefs (full-width strip under search header). */
const MobileSearchPrefsStrip = styled.div`
  width: 100%;
  margin-top: 10px;
  padding: 0 6px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: ${props => props.theme.textino};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;

  .mobile-search-prefs-label {
    opacity: 0.3;
  }
`

const MobileSearchPrefPill = styled.div`
  min-width: 0;
  display: inline-flex;
  align-items: center;
  padding: 1px;
  border: 1px solid ${props => props.theme.textino + '14'};
  border-radius: 999px;
  background: ${props => props.theme.atmosphericBay + '55'};
  overflow: hidden;

  span {
    min-width: 0;
    padding: 0 6px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  span:first-child {
    border-radius: 999px 0 0 999px;
    background: ${props => props.theme.textino + '18'};
    color: ${props => props.theme.textino + '85'};
  }

  span:last-child {
    color: ${props => props.theme.textino + '85'};
  }
`

const DesktopSearchSuggestionPanel = styled.div`
  min-width: 100%;
  max-width: min(500px, calc(100vw - 28px));
  height: auto;
  position: absolute;
  margin-bottom: 40px;
  bottom: 5px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  display: ${props => props.$show ? 'flex' : 'none'};
  justify-content: center;
  align-items: stretch;
  flex-direction: column;
  box-sizing: border-box;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  background: ${props => `${props.theme.deepSpaceBay}F0`};
  backdrop-filter: blur(20px) saturate(120%);
  -webkit-backdrop-filter: blur(20px) saturate(120%);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.24);
  overflow: hidden;

  & button {
    transition: background-color 0.14s ease, filter 0.12s ease;
  }

  @media (hover: hover) and (pointer: fine) {
    & button:hover {
      background: ${props => props.theme.liteSpaceBay + '55'} !important;
    }
  }

  & button:active {
    background: ${props => props.theme.atmosphericBay + '70'} !important;
    filter: brightness(0.86);
  }
`

const DesktopSearchSuggestionDivider = styled.div`
  height: 1px;
  width: calc(100% - 18px);
  margin: 0 auto;
  flex-shrink: 0;
  background: #ffffff17;
`

const DesktopSearchPreferenceStrip = styled.div`
  width: 100%;
  padding: 4px 5px 0;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 40px;
  color: ${props => props.theme.textino};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;

  .desktop-search-prefs-label {
    opacity: 0.3;
  }
`

const DesktopSearchPreferencePill = styled(MobileSearchPrefPill)`
  background: ${props => props.theme.atmosphericBay + '55'};
`

const MobileSearchInputShell = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  min-height: 42px;
  display: flex;
  align-items: center;
  gap: 0;
  margin-right: 2px;
  border-radius: 999px;
  background-color: ${props => props.theme.atmosphericBay};
`

const MobileSearchIconCell = styled.div`
  width: 32px;
  height: 42px;
  flex: 0 0 32px;
  display: flex;
  justify-content: center;
  align-items: center;
`

const MobileSearchInput = styled.input`
  min-width: 0;
  width: 100%;
  height: 42px;
  padding: 0 12px 0 0;
  border: none;
  outline: none;
  background: transparent;
  color: ${props => props.theme.textino};
  font-size: 16px;

  &::placeholder {
    color: ${props => props.theme.textino};
    opacity: 0.5;
  }
`

const MobileSearchIconButton = styled.button`
  appearance: none;
  border: none;
  border-radius: 999px;
  width: 42px;
  min-width: 42px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  margin: 0 0 0 2px;
  background: ${props => props.theme.atmosphericBay};
  color: ${props => props.theme.textino};
  cursor: pointer;
`

const MobileSearchSuggestionList = styled.div`
  height: 100%;
  padding: 110px 14px calc(max(16px, env(safe-area-inset-bottom)) + 16px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
`

const MobileSearchSuggestionDivider = styled.div`
  width: 100%;
  height: 1px;
  flex-shrink: 0;
  background: #ffffff17;
`

const MobileSearchSuggestionButton = styled.button`
  appearance: none;
  width: 100%;
  height: 55px;
  min-height: 55px;
  flex: 0 0 55px;
  display: grid;
  grid-template-columns: 24px 1fr;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: ${props => props.theme.textino};
  font-size: 15px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, filter 0.12s ease;
  -webkit-tap-highlight-color: transparent;

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      background: ${props => props.theme.liteSpaceBay + '55'};
    }
  }

  &:active {
    background: ${props => props.theme.atmosphericBay + '70'};
    filter: brightness(0.86);
  }
`

const ActiveMobileSearchPill = styled.button`
  appearance: none;
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 1;
  max-width: min(260px, calc(100vw - 28px));
  height: 30px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 10px;
  border: 1px solid ${props => props.theme.textino + '18'};
  border-radius: 999px;
  background: ${props => `${props.theme.deepSpaceBay}E8`};
  color: ${props => props.theme.textino};
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.22);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  font-size: 12px;
  cursor: pointer;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

`

const MobileRouteActions = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
`

const MobileRouteActionButton = styled.button`
  appearance: none;
  border: none;
  background: transparent;
  color: #fff;
  margin: 0;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${props => props.$gap || 0}px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  opacity: 1;
  text-shadow:
    0 1px 2px rgba(0, 0, 0, 0.95),
    0 2px 8px rgba(0, 0, 0, 0.86),
    0 0 18px rgba(0, 0, 0, 0.72);

  svg {
    filter:
      drop-shadow(0 1px 2px rgba(0, 0, 0, 0.95))
      drop-shadow(0 2px 8px rgba(0, 0, 0, 0.86));
  }
`

const ContentUnavailableSection = styled.div`
  position: absolute;
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  color: gray;
  flex-wrap: wrap;
  flex-direction: column;

  user-select: none; /* standard */
  -webkit-user-select: none; /* safari */
  -moz-user-select: none; /* firefox */
  -ms-user-select: none; /* ie/edge */

  & > div:nth-child(1) {
    color: white;
    font-size: 20px;
    opacity: 0.5;
  }

  & > div:nth-child(2) {
    color: white;
    font-size: 14px;
    opacity: 0.3;
  }

  ${props => props.$flexBelowPull && css`
    position: relative;
    flex: 1 1 0;
    align-self: stretch;
    min-height: 0;
    width: 100%;
  `}
`

const MobileEmptyFeedShell = styled.div`
  position: relative;
  height: 100%;
  width: 100%;
  overflow: hidden;
`

const MobileEmptyShift = styled.div`
  position: relative;
  height: 100%;
  width: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    transform: translate3d(0, ${props => props.$pullRevealPx || 0}px, 0);
    transition: ${props => props.$suppressPullRevealTransition ? 'none' : 'transform 220ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
  }
`

const WID_BASE = 420
const DELTA_REQ = 390
const MAX_VIEWABLE_CARDS = 5
const MOBILE_FEED_DENSITIES = [1, 4]
const SUGGEST_DEBOUNCE_MS = 180
const EMPTY_FEED_RETRY_ACTIVE_VISIBLE_MS = 100
const EMPTY_FEED_RETRY_ACTIVE_HIDDEN_MS = 1000
const EMPTY_FEED_RETRY_IDLE_VISIBLE_MS = 3000
const EMPTY_FEED_RETRY_IDLE_HIDDEN_MS = 10000
const CARD_EXPIRY_SWEEP_MIN_MS = 1000
const CARD_EXPIRY_SWEEP_MAX_MS = 30000
const DEMO_FETCH_LIMIT = 8
const FUTURE_PREFETCH_TARGET = 8
/** Mobile: pull down past this distance (px) on the first page to refresh after release. */
const MOBILE_PULL_REFRESH_TRIGGER_PX = 232
/** Pull strip height cap (px); feed translates down so tile layout size stays unchanged. */
const MOBILE_PULL_REFRESH_MAX_REVEAL_PX = 200
const FEED_CONTENT_MODES = [
  { key: 'stream', label: 'Live', requestType: 'stream' },
  { key: 'group', label: 'Groups', requestType: 'group' },
  { key: 'chat', label: 'Chat', route: '/app/chat' }
]

const FEED_MODE_ROUTE_BY_KEY = {
  stream: '/app/streams',
  group: '/app/groups',
  chat: '/app/chat'
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

const getSwipeDirection = (movement, direction) => {
  if (movement !== 0) return movement < 0 ? 1 : -1
  return direction < 0 ? 1 : -1
}

const feedPageHasContent = (pageIndex, totalCount, perPage) =>
  pageIndex >= 0 && pageIndex * perPage < Math.max(0, totalCount)

const normalizeFeedModeKey = (mode) => {
  const normalizedMode = String(mode || '').trim().toLowerCase()

  if (normalizedMode === 'streams' || normalizedMode === 'stream') return 'stream'
  if (normalizedMode === 'groups' || normalizedMode === 'group') return 'group'
  if (normalizedMode === 'chat') return 'chat'

  return 'stream'
}

const getContentViewNumber = (width) => {
  const contentToShow = Math.ceil((width - WID_BASE) / DELTA_REQ)
  return Math.max(1, Math.min(MAX_VIEWABLE_CARDS, contentToShow))
}

const normalizeMobileFeedDensity = value => MOBILE_FEED_DENSITIES.includes(Number(value)) ? Number(value) : 1

/** MOCK-only: suggest titles from demo feed items whose title/description matches the prefix (no socket). */
const buildDemoFeedSuggestions = (prefix, feedModeKey) => {
  const needle = String(prefix || '').trim().toLowerCase()
  if (!needle) return []

  const wantStream = feedModeKey === 'stream'
  const wantGroup = feedModeKey === 'group'

  const matchScore = (text) => {
    if (!text) return 0
    if (text.includes(needle)) return 4
    const words = text.split(/\s+/).filter(Boolean)
    if (words.some(w => w.startsWith(needle))) return 3
    if (words.some(w => w.includes(needle))) return 2
    return 0
  }

  const scored = []
  for (const item of DemoContent) {
    const type = item?.preferences?.content?.type
    if (wantStream && type !== 'stream') continue
    if (wantGroup && type !== 'group') continue

    const title = String(item?.content?.text?.title || '')
    const description = String(item?.content?.text?.description || '')
    const t = title.toLowerCase()
    const d = description.toLowerCase()
    const s = Math.max(matchScore(t), matchScore(d) * 0.75)
    if (s <= 0) continue
    scored.push({ display: title, score: s })
  }

  scored.sort((a, b) => b.score - a.score || String(a.display).localeCompare(String(b.display)))

  const seen = new Set()
  const out = []
  for (const row of scored) {
    if (!row.display || seen.has(row.display)) continue
    seen.add(row.display)
    out.push({ display: row.display })
    if (out.length >= 12) break
  }
  return out
}

/* eslint-disable react/prop-types -- module helper; mirrors FeedView search handlers */
/** Isolated tree so typing does not re-render `FeedView` (keeps keyboard focus stable). */
function MobileFeedSearchDock ({
  seedDraft,
  theme,
  demoFeedModeKey,
  searchPrefsSummary,
  onSubmitLine,
  onClose,
  onFeedReset
}) {
  const [draft, setDraft] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [_suggestLoading, setSuggestLoading] = useState(false)
  const [_suggestError, setSuggestError] = useState(null)
  const [draftCommitted, setDraftCommitted] = useState(false)
  const inputRef = useRef(null)
  const suggestTimerRef = useRef(null)

  useLayoutEffect(() => {
    setDraft(seedDraft)
    setDraftCommitted(false)
    setSuggestions([])
    setSuggestError(null)
    const frameId = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(frameId)
  }, [seedDraft])

  useEffect(() => {
    if (!draft?.trim()) {
      setSuggestions([])
      setSuggestError(null)
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
      return
    }

    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)

    suggestTimerRef.current = setTimeout(() => {
      if (process.env.REACT_APP_DATA_MODE === 'MOCK') {
        setSuggestLoading(false)
        setSuggestError(null)
        setSuggestions(buildDemoFeedSuggestions(draft, demoFeedModeKey))
        return
      }

      setSuggestLoading(true)
      setSuggestError(null)

      SESSION_SOCKET?.emit('fetch#suggestions', { prefix: draft }, (res) => {
        const { success = false, suggestions: incoming = [], message, detail } = res || {}
        if (!success) {
          setSuggestError(message || detail || 'suggest_failed')
          setSuggestions([])
        } else {
          setSuggestions(Array.isArray(incoming) ? incoming : [])
        }
        setSuggestLoading(false)
      })
    }, SUGGEST_DEBOUNCE_MS)

    return () => {
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
    }
  }, [draft, demoFeedModeKey])

  const displaySuggestions = draft?.trim() ? (suggestions || []) : []
  const showSuggestions = Boolean(displaySuggestions.length) && !draftCommitted

  const handleReset = () => {
    setDraft('')
    setSuggestions([])
    setDraftCommitted(false)
    onFeedReset()
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return (
    <MobileSearchDock theme={theme}>
      <MobileSearchHeader theme={theme}>
        <MobileSearchFieldRow>
          <MobileSearchInputShell theme={theme}>
            <MobileSearchIconCell>
              <SearchSVG style={{ height: 14, width: 14, fill: theme.textino + '80' }}/>
            </MobileSearchIconCell>
            <MobileSearchInput
              ref={inputRef}
              theme={theme}
              type='text'
              value={draft}
              placeholder='Search...'
              autoCapitalize='none'
              autoCorrect='off'
              spellCheck={false}
              onChange={(event) => {
                setDraft(event.target.value)
                setDraftCommitted(false)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                const text = event.currentTarget.value
                setDraftCommitted(true)
                onSubmitLine(text)
              }}
            />
          </MobileSearchInputShell>
          <MobileSearchIconButton
            theme={theme}
            type='button'
            aria-label='Reset search'
            onClick={handleReset}
          >
            <RefreshSVG style={{ height: 16, width: 16, fill: theme.textino + 'A0' }}/>
          </MobileSearchIconButton>
          <MobileSearchIconButton
            theme={theme}
            type='button'
            aria-label='Close search'
            onClick={onClose}
          >
            <XSVG style={{ height: 13, width: 13, fill: theme.textino + 'A0' }}/>
          </MobileSearchIconButton>
        </MobileSearchFieldRow>

        <MobileSearchPrefsStrip
          theme={theme}
          title={`Account Preferences: bias ${searchPrefsSummary.bias} • type ${searchPrefsSummary.type} • nsfw ${searchPrefsSummary.nsfw}`}
        >
          <span className='mobile-search-prefs-label'>Account Preferences:</span>
          {Object.entries(searchPrefsSummary).map(([key, value]) => (
            <MobileSearchPrefPill theme={theme} key={`mobile-search-pref-${key}`}>
              <span>{key}</span>
              <span>{value}</span>
            </MobileSearchPrefPill>
          ))}
        </MobileSearchPrefsStrip>
      </MobileSearchHeader>

      {showSuggestions && (
        <MobileSearchSuggestionList theme={theme}>
          {[...displaySuggestions]
            .slice()
            .reverse()
            .map((suggestion, i) => (
              <React.Fragment key={`mobile-search-suggestion-${i}-${suggestion?.display || ''}`}>
                {i > 0 && <MobileSearchSuggestionDivider/>}
                <MobileSearchSuggestionButton
                  theme={theme}
                  type='button'
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    const text = suggestion?.display || ''
                    setDraft(text)
                    setDraftCommitted(true)
                    onSubmitLine(text)
                  }}
                >
                  <div style={{ opacity: 0.3 }}>{i + 1}.</div>
                  <div>{suggestion?.display}</div>
                </MobileSearchSuggestionButton>
              </React.Fragment>
            ))}
        </MobileSearchSuggestionList>
      )}
    </MobileSearchDock>
  )
}
/* eslint-enable react/prop-types */

MobileFeedSearchDock.modalConfig = {
  mobileFullscreen: true,
  mobileTransparentChrome: true
}

/* eslint-disable react/prop-types -- feed column props mirror ProfileCard contract */
function FeedUserProfileColumn ({
  userDoc,
  effectiveFollowing,
  followPending,
  onToggleFollow,
  onOpenDm,
  onMiscMenu,
  showMiscButton
}) {
  const theme = useContext(ThemeContext)
  const { userState } = useUserReduxState()

  const uuid = userDoc?._id
  const username = userDoc?.identifier?.username.content
  const permissionsLevel = userDoc?.status?.permissions?.level

  const followers = Number(userDoc?.feedSocialCounts?.followers ?? 0)
  const followingCount = Number(userDoc?.feedSocialCounts?.following ?? 0)
  const followerLabel = Number.isFinite(followers) ? Math.max(0, followers).toLocaleString() : '0'
  const followingLabel = Number.isFinite(followingCount) ? Math.max(0, followingCount).toLocaleString() : '0'

  const isSelf = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(uuid)

  return (
    <FeedUserColumn>
      <ProfileCard
        toggleContextMenu={true}
        uuid={uuid}
        username={username}
        primaryImagePath={userDoc?.media?.avatar?.cdnPath}
        secondaryImagePath={userDoc?.media?.banner?.cdnPath}
        nameColor={userDoc?.media?.colors?.nameColorHex}
        primaryColor={userDoc?.media?.colors?.primaryColorHex}
        secondaryColor={userDoc?.media?.colors?.secondaryColorHex}
        accessLevel={userDoc?.status?.access?.level}
        permissionsLevel={permissionsLevel}
        sx={{
          height: 200,
          width: 200
        }}
      />

      <SocialMetricsShell theme={theme}>
        <SocialMetricStat>
          <SocialMetricValue theme={theme}>{followerLabel}</SocialMetricValue>
          <SocialMetricLabel theme={theme}>Followers</SocialMetricLabel>
        </SocialMetricStat>
        <SocialMetricDivider theme={theme}/>
        <SocialMetricStat>
          <SocialMetricValue theme={theme}>{followingLabel}</SocialMetricValue>
          <SocialMetricLabel theme={theme}>Following</SocialMetricLabel>
        </SocialMetricStat>
      </SocialMetricsShell>

      <EngagementRail>
        <EngagementSlot
          aria-hidden={isSelf}
          style={{
            visibility: isSelf ? 'hidden' : 'visible',
            pointerEvents: isSelf ? 'none' : 'auto'
          }}
        >
          <Button
            height={'36px'}
            width={'56px'}
            padding={0}
            margin={0}
            backgroundColor={theme.atmosphericBay}
            borderColor={theme.ashBay}
            tooltipContents={'Message'}
            contents={<ChatSVG style={{ height: 18, width: 18, fill: theme.textino }}/>}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onOpenDm()
            }}
          />
          <EngagementActionLabel theme={theme}>Message</EngagementActionLabel>
        </EngagementSlot>
        <EngagementSlot
          aria-hidden={isSelf}
          style={{
            visibility: isSelf ? 'hidden' : 'visible',
            pointerEvents: isSelf ? 'none' : 'auto'
          }}
        >
          <Button
            height={'36px'}
            width={'56px'}
            padding={0}
            margin={0}
            backgroundColor={theme.atmosphericBay}
            borderColor={theme.ashBay}
            tooltipContents={effectiveFollowing ? 'Unfollow' : 'Follow'}
            contents={effectiveFollowing
              ? <CheckSVG style={{ height: 16, width: 16, fill: theme._p_green }}/>
              : <AddSVG style={{ height: 18, width: 18, fill: theme.textino }}/>
            }
            disabled={followPending}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggleFollow()
            }}
          />
          <EngagementActionLabel theme={theme}>
            {effectiveFollowing ? 'Unfollow' : 'Follow'}
          </EngagementActionLabel>
        </EngagementSlot>
        {showMiscButton ? (
          <EngagementSlot>
            <Button
              height={'36px'}
              width={'56px'}
              padding={0}
              margin={0}
              backgroundColor={theme.atmosphericBay}
              borderColor={theme.ashBay}
              tooltipContents={'More'}
              contents={<MiscMenuSVG style={{ height: 18, width: 18, fill: theme.textino }}/>}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onMiscMenu({
                  clientX: e.clientX,
                  clientY: e.clientY
                })
              }}
            />
            <EngagementActionLabel theme={theme}>Misc.</EngagementActionLabel>
          </EngagementSlot>
        ) : (
          <EngagementSlot
            aria-hidden
            style={{ visibility: 'hidden', pointerEvents: 'none' }}
          />
        )}
      </EngagementRail>
    </FeedUserColumn>
  )
}
/* eslint-enable react/prop-types */

export default
// eslint-disable-next-line react/prop-types
function FeedView ({ mode = 'streams' })
{
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  const { activeRouteKey, setRouteActions } = useMobileRouteFrame()
  const {
    users, content, // queries users/contents
    cursor,
    setContent, setUsers, setContentOpenedData, // setters
    setCursor
  } = useNavigator()

  const { preferencesState, setPreferencesState } = usePreferencesReduxState()
  const isMobileViewport = useMobileViewport()
  const isPreferencesReady = Boolean(preferencesState?.isSet)
  const mobileFeedDensity = normalizeMobileFeedDensity(preferencesState?.AppConfig_Mobile_FeedDensity)

  // useState calls
  const [contentViewNumber, setContentViewNumber] = useState(getContentViewNumber(window.innerWidth))
  const [page, setPage] = useState(0)
  const [isFeedModeMenuOpen, setIsFeedModeMenuOpen] = useState(false)
  const [wheelDirection, setWheelDirection] = useState(0)
  const [wheelAnimationTick, setWheelAnimationTick] = useState(0)
  const [feedDragY, setFeedDragY] = useState(0)
  const [isFeedDragging, setIsFeedDragging] = useState(false)
  const [isFeedSettling, setIsFeedSettling] = useState(false)
  const [isFeedPinching, setIsFeedPinching] = useState(false)
  const [mobilePullRefreshProgress, setMobilePullRefreshProgress] = useState(0)
  const [mobilePullRefreshSpinner, setMobilePullRefreshSpinner] = useState(false)
  const [mobilePullRevealPx, setMobilePullRevealPx] = useState(0)
  const mobilePullRefreshSpinnerRef = useRef(false)
  const [feedFollowUiById, setFeedFollowUiById] = useState({})
  const [feedFollowPendingId, setFeedFollowPendingId] = useState(null)

  // search-specific state
  const [search, setSearch] = useState('')
  const [activeQuery, setActiveQuery] = useState('')
  const [searchSubmitted, setSearchSubmitted] = useState(false)
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [_error, setError] = useState(null)
  const loadingRef = useRef(loading)
  const activeQueryRef = useRef(activeQuery)
  const hasMoreRef = useRef(hasMore)
  const feedSettleTimeoutRef = useRef(null)
  const wheelCooldownUntilRef = useRef(0)
  useEffect(() => { loadingRef.current = loading }, [loading])
  useEffect(() => { mobilePullRefreshSpinnerRef.current = mobilePullRefreshSpinner }, [mobilePullRefreshSpinner])
  useEffect(() => { activeQueryRef.current = activeQuery }, [activeQuery])
  useEffect(() => { hasMoreRef.current = hasMore }, [hasMore])
  useEffect(() => () => {
    if (feedSettleTimeoutRef.current) clearTimeout(feedSettleTimeoutRef.current)
  }, [])

  useEffect(() => {
    if (!mobilePullRefreshSpinner) return
    if (!loading) {
      setMobilePullRefreshSpinner(false)
      setMobilePullRevealPx(0)
    }
  }, [loading, mobilePullRefreshSpinner])

  useEffect(() => {
    if (page !== 0) {
      setMobilePullRevealPx(0)
      setMobilePullRefreshProgress(0)
    }
  }, [page])

  // suggestion-specific state
  const [suggestions, setSuggestions] = useState([])
  const [_suggestLoading, setSuggestLoading] = useState(false)
  const [_suggestError, setSuggestError] = useState(null)
  const activeFeedModeKey = normalizeFeedModeKey(mode)
  const activeRouteModeKey = activeFeedModeKey === 'stream' ? 'streams' : activeFeedModeKey === 'group' ? 'groups' : activeFeedModeKey
  const isActiveTopLevelRoute = activeRouteKey === activeRouteModeKey
  const shouldShowMobileCreateActions = isActiveTopLevelRoute && isMobileViewport && ['streams', 'groups'].includes(activeRouteModeKey)
  const activeFeedModeIndex = Math.max(0, FEED_CONTENT_MODES.findIndex(feedMode => feedMode.key === activeFeedModeKey))
  const activeFeedMode = FEED_CONTENT_MODES[activeFeedModeIndex]
  const mobileSearchPrefsSummary = useMemo(() => ({
    bias: preferencesState?.AppConfig_Search_Bias ?? 'balanced',
    type: (activeFeedMode?.label ?? activeFeedModeKey ?? '').toString().toLowerCase(),
    nsfw: preferencesState?.AppConfig_Search_NSFW ?? 'none'
  }), [
    preferencesState?.AppConfig_Search_Bias,
    preferencesState?.AppConfig_Search_NSFW,
    activeFeedMode?.label,
    activeFeedModeKey
  ])
  const filteredContent = useMemo(() => {
    switch (activeFeedModeKey) {
    case 'stream':
      return (content || []).filter(content => content?.preferences?.content?.type === 'stream')
    case 'group':
      return (content || []).filter(content => content?.preferences?.content?.type === 'group')
    default:
      return content || []
    }
  }, [content, activeFeedModeKey])

  const isSuggestionAvail = suggestions?.length > 0
  const isSearchNotSubmitted = !searchSubmitted
  const showSuggestions = isSuggestionAvail && isSearchNotSubmitted
  const isRenderAvail = users.length > 0 || filteredContent.length > 0

  // References
  const contentCountRef = useRef(0)
  const contentViewNumberRef = useRef(contentViewNumber)
  useEffect(() => { contentCountRef.current = filteredContent?.length }, [filteredContent])
  useEffect(() => { contentViewNumberRef.current = contentViewNumber }, [contentViewNumber])

  // User state
  const { userState } = useUserReduxState()

  // calculations
  const contentAmountViewable = filteredContent?.length - (contentViewNumber * page)
  const isAmountAvailableLessThanViewportNum = contentAmountViewable < contentViewNumber
  const viewableArraySize = isAmountAvailableLessThanViewportNum ? contentAmountViewable : contentViewNumber

  const feedViewportRef = useRef(null)
  const currentSetRef = useRef(null)
  const didNotifySessionFailureRef = useRef(false)
  const feedModeMenuRef = useRef(null)
  const previousPageRef = useRef(page)
  const didInitWheelAnimationRef = useRef(false)
  const didSkipInitialModeFetchRef = useRef(false)

  const notifySessionFailure = () => {
    if (didNotifySessionFailureRef.current) return
    didNotifySessionFailureRef.current = true
    emitNotificationEvent(
      'Error',
      `We're having an issue establishing a connection to our services. Please try again later.`,
      <ErrorNotifySVG/>,
      theme._p_red
    )
  }

  // refs to current users/content sets
  const contentRef = useRef([])
  const usersRef = useRef([])
  useEffect(() => { contentRef.current = content }, [content])
  useEffect(() => { usersRef.current = users }, [users])

  // make sure
  const prefsRef = useRef({})
  useEffect(() => { prefsRef.current = preferencesState }, [preferencesState])
  const activeFeedModeRef = useRef(activeFeedMode)
  useEffect(() => { activeFeedModeRef.current = activeFeedMode }, [activeFeedMode])

  // Triggered on:
  // - Scroll condition
  // - Button condition
  // - Periodically on empty Content set
  // - Inquiry-State (search) Update - Below useEffect hook
  // --- function ---
  const handleContentsDataFetch = ({ appendMode = true, search = '' } = {}) => {
    if (process.env.REACT_APP_DATA_MODE !== 'LIVE') {
      const modeKey = activeFeedModeRef.current?.key
      const searchText = String(search || '').trim().toLowerCase()
      const modeDemoContent = DemoContent.filter(content => {
        const contentType = content?.preferences?.content?.type
        if (modeKey === 'stream' && contentType !== 'stream') return false
        if (modeKey === 'group' && contentType !== 'group') return false
        if (!searchText) return true

        const title = String(content?.content?.text?.title || '').toLowerCase()
        const description = String(content?.content?.text?.description || '').toLowerCase()
        return title.includes(searchText) || description.includes(searchText)
      })

      const existingIds = new Set((appendMode ? contentRef.current : []).map(content => humanReadableIdConvert(content?._id)))
      const remainingContent = modeDemoContent.filter(content => !existingIds.has(humanReadableIdConvert(content?._id)))
      const incoming = remainingContent.slice(0, DEMO_FETCH_LIMIT)
      const nextHasMore = remainingContent.length > incoming.length

      setContent(prev => appendMode ? [...prev, ...incoming] : incoming)
      setHasMore(nextHasMore)
      hasMoreRef.current = nextHasMore
      return
    }
    if (loadingRef.current) return
    if (!hasMoreRef.current && appendMode) return

    // prevents calling data fetch until preferences are ready
    if (!prefsRef?.current?.isSet) { return }

    if (!SESSION_SOCKET?.socket?.connected) {
      notifySessionFailure()
      return
    }

    loadingRef.current = true
    setLoading(true)
    setError(null)

    const REQ_DAT = {
      inquiry: String(search || ''),
      cursor: appendMode ? cursor : null, // null = restart
      preferences: {
        // general app pref
        language: prefsRef?.current?.AppConfig_Language, // e.g. 'en', 'es', 'fr'

        // search weights
        bias: prefsRef?.current?.AppConfig_Search_Bias, // 'balanced' | 'fresh' | 'exploratory'

        // hard filters
        type: activeFeedModeRef?.current?.requestType,      // 'stream' | 'group'
        nsfw:   prefsRef?.current?.AppConfig_Search_NSFW,   // 'none' | 'mixed' | 'all'
        access: prefsRef?.current?.AppConfig_Search_Access, // 'all' | 'available'
        ppv:    prefsRef?.current?.AppConfig_Search_PPV     // 'none' | 'mixed' | 'all'
      }
    }

    SESSION_SOCKET?.emit('fetch#content', REQ_DAT, (res) => {
      const {
        success = false,
        results: {
          users: resUsers = [],
          content: resContent = []
        } = {},
        cursor: nextCursor = null,
        hasMore: more = false,
        message,
        detail
      } = res || {}

      if (!success) {
        emitNotificationEvent('Error', message || detail || 'We could not load content. Please try again.', '', theme._p_red)
        setError(true)
        setLoading(false)
        loadingRef.current = false
        return
      }

      // profile header/sidebar
      setUsers(resUsers)

      // incoming content only (dedupe rules differ for append vs replace)
      const incoming = Array.isArray(resContent) ? resContent : []

      // normalize expiration epoch (unchanged)
      for (let i = 0; i < incoming.length; i++) {
        let normalizedEpoch = incoming[i]?.meta?.expirationEpoch
        if (normalizedEpoch?.low != null) {
          normalizedEpoch = new Long(
            normalizedEpoch.low,
            normalizedEpoch.high,
            normalizedEpoch.unsigned
          ).toNumber()
          if (incoming[i]?.meta) incoming[i].meta.expirationEpoch = normalizedEpoch
        }
      }

      // Feed/scroll: avoid duplicates. Search/replace: show what was returned.
      // Note: This is a workaround to avoid duplicates in the feed/scroll due to search-engine logic.
      setContent(prev => {
        if (!appendMode) return incoming
        const seen = new Set(prev.map(c => humanReadableIdConvert(c?._id)))
        const add = incoming.filter(c => !seen.has(humanReadableIdConvert(c?._id)))
        return [...prev, ...add]
      })

      setCursor(nextCursor)
      setHasMore(Boolean(more))
      setLoading(false)
      loadingRef.current = false
    })
  }
  const handleContentsDataFetchRef = useRef(handleContentsDataFetch)
  handleContentsDataFetchRef.current = handleContentsDataFetch

  const handleFeedRefresh = () => {
    setSearch('')
    setActiveQuery('')
    setSearchSubmitted(false)
    setSuggestions([])
    setSuggestError(null)
    setSuggestLoading(false)
    setPage(0)
    setCursor(null)
    setHasMore(true)
    hasMoreRef.current = true
    handleContentsDataFetchRef.current?.({ appendMode: false, search: '' })
  }

  const handleFeedPullRefresh = () => {
    const currentQuery = activeQueryRef.current || ''
    setPage(0)
    setCursor(null)
    setHasMore(true)
    hasMoreRef.current = true
    handleContentsDataFetchRef.current?.({ appendMode: false, search: currentQuery })
  }

  const handleFeedModeSelect = (nextModeIndex) => {
    const nextMode = FEED_CONTENT_MODES[nextModeIndex]
    if (!nextMode) return
    setIsFeedModeMenuOpen(false)
    navigate(nextMode.route || FEED_MODE_ROUTE_BY_KEY[nextMode.key] || '/app/streams')
  }

  // Provide suggestions on 'search' update
  const suggestTimerRef = useRef(null)
  useEffect(() => {
    // empty → clear suggestions
    if (!search?.trim()) {
      setSuggestions([])
      setSuggestError(null)
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
      return
    }

    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)

    suggestTimerRef.current = setTimeout(() => {
      if (process.env.REACT_APP_DATA_MODE === 'MOCK') {
        setSuggestLoading(false)
        setSuggestError(null)
        setSuggestions(buildDemoFeedSuggestions(search, activeFeedModeKey))
        return
      }

      setSuggestLoading(true)
      setSuggestError(null)

      SESSION_SOCKET?.emit('fetch#suggestions', { prefix: search }, (res) => {
        const { success = false, suggestions = [], message, detail } = res || {}
        if (!success) {
          setSuggestError(message || detail || 'suggest_failed')
          setSuggestions([])
        } else {
          setSuggestions(Array.isArray(suggestions) ? suggestions : [])
        }
        setSuggestLoading(false)
      })
    }, SUGGEST_DEBOUNCE_MS)

    return () => {
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
    }
  }, [activeFeedModeKey, search])

  // Preventing no content being displayed - always check periodically
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE === 'MOCK') return undefined

    let retryTimeout = null

    const scheduleRetry = () => {
      const isContentDataUnavail = contentRef?.current?.length === 0
      const isSearchEmpty = String(activeQueryRef?.current || '').trim() === ''
      const shouldUseFastRetry = isContentDataUnavail && isSearchEmpty
      const retryMs = document.visibilityState === 'visible'
        ? (shouldUseFastRetry ? EMPTY_FEED_RETRY_ACTIVE_VISIBLE_MS : EMPTY_FEED_RETRY_IDLE_VISIBLE_MS)
        : (shouldUseFastRetry ? EMPTY_FEED_RETRY_ACTIVE_HIDDEN_MS : EMPTY_FEED_RETRY_IDLE_HIDDEN_MS)
      retryTimeout = setTimeout(runRetryCheck, retryMs)
    }

    const runRetryCheck = () => {
      const isContentDataUnavail = contentRef?.current?.length === 0
      const isSearchEmpty = String(activeQueryRef?.current || '').trim() === ''
      if (isContentDataUnavail && isSearchEmpty) {
        handleContentsDataFetch({ appendMode: false, search: '' })
      }
      scheduleRetry()
    }

    const handleVisibilityChange = () => {
      if (retryTimeout) clearTimeout(retryTimeout)
      scheduleRetry()
    }

    scheduleRetry()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      if (retryTimeout) clearTimeout(retryTimeout)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  // Purge Expired Content
  useEffect(() => {
    let sweepTimeout = null

    const scheduleSweep = () => {
      const contentSet = contentRef?.current || []
      const currentDateEpoch = Date.now() - process.env.REACT_APP_META_EPOCH
      let nearestExpirationDelta = CARD_EXPIRY_SWEEP_MAX_MS

      for (const contentItem of contentSet) {
        const expirationEpoch = Number(contentItem?.meta?.expirationEpoch)
        if (!Number.isFinite(expirationEpoch) || expirationEpoch === -1) continue
        const delta = expirationEpoch - currentDateEpoch
        if (delta > 0) {
          nearestExpirationDelta = Math.min(nearestExpirationDelta, delta)
        }
      }

      const delay = Math.max(
        CARD_EXPIRY_SWEEP_MIN_MS,
        Math.min(CARD_EXPIRY_SWEEP_MAX_MS, nearestExpirationDelta)
      )

      sweepTimeout = setTimeout(runSweep, delay)
    }

    const runSweep = () => {
      const currentContent = contentRef?.current || []
      const currentDateEpoch = Date.now() - process.env.REACT_APP_META_EPOCH
      const validContent = currentContent.filter(content => {
        const expirationEpoch = Number(content?.meta?.expirationEpoch)
        if (!Number.isFinite(expirationEpoch) || expirationEpoch === -1) return true
        return currentDateEpoch <= expirationEpoch
      })

      if (validContent.length !== currentContent.length) {
        setContent(validContent)
      }

      scheduleSweep()
    }

    scheduleSweep()

    return () => {
      if (sweepTimeout) clearTimeout(sweepTimeout)
    }
  }, [])

  // Bootstrap initial content fetch once preferences are ready.
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE === 'MOCK') {
      handleContentsDataFetch({ appendMode: false, search: activeQueryRef.current || '' })
      return
    }

    if (process.env.REACT_APP_DATA_MODE !== 'LIVE' || !isPreferencesReady) {
      return
    }

    let cancelled = false

    const bootstrap = async () => {
      const isConnected = SESSION_SOCKET?.socket?.connected || await SESSION_SOCKET?.connect()
      if (cancelled) return

      if (!isConnected) {
        notifySessionFailure()
        return
      }

      handleContentsDataFetch({ appendMode: false, search: activeQueryRef.current || '' })
    }

    bootstrap()

    return () => {
      cancelled = true
    }
  }, [isPreferencesReady])

  const normalizeDeltaY = (event) => {
    return event.deltaY * (event.deltaMode === 1 ? 40 : 1)
  }

  const stepFeedPage = useCallback((direction) => {
    const contentPerPage = Math.max(contentViewNumberRef.current || 1, 1)
    const determinedMaxRow = Math.max(0, Math.floor((contentCountRef.current - 1) / contentPerPage))
    const isMovingDown = direction > 0
    const shouldFetchMore = isMovingDown && (page + 1) >= determinedMaxRow

    if (shouldFetchMore) {
      handleContentsDataFetchRef.current?.({ appendMode: true, search: activeQueryRef.current || '' })
    }

    setPage(prevPage => {
      if (isMovingDown) return prevPage < determinedMaxRow ? prevPage + 1 : prevPage
      return prevPage > 0 ? prevPage - 1 : prevPage
    })
  }, [page])

  const setMobileDensity = useCallback((nextDensity) => {
    const normalizedDensity = normalizeMobileFeedDensity(nextDensity)
    if (normalizedDensity === mobileFeedDensity) return

    setContentViewNumber(normalizedDensity)
    setPreferencesState({ AppConfig_Mobile_FeedDensity: normalizedDensity })
    setPage(0)
  }, [mobileFeedDensity, setPreferencesState])

  const feedGestureBind = useGesture({
    onDrag: ({
      active,
      first,
      last,
      movement: [, my],
      direction: [, yDir],
      velocity: [, vy],
      event
    }) => {
      if (!isMobileViewport || isFeedPinching) return
      if (event?.target?.closest?.('button,a,input,textarea,select,[role="button"],[data-no-drag]')) return

      event?.preventDefault?.()
      event?.stopPropagation?.()

      if (first) setIsFeedDragging(true)

      const contentPerPage = Math.max(contentViewNumberRef.current || 1, 1)
      const determinedMaxRow = isRenderAvail
        ? Math.max(0, Math.floor((contentCountRef.current - 1) / contentPerPage))
        : 0

      const isMobilePage0PullDown = isMobileViewport && page === 0 && my > 0

      if (isMobilePage0PullDown) {
        setFeedDragY(0)
        setMobilePullRevealPx(Math.min(MOBILE_PULL_REFRESH_MAX_REVEAL_PX, Math.round(my)))
      } else if (isRenderAvail) {
        const isAtTopEdge = page === 0 && my > 0
        const isAtBottomEdge = page >= determinedMaxRow && my < 0
        const resistance = isAtTopEdge || isAtBottomEdge ? 0.28 : 1
        setFeedDragY(active ? my * resistance : 0)
        if (isMobileViewport && active && !mobilePullRefreshSpinnerRef.current && (page !== 0 || my <= 0)) {
          setMobilePullRevealPx(0)
        }
      } else if (active) {
        setFeedDragY(0)
        if (isMobileViewport && !mobilePullRefreshSpinnerRef.current && (page !== 0 || my <= 0)) {
          setMobilePullRevealPx(0)
        }
      }

      if (isMobileViewport && page === 0 && my > 0) {
        setMobilePullRefreshProgress(Math.min(1, my / MOBILE_PULL_REFRESH_TRIGGER_PX))
      } else if (active) {
        setMobilePullRefreshProgress(0)
      }

      const shouldCommit = last && (Math.abs(my) > 72 || vy > 0.45)
      if (last) {
        setIsFeedDragging(false)

        const pullDownPx = my > 0 ? my : 0
        const shouldPullRefresh =
          isMobileViewport &&
          page === 0 &&
          pullDownPx >= MOBILE_PULL_REFRESH_TRIGGER_PX

        if (shouldPullRefresh) {
          setFeedDragY(0)
          setMobilePullRefreshProgress(0)

          if (loadingRef.current || !prefsRef?.current?.isSet) {
            setMobilePullRevealPx(0)
            return
          }

          if (process.env.REACT_APP_DATA_MODE === 'LIVE' && !SESSION_SOCKET?.socket?.connected) {
            notifySessionFailure()
            setMobilePullRevealPx(0)
            return
          }

          setMobilePullRefreshSpinner(true)
          handleFeedPullRefresh()
          return
        }

        if (shouldCommit && isRenderAvail) {
          const viewportHeight = feedViewportRef.current?.clientHeight || window.innerHeight
          const displacedPage = Math.round(page - (my / (viewportHeight || 1)))
          const nextPage = displacedPage !== page
            ? clamp(displacedPage, 0, determinedMaxRow)
            : clamp(page + getSwipeDirection(my, yDir), 0, determinedMaxRow)
          const contentTotal = Math.max(0, contentCountRef.current)
          const swipeCommitsToNewPage =
            nextPage !== page && feedPageHasContent(nextPage, contentTotal, contentPerPage)

          if (!swipeCommitsToNewPage) {
            setFeedDragY(0)
            setMobilePullRefreshProgress(0)
            setMobilePullRevealPx(0)
            return
          }

          const commitDirection = nextPage > page ? 1 : -1

          if (feedSettleTimeoutRef.current) clearTimeout(feedSettleTimeoutRef.current)
          setIsFeedSettling(true)
          setFeedDragY(commitDirection * -viewportHeight)
          feedSettleTimeoutRef.current = setTimeout(() => {
            if (nextPage !== page) {
              const isMovingDown = nextPage > page
              const shouldFetchMore = isMovingDown && nextPage >= determinedMaxRow
              if (shouldFetchMore) {
                handleContentsDataFetchRef.current?.({ appendMode: true, search: activeQueryRef.current || '' })
              }
              setPage(nextPage)
            }
            setIsFeedSettling(false)
            setFeedDragY(0)
            feedSettleTimeoutRef.current = null
          }, 190)
          return
        }

        setFeedDragY(0)
        setMobilePullRefreshProgress(0)
        setMobilePullRevealPx(0)
      }
    },
    onPinch: ({
      first,
      last,
      movement: [movementScale],
      direction: [scaleDirection],
      event
    }) => {
      if (!isMobileViewport || !isRenderAvail) return

      event?.preventDefault?.()
      event?.stopPropagation?.()

      if (first) setIsFeedPinching(true)
      if (last) {
        const shouldChangeDensity = Math.abs(movementScale) > 0.12
        if (shouldChangeDensity) setMobileDensity(scaleDirection > 0 ? 4 : 1)
        setIsFeedPinching(false)
      }
    }
  }, {
    drag: {
      axis: 'y',
      filterTaps: true,
      pointer: { touch: true }
    },
    pinch: {
      pointer: { touch: true }
    },
    eventOptions: { passive: false }
  })

  useEffect(() => {
    if (!isRenderAvail) return

    const container = feedViewportRef.current
    if (!container) return

    const handleWheel = (event) => {
      event.preventDefault()
      event.stopPropagation()

      const now = Date.now()
      if (now < wheelCooldownUntilRef.current) return
      wheelCooldownUntilRef.current = now + 320

      const isScrollingDown = normalizeDeltaY(event) > 0
      stepFeedPage(isScrollingDown ? 1 : -1)
    }

    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [isRenderAvail, stepFeedPage])

  // Keep at least N future content available after current viewport.
  useEffect(() => {
    if (page === 0) return

    const safeContentsPerPage = Math.max(contentViewNumber || 1, 1)
    const currentStartIndex = page * safeContentsPerPage
    const currentCount = Math.max(0, Math.min(safeContentsPerPage, (filteredContent?.length || 0) - currentStartIndex))
    const currentEndIndex = currentStartIndex + currentCount
    const futureCount = Math.max(0, (filteredContent?.length || 0) - currentEndIndex)

    if (futureCount >= FUTURE_PREFETCH_TARGET) return
    if (loadingRef.current) return
    if (!hasMoreRef.current) return

    handleContentsDataFetchRef.current?.({
      appendMode: true,
      search: activeQueryRef.current || ''
    })
  }, [filteredContent, page, contentViewNumber])

  // Ensure current set is always in view
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      currentSetRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [page, content?.length, contentViewNumber])

  // Animate wheel direction on page transitions.
  useEffect(() => {
    if (!didInitWheelAnimationRef.current) {
      didInitWheelAnimationRef.current = true
      previousPageRef.current = page
      return
    }

    const previousPage = previousPageRef.current
    if (page === previousPage) return

    setWheelDirection(page > previousPage ? 1 : -1)
    setWheelAnimationTick(prev => prev + 1)
    previousPageRef.current = page
  }, [page])

  // Windows Resize Handling | Determine total viewable content
  useEffect(() => {
    const handleResize = () => {
      // Determine Content Amount to Render
      setContentViewNumber(isMobileViewport ? mobileFeedDensity : getContentViewNumber(window.innerWidth))

      // Handle edge-case; out of bounds on resize
      if (currentSetRef.current === null && contentCountRef.current > 0) {
        return setPage(prevPage => prevPage - 1)
      }
    }

    window.addEventListener('resize', handleResize)
    return () => { window.removeEventListener('resize', handleResize) }
  }, [isMobileViewport, mobileFeedDensity])

  useEffect(() => {
    setContentViewNumber(isMobileViewport ? mobileFeedDensity : getContentViewNumber(window.innerWidth))
    setPage(0)
  }, [isMobileViewport, mobileFeedDensity])

  // helpers
  const handleUpButtonPress = () => {
    return stepFeedPage(-1)
  }
  const handleDownButtonPress = () => {
    return stepFeedPage(1)
  }
  const handleMobileDensityToggle = () => {
    setMobileDensity(mobileFeedDensity === 1 ? 4 : 1)
  }

  const openFeedUserMiscMenu = useCallback((userDoc, clientPos) => {
    const uuid = userDoc?._id
    const username = userDoc?.identifier?.username.content
    const isSelf = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(uuid)

    const constructedContextMenu = []
    const safetyOpts = {
      title: 'Safety',
      items: [{
        icon: <FlagSVG style={{ height: 15, width: 15 }}/>,
        text: 'Report User',
        color: theme._p_red,
        callback: () => {
          emitModalPushEvent(<ReportSuspendModal id={humanReadableIdConvert(uuid)} title={'User'} type={'report'} context={'user'}/>)
        }
      }]
    }
    const developerOpts = {
      title: 'Developer',
      items: [{
        icon: <CopySVG style={{ height: 15, width: 15 }}/>,
        text: 'Copy Credentials',
        callback: async () => {
          await navigator.clipboard.writeText(`{uuid:${uuid},username:${username}}`)
          emitNotificationEvent('Copied', 'User Credentials Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
        }
      }]
    }

    !isSelf && constructedContextMenu.push(safetyOpts)
    preferencesState?.AppConfig_Modes_DeveloperMode && constructedContextMenu.push(developerOpts)

    if (constructedContextMenu.length === 0) return

    emitContextMenuEvent({
      clientPos: {
        clientX: clientPos.clientX,
        clientY: clientPos.clientY
      },
      list: constructedContextMenu,
      show: true
    })
  }, [preferencesState?.AppConfig_Modes_DeveloperMode, theme, userState?.uuid])

  const handleFeedUserFollow = useCallback((userDoc) => {
    const id = humanReadableIdConvert(userDoc?._id)
    const selfId = humanReadableIdConvert(userState?.uuid)
    if (!id || id === selfId) return
    if (!SESSION_SOCKET?.socket?.connected) {
      emitNotificationEvent('Error', 'We could not reach Session. Please try again.', <ErrorNotifySVG/>, theme._p_red)
      return
    }

    const wasFollowing = feedFollowUiById[id] !== undefined
      ? feedFollowUiById[id]
      : Boolean(userDoc?.feedViewerFollowing)

    const action = wasFollowing ? 'unfollow' : 'follow'
    setFeedFollowUiById(prev => ({ ...prev, [id]: !wasFollowing }))
    setFeedFollowPendingId(id)

    SESSION_SOCKET.emit('follow#user', { followedUuid: userDoc._id, action }, (res) => {
      setFeedFollowPendingId(null)
      if (!res?.success) {
        setFeedFollowUiById(prev => ({ ...prev, [id]: wasFollowing }))
        emitNotificationEvent('Error', res?.message || 'Could not update following status.', '', theme._p_red)
        return
      }

      setFeedFollowUiById(prev => ({ ...prev, [id]: Boolean(res?.data?.following) }))
    })
  }, [feedFollowUiById, theme, userState?.uuid])

  const renderedUsers = useMemo(() => {
    const devMode = Boolean(preferencesState?.AppConfig_Modes_DeveloperMode)
    const selfId = humanReadableIdConvert(userState?.uuid)
    return users?.map(userDoc => {
      const id = humanReadableIdConvert(userDoc?._id)
      const effectiveFollowing = feedFollowUiById[id] !== undefined
        ? feedFollowUiById[id]
        : Boolean(userDoc?.feedViewerFollowing)

      const isSelf = selfId === id
      const showMiscButton = !isSelf || devMode

      return (
        <FeedUserProfileColumn
          key={`profile-key=${id}`}
          userDoc={userDoc}
          effectiveFollowing={effectiveFollowing}
          followPending={feedFollowPendingId === id}
          onToggleFollow={() => handleFeedUserFollow(userDoc)}
          onOpenDm={() => navigate(`/app/chat/${id}`, { state: { dmDraftMember: userDoc } })}
          onMiscMenu={(clientPos) => openFeedUserMiscMenu(userDoc, clientPos)}
          showMiscButton={showMiscButton}
        />
      )
    }) || []
  }, [users, feedFollowUiById, feedFollowPendingId, handleFeedUserFollow, navigate, openFeedUserMiscMenu, preferencesState?.AppConfig_Modes_DeveloperMode, userState?.uuid])

  const handleContentOpen = (content) => {
    const trxRef = userState?.transactions?.find(trx => humanReadableIdConvert(trx?.content?.ids?.content) === humanReadableIdConvert(content?._id))

    // check if self is op - join is avail always
    const isOP = humanReadableIdConvert(content.meta.poster.uuid) === humanReadableIdConvert(userState?.uuid)

    // does user have proper access level?
    const userAccessLevel = userState?.accessLevel
    const contentAccessLevel = content?.preferences?.content?.accessLevel
    const hasValidAccessLevel = userAccessLevel >= contentAccessLevel

    // is ppv content? does user have the balance to unlock it?
    const { enabled: ppvEnabled = false, cost: ppvCost = 150 } = content?.preferences?.content?.monetization?.payPerView
    const hasEnoughBalance = userState?.bits >= ppvCost
    const goodUnlockStatus = trxRef?.pubsub?.status === 'completed'

    // invalid access-level -> send to order page
    if (!isOP && !hasValidAccessLevel) {
      emitModalPushEvent(<ControlPanelModal panel='shop' tab='passes'/>)
      return
    }

    // no order found for ppv - either order modal or send to order page to increase balance
    if (!isOP && (ppvEnabled && !goodUnlockStatus)) {
      // has the proper balance - open modal to unlock the content by completing transaction
      if (hasEnoughBalance) {
        emitModalPushEvent(
          <ContentUnlockModal
            content={content}
            cost={ppvCost}
          />
        )
        return

      // does not have enough balance - send to get more bits
      } else {
        emitModalPushEvent(<ControlPanelModal panel='shop' tab='bits'/>)
        return
      }
    }

    const contentTypeRoute = content?.preferences?.content?.type === 'stream' ? 'stream' : 'group'

    // if nothing else caught - it's implied the user has valid access
    setContentOpenedData(content)
    navigate(`/app/${contentTypeRoute}/${humanReadableIdConvert(content?._id)}`)
  }

  const renderedContentWheel = useMemo(() => {
    const visibleContent = filteredContent || []
    const safeContentsPerPage = Math.max(contentViewNumber || 1, 1)
    const currentCount = Math.max(viewableArraySize, 0)
    const currentStartIndex = page * safeContentsPerPage
    const currentEndIndex = currentStartIndex + currentCount
    const previousStartIndex = Math.max(0, currentStartIndex - safeContentsPerPage)
    const previousCount = Math.max(0, currentStartIndex - previousStartIndex)
    const nextStartIndex = currentEndIndex
    const mobilePreviewSx = `
      ${MOBILE_VIEWPORT_MEDIA} {
        height: 100%;
        min-height: 100%;
        width: 100%;
        min-width: 0;
        margin-left: 0;
        border-width: 0;
        box-shadow: none;
      }
    `

    const renderRange = (startIndex, count, keyPrefix) => {
      const nodes = []
      for (let i = 0; i < count; i++) {
        const contentIndex = startIndex + i
        const content = visibleContent?.[contentIndex]
        if (!content) break

        nodes.push(
          <ContentPreview
            key={`${keyPrefix}=${contentIndex}`}
            data={content}
            isOpen={false}
            onOpen={() => handleContentOpen(content)}
            sx={mobilePreviewSx}
          />
        )
      }
      return nodes
    }

    return {
      previous: renderRange(previousStartIndex, previousCount, 'content-wheel-prev'),
      current: renderRange(currentStartIndex, currentCount, 'content-wheel-current'),
      next: renderRange(nextStartIndex, safeContentsPerPage, 'content-wheel-next')
    }
  }, [filteredContent, page, contentViewNumber, viewableArraySize, userState, navigate, setContentOpenedData])

  const renderedPreviewRows = useMemo(() => {
    const visibleContent = filteredContent || []
    const safeContentViewNumber = contentViewNumber > 0 ? contentViewNumber : 1
    const totalPages = Math.ceil(visibleContent?.length / safeContentViewNumber)

    return [...Array(totalPages).keys()]?.map(r => {
      const remainingContent = visibleContent?.length - r * safeContentViewNumber
      const contentInRow = Math.max(0, Math.min(safeContentViewNumber, remainingContent))

      return (
        <PreviewRow
          ref={page === r ? currentSetRef : null}
          key={`content-preview-row=${r}`}
          $isCurrent={page === r}
          onClick={() => setPage(r)}
        >
          {[...Array(contentInRow).keys()]?.map(c => {
            const contentIndex = r * safeContentViewNumber + c
            const content = visibleContent[contentIndex]
            return (
              <div
                key={`content-preview-key=${contentIndex}`}
                style={{
                  width: 15,
                  height: 15,
                  borderStyle: 'solid',
                  borderWidth: 2,
                  borderRadius: 5,
                  borderColor: content?.content?.media?.colors?.primaryColorHex || 'transparent',
                  opacity: 0.5
                }}
              />
            )
          })}
        </PreviewRow>
      )
    })
  }, [filteredContent, contentViewNumber, page, theme.ashBay, theme.atmosphericBay, theme.liteSpaceBay])

  const handleSearchSubmit = (text) => {
    setActiveQuery(text)
    // clear previous
    setCursor(null)
    setHasMore(true)
    setPage(0)
    setSearchSubmitted(true)

    // suggestions
    setSuggestions([])
    setSuggestError(null)
    setSuggestLoading(false)

    // fetch new data
    handleContentsDataFetch({ appendMode: false, search: text }) // override the existing set on submit
  }

  const handleSearchSubmitRef = useRef(handleSearchSubmit)
  handleSearchSubmitRef.current = handleSearchSubmit
  const handleFeedRefreshRef = useRef(handleFeedRefresh)
  handleFeedRefreshRef.current = handleFeedRefresh

  const handleMobileSearchClose = useCallback(() => {
    const currentActiveQuery = activeQueryRef.current || ''
    setSearch(currentActiveQuery)
    setSearchSubmitted(Boolean(currentActiveQuery.trim()))
    setSuggestions([])
    setIsMobileSearchOpen(false)
    emitModalPopEvent()
  }, [])

  const activeSearchText = activeQuery.trim()

  const handleMobileSearchOpen = useCallback(() => {
    setIsMobileSearchOpen(true)
    emitModalPushEvent(
      <MobileFeedSearchDock
        seedDraft={search}
        theme={theme}
        demoFeedModeKey={activeFeedModeKey}
        searchPrefsSummary={mobileSearchPrefsSummary}
        hideDefaultCloseButton
        onSubmitLine={(text) => {
          setSearch(text)
          handleSearchSubmitRef.current?.(text)
          setIsMobileSearchOpen(false)
          emitModalPopEvent()
        }}
        onClose={handleMobileSearchClose}
        onFeedReset={() => handleFeedRefreshRef.current?.()}
      />,
      false
    )
  }, [
    activeFeedModeKey,
    handleMobileSearchClose,
    mobileSearchPrefsSummary,
    search,
    theme
  ])

  const mobileRouteActions = useMemo(() => (
    <MobileRouteActions>
      <MobileRouteActionButton
        type='button'
        aria-label='Search feed'
        onClick={handleMobileSearchOpen}
      >
        <SearchSVG style={{ height: 14, width: 14, fill: '#fff' }}/>
      </MobileRouteActionButton>

      <MobileRouteActionButton
        type='button'
        $gap={3}
        onClick={() => emitModalPushEvent(<ContentCreateModal contentType={activeFeedModeKey === 'group' ? 'group' : 'stream'} hideDefaultCloseButton/>, false)}
      >
        <AddSVG style={{ height: 11, width: 11, fill: '#fff' }}/>
        <span>Create</span>
      </MobileRouteActionButton>

      {activeSearchText && !isMobileSearchOpen && (
        <ActiveMobileSearchPill
          theme={theme}
          type='button'
          aria-label={`Clear search filter: ${activeSearchText}`}
          onClick={handleFeedRefresh}
        >
          <XSVG style={{ height: 10, width: 10, fill: theme.textino, flex: '0 0 auto' }}/>
          <span>{`Search: ${activeSearchText}`}</span>
        </ActiveMobileSearchPill>
      )}
    </MobileRouteActions>
  ), [activeFeedModeKey, activeSearchText, handleFeedRefresh, handleMobileSearchOpen, isMobileSearchOpen, theme])

  useEffect(() => {
    const handleFeedInvalidate = () => {
      setCursor(null)
      setHasMore(true)
      hasMoreRef.current = true
    }

    emitter.on('content.feed.invalidate', handleFeedInvalidate)
    return () => emitter.off?.('content.feed.invalidate', handleFeedInvalidate)
  }, [setCursor])

  // Close the content-type dropdown when clicking elsewhere.
  useEffect(() => {
    if (!isFeedModeMenuOpen) return
    const handleMouseDown = (event) => {
      if (!feedModeMenuRef.current?.contains(event.target)) {
        setIsFeedModeMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [isFeedModeMenuOpen])

  useEffect(() => {
    if (!isMobileViewport) {
      if (isMobileSearchOpen) emitModalPopEvent()
      setIsMobileSearchOpen(false)
    }
  }, [isMobileSearchOpen, isMobileViewport])

  useEffect(() => {
    if (!shouldShowMobileCreateActions) {
      setRouteActions(activeRouteModeKey, undefined)
      return
    }

    setRouteActions(activeRouteModeKey, mobileRouteActions)
    return () => setRouteActions(activeRouteModeKey, undefined)
  }, [activeRouteModeKey, mobileRouteActions, setRouteActions, shouldShowMobileCreateActions])

  useEffect(() => {
    setFeedFollowUiById(prev => {
      const next = { ...prev }
      let changed = false
      for (const u of users || []) {
        const id = humanReadableIdConvert(u?._id)
        if (next[id] !== undefined && Boolean(next[id]) === Boolean(u?.feedViewerFollowing)) {
          delete next[id]
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [users])

  // Feed mode changed via navbar: reset pagination and fetch fresh.
  useEffect(() => {
    const isMockMode = process.env.REACT_APP_DATA_MODE === 'MOCK'
    if (!isMockMode && !isPreferencesReady) return
    setCursor(null)
    setHasMore(true)
    hasMoreRef.current = true
    setPage(0)
    if (!didSkipInitialModeFetchRef.current) {
      didSkipInitialModeFetchRef.current = true
      return
    }
    handleContentsDataFetchRef.current?.({ appendMode: false, search: activeQueryRef.current || '' })
  }, [activeFeedModeIndex, isPreferencesReady, setCursor])

  // iterate over set and render accordingly
  const wheelRowDragY =
    isMobileViewport && page === 0 && mobilePullRevealPx > 0 ? 0 : feedDragY

  const mobilePullRefreshChrome = isMobileViewport && page === 0 && (mobilePullRevealPx > 0 || mobilePullRefreshSpinner) && (
    <MobilePullRefreshLane $revealPx={mobilePullRevealPx}>
      <MobilePullRefreshIndicator
        $progress={mobilePullRefreshSpinner ? 1 : mobilePullRefreshProgress}
        $spinning={mobilePullRefreshSpinner}
        $opacity={mobilePullRefreshSpinner ? 1 : Math.min(1, 0.2 + mobilePullRefreshProgress * 0.82)}
        $instant={isFeedDragging && mobilePullRefreshProgress > 0}
      >
        <RefreshSVG aria-hidden />
      </MobilePullRefreshIndicator>
    </MobilePullRefreshLane>
  )

  return (<ContentContainer ref={feedViewportRef} {...feedGestureBind()}>
    {(() => {
      if (isRenderAvail) {
        return <>
          {/* Primary Data View */}
          <DataRenderWrapper>
            {!isMobileViewport && (
              <UsersList>
                {renderedUsers}
              </UsersList>
            )}
            <RollingWheelViewport>
              <RollingWheelStage
                $pullRevealPx={isMobileViewport ? mobilePullRevealPx : 0}
                $suppressPullRevealTransition={isFeedDragging}
              >
                {renderedContentWheel?.previous?.length > 0 && (
                  <WheelGhostTopRow
                    key={`wheel-ghost-top-${wheelAnimationTick}-${page}`}
                    $animate={wheelAnimationTick > 0 && !isMobileViewport}
                    $direction={wheelDirection}
                    $density={contentViewNumber}
                    $useMobileGrid={isMobileViewport && contentViewNumber === 4}
                    $dragY={isMobileViewport ? wheelRowDragY : 0}
                    $isDragging={isFeedDragging && !isFeedSettling}
                  >
                    {renderedContentWheel.previous}
                  </WheelGhostTopRow>
                )}
                <WheelCenterRow
                  key={`wheel-center-${wheelAnimationTick}-${page}`}
                  $animate={wheelAnimationTick > 0 && !isFeedDragging && !isMobileViewport}
                  $direction={wheelDirection}
                  $density={contentViewNumber}
                  $useMobileGrid={isMobileViewport && contentViewNumber === 4}
                  $dragY={isMobileViewport ? wheelRowDragY : 0}
                  $isDragging={isFeedDragging && !isFeedSettling}
                >
                  {renderedContentWheel.current}
                </WheelCenterRow>
                {renderedContentWheel?.next?.length > 0 && (
                  <WheelGhostBottomRow
                    key={`wheel-ghost-bottom-${wheelAnimationTick}-${page}`}
                    $animate={wheelAnimationTick > 0 && !isMobileViewport}
                    $direction={wheelDirection}
                    $density={contentViewNumber}
                    $useMobileGrid={isMobileViewport && contentViewNumber === 4}
                    $dragY={isMobileViewport ? wheelRowDragY : 0}
                    $isDragging={isFeedDragging && !isFeedSettling}
                  >
                    {renderedContentWheel.next}
                  </WheelGhostBottomRow>
                )}
              </RollingWheelStage>
              {mobilePullRefreshChrome}
            </RollingWheelViewport>
          </DataRenderWrapper>

          {/* Right-Side Panel */}
          <PreviewViewport>
            <PreviewNavigation>
              <Button
                height={'38px'}
                width={'38px'}
                contents={
                  <ArrowLeftSVG style={{
                    height: 20,
                    width: 20,
                    fill: theme.textino,
                    transform: 'rotate(90deg)'
                  }}/>}
                backgroundColor={theme.atmosphericBay}
                borderColor={theme.ashBay}
                onClick={handleUpButtonPress}
                sx={{ opacity: page === 0 && 0.2 }}
              />
              <Button
                height={'38px'}
                width={'38px'}
                contents={<ArrowLeftSVG style={{ height: 20, width: 20, fill: theme.textino, transform: 'rotate(-90deg)' }}/>}
                backgroundColor={theme.atmosphericBay}
                borderColor={theme.ashBay}
                onClick={handleDownButtonPress}
              />
            </PreviewNavigation>

            <PreviewSlider
              theme={theme}
            >
              {renderedPreviewRows}
            </PreviewSlider>
          </PreviewViewport>
        </>
      } else {
        if (isMobileViewport) {
          return <>
            <MobileEmptyFeedShell>
              {mobilePullRefreshChrome}
              <MobileEmptyShift
                $pullRevealPx={mobilePullRevealPx}
                $suppressPullRevealTransition={isFeedDragging}
              >
                <ContentUnavailableSection $flexBelowPull>
                  <div>No content found given search</div>
                  <div>Please reduce filters or create a Content for it!</div>
                </ContentUnavailableSection>
              </MobileEmptyShift>
            </MobileEmptyFeedShell>
          </>
        }
        return <>
          <ContentUnavailableSection>
            <div>No content found given search</div>
            <div>Please reduce filters or create a Content for it!</div>
          </ContentUnavailableSection>
        </>
      }
    })()}

    {isActiveTopLevelRoute && <Portal node={document && document.getElementById('navbar-portal-landing')}>
      <NavBarContainer>
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {/* Left-Hand Buttons */}
          <div style={{ display: 'flex', gap: 5 }}>
            <Button
              sx={{
                '& > button': {
                  height: 40,
                  backgroundColor: theme.atmosphericBay,
                  margin: 0,
                  borderStyle: 'none !important'
                }
              }}
              borderRadius={'8px'}
              contents={<AppLogoAccessMode height={22} fill={theme.textino} labelFontSize={12}/>}
              tooltipContents={'Home Page'}
              onClick={() => { navigate('/', { replace: false }) } }
            />
            <div ref={feedModeMenuRef} style={{ position: 'relative' }}>
              {isFeedModeMenuOpen && (
                <FeedModeMenuShell>
                  <div style={{ fontSize: 15, fontWeight: 350, color: theme.textino, margin: '0 0 4px 4px', opacity: 0.5 }}>
                    App Modes
                  </div>
                  {FEED_CONTENT_MODES.map((mode, idx) => (
                    <FeedModeMenuButton
                      key={mode.key}
                      $selected={activeFeedModeIndex === idx}
                      onClick={() => handleFeedModeSelect(idx)}
                    >
                      <FeedModeIconStyled as={FEED_MODE_ICON[mode.key]} color={theme.textino}/>
                      <span>{mode.label}</span>
                    </FeedModeMenuButton>
                  ))}
                </FeedModeMenuShell>
              )}
              <Button
                text={activeFeedMode.label}
                contents={
                  <div style={{ color: theme.textino, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FeedModeIconStyled as={FEED_MODE_ICON[activeFeedModeKey]} color={theme.textino}/>
                    <span>{activeFeedMode.label}</span>
                    <AngleLeftSVG style={{ marginLeft: 2, height: 10, width: 10, transform: 'rotate(90deg)', opacity: 0.5 }} color={theme.textino}/>
                  </div>
                }
                sx={{
                  filter: 'drop-shadow(0 3px 0.25rem rgba(0,0,0,0.15))',
                  height: 40,
                  '& > button': {
                    height: 40,
                    width: 'auto',
                    margin: '0 !important',
                    padding: '0 15px',
                    backgroundColor: `${theme.atmosphericBay} !important`,
                  }
                }}
                borderRadius={'999px'}
                hoverColor={theme.liteSpaceBay}
                onClick={() => setIsFeedModeMenuOpen(prev => !prev)}
                tooltipContents={'Select content type filter'}
              />
            </div>
            <Button
              text={'Create'}
              contents={<>
                <AddSVG style={{ height: 12, width: 12 }}/>
                <div style={{ marginLeft: 6, color: theme.textino }}>Create</div>
              </>}
              sx={{
                filter: 'drop-shadow(0 3px 0.25rem rgba(0,0,0,0.15))',
                height: 40,
                '& > button': {
                  height: 40,
                  width: '80px',
                  margin: '0 !important',
                  padding: '0 10px',
                  backgroundColor: `${theme.atmosphericBay} !important`,
                }
              }}
              borderRadius={'999px'}
              effect={'rainbow-glow'}
              hoverColor={theme.liteSpaceBay}
              onClick={() => emitModalPushEvent(<ContentCreateModal contentType={activeFeedModeKey === 'group' ? 'group' : 'stream'} hideDefaultCloseButton/>, false)}
            />
          </div>

          {/* Center Section */}
          <div
            style={{
              display: 'flex',
              flex: '1 1 0%',
              minWidth: 0,
              width: 0,
              maxWidth: '500px',
              margin: '0 12px',
              position: 'relative'
            }}
          >
            <DesktopSearchSuggestionPanel theme={theme} $show={showSuggestions}>
              {suggestions
                ?.map((suggestion, i) => (
                  <React.Fragment key={`desktop-search-suggestion-${i}-${suggestion?.display || ''}`}>
                    {(suggestions?.length > i+1) && <DesktopSearchSuggestionDivider/>}
                    <Button
                      preventDefault
                      hoverColor={theme.liteSpaceBay + '70'}
                      activeColor={theme.atmosphericBay + 'CC'}
                      contents={
                        <div style={{
                          height: '100%',
                          width: '100%',
                          display: 'grid',
                          gridTemplateColumns: 'auto 1fr',
                          gap: 12,
                          justifyItems: 'start',
                          alignItems: 'center',
                          textAlign: 'left'
                        }}>
                          <div style={{ opacity: 0.3 }}>{i+1}.</div>
                          <div style={{ width: '100%' }}>{suggestion?.display}</div>
                        </div>
                      }
                      backgroundColor={'transparent'}
                      sx={{
                        margin: 0,
                        padding: 0,
                        width: '100%',
                        height: 45,
                        '& > button': {
                          margin: 0,
                          padding: '0 16px',
                          height: '100%',
                          justifyContent: 'flex-start',
                          borderRadius: '12px !important',
                          backgroundColor: 'transparent !important'
                        }
                      }}
                      borderStyle={'none'}
                      onClick={_=>{
                        setSearch(suggestion?.display)
                        handleSearchSubmit(suggestion?.display)
                      }}
                    />
                  </React.Fragment>))
                ?.reverse()
              }
              <DesktopSearchPreferenceStrip
                theme={theme}
                title={`Account Preferences: bias ${mobileSearchPrefsSummary.bias} • type ${mobileSearchPrefsSummary.type} • nsfw ${mobileSearchPrefsSummary.nsfw}`}
              >
                <span className='desktop-search-prefs-label'>Account Preferences:</span>
                {Object.entries(mobileSearchPrefsSummary).map(([key, value]) => (
                  <DesktopSearchPreferencePill theme={theme} key={`desktop-search-pref-${key}`}>
                    <span>{key}</span>
                    <span>{value}</span>
                  </DesktopSearchPreferencePill>
                ))}
              </DesktopSearchPreferenceStrip>
            </DesktopSearchSuggestionPanel>

            <CursorTrackInfoGlow
              glowColor={theme._p_purple + 'F0'}
              scale={0.4}
              sx={{
                minWidth: 0,
                width: '100%',
                '& > div:nth-child(2)': {
                  display: 'flex',
                  minWidth: 0
                }
              }}
            >
              <div style={{
                display: 'flex',
                flex: '1 1 0%',
                minWidth: 0,
                width: '100%',
                maxWidth: '100%',
                backgroundColor: theme.atmosphericBay,
                borderRadius: '999px',
                gap: 0,
                marginRight: 3
              }}>
                <div style={{
                  height: 38,
                  width: 25,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  position: 'relative'
                }}>
                  <SearchSVG style={{
                    marginLeft: 10,
                    height: 14,
                    width: 14,
                    fill: theme.textino + '80'
                  }}/>
                </div>

                <Field
                  text={search}
                  setText={(text) => {
                  // when typing, update the search string and relay it had not been submitted yet
                    setSearch(text)
                    setSearchSubmitted(false)
                  }}
                  toggledTags={['mention']}
                  displayCharCount={false}
                  initText={'Search...'}
                  sx={{
                    flex: '1 1 0%',
                    fontWeight: '300',
                    margin: 0,
                    minWidth: 0,
                    width: '100%',
                    maxWidth: 'none',

                    '& > div': {
                      minWidth: 0,
                      maxWidth: '100%',
                      minHeight: '38px',
                      borderStyle: 'none',
                      backgroundColor: 'transparent',
                      flexWrap: 'nowrap',

                      '& > div': {
                        flex: '1 1 0%',
                        width: '100%',
                        minWidth: 0,
                        maxWidth: '100%',
                      }
                    }
                  }}
                  onSubmit={(text) => {
                    setSearch(text)
                    handleSearchSubmit(text)
                  }}
                  enterKeySubmit={true}
                  clearOnSubmit={false}
                />
              </div>

              <Button
                height={'38px'}
                width={'46px'}
                padding={0}
                margin={0}
                borderStyle={'none'}
                backgroundColor={theme.atmosphericBay}
                tooltipContents={'Toggle mobile feed density'}
                onClick={handleMobileDensityToggle}
                contents={
                  <div style={{
                    color: theme.textino + 'B0',
                    fontSize: 13,
                    fontWeight: 700
                  }}>
                    {mobileFeedDensity === 1 ? '1x' : '4x'}
                  </div>
                }
                sx={{
                  display: isMobileViewport ? 'flex' : 'none',
                  '& > button': {
                    height: '38px',
                    width: '46px',
                    margin: 0,
                    borderRadius: '999px',
                    backgroundColor: theme.atmosphericBay,
                    padding: 0
                  }
                }}
              />

              <Button
                height={'38px'}
                width={'38px'}
                padding={0}
                margin={0}
                borderStyle={'none'}
                backgroundColor={theme.atmosphericBay}
                tooltipContents={'Refresh feed'}
                onClick={handleFeedRefresh}
                contents={
                  <RefreshSVG style={{
                    height: 16,
                    width: 16,
                    fill: theme.textino + 'A0'
                  }}/>
                }
                sx={{
                  '& > button': {
                    height: '38px',
                    width: '38px',
                    margin: 0,
                    borderRadius: '100%',
                    backgroundColor: theme.atmosphericBay,
                    padding: 0
                  }
                }}
              />
            </CursorTrackInfoGlow>

          </div>

          {/* User Selections */}
          <div style={{
            display: 'flex',
            justifyContent: 'right',
            alignItems: 'center',
            gap: 5
          }}>
            <UserBox
              { ...userState }
              tooltipContents={'Profile'}
            />
          </div>
        </div>
      </NavBarContainer>
    </Portal>}

  </ContentContainer>)
}

FeedView.displayName = 'FeedView'
FeedView.propTypes = {
}
FeedView.defaultProps = {
}
