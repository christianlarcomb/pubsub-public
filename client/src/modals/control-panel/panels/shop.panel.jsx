// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useDrag } from '@use-gesture/react'
import { emitNotificationEvent } from '../../../components/event-components/index.jsx'
import { SESSION_SOCKET } from '../../../state_management/managers/SocketStateManager.js'
import PropTypes from 'prop-types'

import { Glitter3D } from '../../../components/core-components/glitter.component.jsx'
import Field from '../../../components/core-components/field.component.jsx'

// Components
import Button from '../../../components/core-components/button.component.jsx'
import Toggle from '../../../components/core-components/toggle.component.jsx'
import TabSelection from '../../../components/core-components/tab.component.jsx'
import useUserReduxState from '../../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../../state_management/hooks/usePreferencesReduxState.js'
import { fetchSelfUserData, updateInternalReduxStates } from '../../../state_management/watchdogs/UserReduxStateWatchdog.js'

import EllipsesSVG from '../../../assets/svgs/dots.svg?react'
import ProfileSVG from '../../../assets/svgs/mode-id.svg?react'
import ChatSVG from '../../../assets/svgs/comments.svg?react'
import CreateSVG from '../../../assets/svgs/edit.svg?react'
import IncreaseSVG from '../../../assets/svgs/chart-arrow-grow.svg?react'
import StreamSVG from '../../../assets/svgs/video.svg?react'
import MonetizeSVG from '../../../assets/svgs/donate-1.svg?react'
import EmoteSVG from '../../../assets/svgs/grin.svg?react'
import DashboardSVG from '../../../assets/svgs/dashboard.svg?react'
import ModToolsSVG from '../../../assets/svgs/crown.svg?react'
import BadgesSVG from '../../../assets/svgs/strategy.svg?react'
import TrophySVG from '../../../assets/svgs/trophy.svg?react'
import PrioritySVG from '../../../assets/svgs/electric-shield.svg?react'
import SuccessNotifySVG from '../../../assets/svgs/success.notify.svg?react'
import AlertNotifySVG from '../../../assets/svgs/alert.notify.svg?react'
import ErrorNotifySVG from '../../../assets/svgs/error.notify.svg?react'
import ArrowSVG from '../../../assets/svgs/arrow-left.svg?react'
import PassBadgeSVG from '../../../assets/svgs/pass-badge.svg?react'
import StarBits from '../../../components/fun-components/star-bits.component.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../../constants/viewport.constants.js'

// Styled Components
const AccessInfoContainer = styled.div`
  position: relative;
  z-index: 5;

  border-width: 2px;
  border-style: solid;
  box-sizing: border-box;
  display: grid;
  grid-template-rows: 30px 1fr 50px;
  min-height: 550px;
  width: 375px;
  max-width: calc(100vw - 32px);
  font-size: 15px;
  padding: 14px;
  gap: 4px;
  overflow: hidden;
  border-radius: 20px;

  & > div > div > ul {
    margin: 5px 0;
    line-height: 18px;
    padding-left: 30px;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    width: min(100%, 375px);
    min-height: 0;
    height: auto;
    grid-template-rows: auto 1fr auto;
  }
`

const AccessCardWrap = styled.div`
  position: relative;
  width: min(375px, 100%);
  max-width: calc(100vw - 32px);
  flex: 0 0 auto;
`

const InfoGlow = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at center, ${p=>p.glowColor}, rgba(0,0,0,0) 70%);
  filter: blur(80px);
  pointer-events: none;
  z-index: 0;
  will-change: transform, opacity;

  /* drive params via css vars */
  --multi: ${p => Number(p.multi) || 1};

  transform: scale(calc(var(--multi) + 1));

  @keyframes glow {
    0%   { transform: scale(calc(var(--multi) + 0.9)); opacity: .7; }
    50%  { transform: scale(calc(var(--multi) + 1.1)); opacity:  1; }
    100% { transform: scale(calc(var(--multi) + 0.9)); opacity: .7; }
  }
`

const BonusTag = styled.span`
  padding: 3px 5px;
  margin-left: 6px;
  background-color: ${props=>props?.theme._p_purple + '50'};
  font-size: 11px;
  border-radius: 10px;
`

const BenefitIcon = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;

  & > svg {
    width:  16px;
    height: 16px;
    fill: currentColor;
  }
`

const BenefitText = styled.div`
  font-size: 14px;
  opacity: 0.8;
`

const BenefitSubText = styled.div`
  font-size: 12px;
  opacity: 0.6;
`

const BitsBalanceCard = styled.div`
  min-height: 75px;
  height: 75px;
  width: 100%;
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  overflow: hidden;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 20px;
  background-color: ${props => props.theme.deepSpaceBay};
  box-sizing: border-box;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.2);
  margin-bottom: 6px;
`

const BitsBalanceInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`

const BitsBalanceLabel = styled.div`
  font-size: 18px;
  font-weight: 550;
  line-height: 1;
  min-width: 0;
`

const BitsBalanceMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  opacity: 0.5;
`

const BitsBalanceAmount = styled.div`
  padding-right: 16px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 18px;
  font-weight: 650;
`

const PassesWrap = styled.div`
  position: relative;
  height: 100%;
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px;
  padding: 14px;
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: auto;
    min-height: 100%;
    overflow: visible;
  }
`

const AdSupportCard = styled.div`
  position: relative;
  z-index: 10;
  width: 100%;
  min-width: 0;
  max-width: 375px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 20px;
  background-color: ${props => props.theme.deepSpaceBay};
  box-sizing: border-box;
`

const AdSupportControls = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-width: 96px;
`

const AdSupportStateText = styled.div`
  width: 52px;
  font-size: 13px;
  opacity: 0.5;
  text-align: right;
`

const PassCarouselFrame = styled.div`
  position: relative;
  z-index: 1;
  height: 100%;
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr) 48px;
  align-items: flex-start;
  gap: 12px;
  box-sizing: border-box;
  overflow: visible;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
`

const PassCarouselViewport = styled.div`
  min-width: 0;
  width: 100%;
  overflow: visible;
  touch-action: pan-y;
`

const PassCarouselTrack = styled.div`
  width: 100%;
  display: flex;
  align-items: flex-start;
  transform: translate3d(calc(${props => props.$accessLevel * -100}% + ${props => props.$dragX || 0}px), 0, 0);
  transition: ${props => props.$isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 0.84, 0.24, 1)'};
  will-change: transform;
`

const PassCarouselPanel = styled.div`
  flex: 0 0 100%;
  min-width: 0;
  width: 100%;
  display: flex;
  justify-content: center;
`

const PassNavButton = styled.button`
  position: relative;
  z-index: 25;
  height: 48px;
  width: 48px;
  margin-top: 14px;
  display: grid;
  place-items: center;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 16px;
  background: ${props => props.theme.deepSpaceBay};
  color: ${props => props.theme.textino};
  cursor: pointer;
  opacity: ${props => props.disabled ? 0.28 : 1};

  svg {
    height: 12px;
    width: 12px;
    fill: currentColor;
    transform: ${props => props.$direction === 'next' ? 'rotate(180deg)' : 'none'};
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: none;
  }
`

const RedeemSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: min(100%, 450px);
  margin: 0 auto;
  box-sizing: border-box;
`

const RedeemEntryRow = styled.div`
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 12px;

  @media (max-width: 420px) {
    grid-template-columns: 1fr;
  }
`

const RedeemTabWrap = styled.div`
  min-height: 0;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0 20px;
  box-sizing: border-box;
  margin-top: 20px;
`

const BitsListWrap = styled.div`
  height: 100%;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: scroll;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: auto;
    min-height: 100%;
    overflow: visible;
  }
`

const ShopPanelRoot = styled.div`
  position: relative;
  z-index: 1;
  height: 100%;
  min-height: 0;
  width: 100%;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);

  & > section,
  & > div {
    min-height: 0;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: auto;
    min-height: 100%;
    display: block;
    padding-top: 58px;
    box-sizing: border-box;
  }
`

const BitsBundleCard = styled.div`
  position: relative;
  min-height: 75px;
  height: 75px;
  width: 100%;
  display: grid;
  grid-template-columns: 72px minmax(52px, auto) minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  overflow: hidden;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 20px;
  background-color: ${props => props.theme.deepSpaceBay};
  box-sizing: border-box;
`

const BitsBundleArt = styled.div`
  position: relative;
  height: 100%;
  width: 72px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
`

const BitsBundleName = styled.div`
  font-size: 20px;
  font-weight: 650;
  line-height: 1;
  min-width: 0;
`

const BitsBundleInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`

const BitsBundleDescription = styled.div`
  font-size: 14px;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`

const BitsBundleMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  opacity: 0.58;
`

export default
function ShopPanel ({ tab }) {
  const theme = useContext(ThemeContext)
  const [accessLevel, setAccessLevel] = useState(0)
  const [adSupportEnabled, setAdSupportEnabled] = useState(false)
  const [proPassConfig, setProPassConfig] = useState('standard')
  const { userState, setUserStateAwait } = useUserReduxState()
  const { setPreferencesStateAwait } = usePreferencesReduxState()
  const [giftCode, setGiftCode] = useState('')
  const [passDragX, setPassDragX] = useState(0)
  const [isPassDragging, setIsPassDragging] = useState(false)
  const PENDING_STRIPE_CHECKOUT_KEY = 'pubsub.pendingStripeCheckout'
  const formattedBitCount = Number.isFinite(Number(userState?.bits)) && Number(userState?.bits) >= 0
    ? Number(userState?.bits).toLocaleString()
    : '...'
  const isHighConfig = proPassConfig === 'high'
  const isMaxConfig = proPassConfig === 'max'
  const isBeyondConfig = proPassConfig === 'beyond'
  const maxAccessLevelIndex = 2
  const proPassTierIndex = (() => {
    switch (proPassConfig) {
    case 'high': return 3
    case 'max': return 4
    case 'beyond': return 5
    default: return 2
    }
  })()
  const proPassTicker = `tier-${proPassTierIndex + 1}`
  const proPassColor = isBeyondConfig
    ? theme.textino
    : isMaxConfig
      ? theme._p_purple
      : isHighConfig
        ? theme._p_yellow
        : theme._p_red

  useEffect(() => {
    setAdSupportEnabled(Boolean(userState?.accessAdSupportEnabled))
  }, [userState?.accessAdSupportEnabled])

  const moveAccessLevel = (direction) => {
    setAccessLevel(current => Math.max(0, Math.min(maxAccessLevelIndex, current + direction)))
  }

  const bindPassCarouselDrag = useDrag(({
    active,
    first,
    last,
    movement: [mx],
    direction: [xDir],
    velocity: [vx],
    event
  }) => {
    if (event?.cancelable && Math.abs(mx) > 4) event.preventDefault()
    if (first) setIsPassDragging(true)

    const isAtLeftEdge = accessLevel === 0 && mx > 0
    const isAtRightEdge = accessLevel === maxAccessLevelIndex && mx < 0
    const resistance = isAtLeftEdge || isAtRightEdge ? 0.28 : 1
    setPassDragX(active ? mx * resistance : 0)

    if (last) {
      const shouldCommit = Math.abs(mx) > 45 || vx > 0.45
      if (shouldCommit) {
        const direction = mx !== 0
          ? mx < 0 ? 1 : -1
          : xDir < 0 ? 1 : -1
        moveAccessLevel(direction)
      }

      setIsPassDragging(false)
      setPassDragX(0)
    }
  }, {
    axis: 'x',
    filterTaps: true,
    pointer: { touch: true },
    eventOptions: { passive: false }
  })

  const ensureSessionSocketConnected = async () => {
    if (!SESSION_SOCKET) {
      emitNotificationEvent('Error', 'Session is unavailable. Please try again later.', <ErrorNotifySVG/>, 'red')
      return false
    }

    if (SESSION_SOCKET?.socket?.connected) return true

    const isConnected = await SESSION_SOCKET.connect()
    if (!isConnected) {
      emitNotificationEvent('Error', 'Failed to connect to Session. Please refresh and try again.', <ErrorNotifySVG/>, 'red')
    }

    return isConnected
  }

  const emitSessionRequest = (event, payload, { timeout = 6000 } = {}) =>
    new Promise((resolve, reject) => {
      if (!SESSION_SOCKET?.socket?.connected) {
        reject(new Error('Session unavailable'))
        return
      }

      const timer = setTimeout(() => reject(new Error(`${event} timed out`)), timeout)

      try {
        SESSION_SOCKET.emit(event, payload, (res) => {
          clearTimeout(timer)
          resolve(res)
        })
      } catch (error) {
        clearTimeout(timer)
        reject(error)
      }
    })
  const markPendingStripeCheckout = (action) => {
    try {
      window.sessionStorage.setItem(PENDING_STRIPE_CHECKOUT_KEY, JSON.stringify({
        action,
        createdAt: Date.now()
      }))
    } catch {}
  }

  // access-levels (frontend pass names; backend still uses tier tickers)
  const ACCESS_LEVEL_INFO = [
    { // 0 (Standard Pass - backend tier 1)
      title: 'Standard Pass',
      ticker: 'tier-1',
      cost: { currency: 'USD', symbol: '$', amount: 2, adSupportedAmount: 0, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <PassBadgeSVG style={{ fill: theme._p_green }}/>, text: 'Standard Pass Badge' },
        { icon: <ChatSVG/>,  text: 'Chat / Groups access' },
        { icon: <CreateSVG/>, text: 'Create Groups and host Streams' },
        { icon: <StreamSVG/>, text: <>
          <div>720 monthly stream-hours up to 1080p/60*</div>
          <BenefitSubText>10h 1080p/60, 50h 720p/60, then 660h 480p/60</BenefitSubText>
        </> },
        { icon: <ProfileSVG/>, text: <>
          <div>Profile Customization</div>
          <BenefitSubText>Avatar, Color</BenefitSubText>
        </> },
        { icon: <IncreaseSVG/>, text: 'Group/Stream views capped at 50' }
      ],
      color: theme._p_green
    },
    { // 1 (Premium Pass - backend tier 2)
      title: 'Premium Pass',
      ticker: 'tier-2',
      cost: { currency: 'USD', symbol: '$', amount: 5, adSupportedAmount: 4, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'Everything in Standard Pass' },
        { icon: <PassBadgeSVG style={{ fill: theme._p_blue }}/>, text: 'Premium Pass Badge' },
        { icon: <StreamSVG/>, text: <>
          <div>720 monthly stream-hours up to 1440p/60*</div>
          <BenefitSubText>10h 1440p/60, 70h 1080p/60, then 640h 480p/60</BenefitSubText>
        </> },
        { icon: <ProfileSVG/>, text: <>
          <div>Profile Customization</div>
          <BenefitSubText>Banner, Secondary Color, Name Color</BenefitSubText>
        </> },
        { icon: <DashboardSVG/>, text: <>Creator Dashboard <sup>1</sup></> },
        { icon: <MonetizeSVG/>, text: <>Content Monetization <sup>2</sup></> },
        { icon: <ModToolsSVG/>, text: <>
          <div>Moderation Tools <sup>1</sup></div>
          <BenefitSubText>Ban logs, word filters, auto-mod levels</BenefitSubText>
        </> },
        { icon: <IncreaseSVG/>, text: 'Group/Stream views capped at 10,000' }
      ],
      color: theme._p_blue
    },
    { // 2 (Pro Pass - backend tiers 3-6)
      title: 'Pro Pass',
      ticker: proPassTicker,
      cost: {
        currency: 'USD',
        symbol: '$',
        amount: isBeyondConfig ? 1000 : isMaxConfig ? 100 : isHighConfig ? 15 : 10,
        adSupportedAmount: isBeyondConfig ? 997 : isMaxConfig ? 97 : isHighConfig ? 12 : 8,
        frequency: '/mo.',
        type: 'Upgrade'
      },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'Everything in Premium Pass' },
        { icon: <PassBadgeSVG style={{ fill: proPassColor }}/>, text: 'Pro Pass Badge' },
        { icon: <StreamSVG/>, text: <>
          <div>{isBeyondConfig || isMaxConfig ? '720 monthly stream-hours up to 2160p/120*' : '720 monthly stream-hours up to 2160p/60*'}</div>
          <BenefitSubText>{isBeyondConfig ? '720h 2160p/120, subject to fair-use and network conditions' : isMaxConfig ? '60h 2160p/120, 120h 2160p/60, 240h 1440p/60, then 300h 480p/60' : isHighConfig ? '20h 2160p/60, 80h 1440p/60, 230h 1080p/60, then 390h 480p/60' : '10h 2160p/60, 50h 1440p/60, 150h 1080p/60, then 510h 480p/60'}</BenefitSubText>
        </> },
        { icon: <ProfileSVG/>, text: <>
          <div>Profile Customization</div>
          <BenefitSubText>Full profile styling</BenefitSubText>
        </> },
        { icon: <EmoteSVG/>, text: <>Upload Custom Emotes/Stickers <sup>1</sup></> },
        { icon: <BadgesSVG/>, text: <>Advanced Community Badges <sup>1</sup></> },
        { icon: <TrophySVG/>, text: <>Trophy Showcase for Profiles (Clips/Photos) <sup>1</sup></> },
        { icon: <ModToolsSVG/>, text: <>
          <div>Moderation Tools <sup>1</sup></div>
          <BenefitSubText>Advanced controls for large Communities</BenefitSubText>
        </> },
        { icon: <PrioritySVG/>, text: <>Priority communications with PubSub team for real-time operations assistance <sup>1</sup></> },
        { icon: <IncreaseSVG/>, text: 'No Group/Stream view cap' }
      ],
      color: proPassColor
    }
  ]

  const BIT_LEVEL_INFO = [
    {
      title: <>F</>,
      ticker: 'f',
      description: '150 bits',
      cost: { currency: 'USD', symbol: '$', amount: 2 },
      bonus: undefined
    },
    {
      title: <>R</>,
      ticker: 'r',
      description: '382 bits',
      cost: { currency: 'USD', symbol: '$', amount: 5 },
      bonus: '+2% Bonus'
    },
    {
      title: <>E<sub>1</sub></>,
      ticker: 'e1',
      description: '788 bits',
      cost: { currency: 'USD', symbol: '$', amount: 10 },
      bonus: '+5% Bonus'
    },
    {
      title: <>E<sub>2</sub></>,
      ticker: 'e2',
      description: '1620 bits',
      cost: { currency: 'USD', symbol: '$', amount: 20 },
      bonus: '+8% Bonus'
    },
    {
      title: <>D</>,
      ticker: 'd',
      description: '2914 bits',
      cost: { currency: 'USD', symbol: '$', amount: 35 },
      bonus: '+11% Bonus'
    },
    {
      title: <>O</>,
      ticker: 'o',
      description: '4275 bits',
      cost: { currency: 'USD', symbol: '$', amount: 50 },
      bonus: '+14% Bonus'
    },
    {
      title: <>M</>,
      ticker: 'm',
      description: '8850 bits',
      cost: { currency: 'USD', symbol: '$', amount: 100 },
      bonus: '+18% Bonus'
    }
  ]

  const handlePurchaseAction = async ({ action }) => {
    const isSessionConnected = await ensureSessionSocketConnected()
    if (!isSessionConnected) return

    if (action === 'standard_ads') {
      try {
        const res = await emitSessionRequest('purchase#content:pubsub', { action })
        const { success, message } = res || {}

        if (!success) {
          emitNotificationEvent('Error', message || 'Unable to enable Standard Ad Support. Please try again later.', <ErrorNotifySVG/>, 'red')
          return
        }

        const updatedData = await fetchSelfUserData()
        await updateInternalReduxStates({
          data: updatedData,
          setUserState: setUserStateAwait,
          setUserPref: setPreferencesStateAwait
        })
        emitNotificationEvent('Standard Pass Enabled', message || 'Standard Pass is enabled with Ad Support.', <SuccessNotifySVG/>, theme._p_green)
      } catch (error) {
        emitNotificationEvent('Error', error?.message || 'Unable to enable Standard Ad Support. Please try again later.', <ErrorNotifySVG/>, 'red')
      }
      return
    }

    try {
      const res = await emitSessionRequest('purchase#content:stripe', { action })
      const { success, message, data } = res || {}
      const stripe_link = data

      if (success && stripe_link) {
        markPendingStripeCheckout(action)
        window.location.href = stripe_link
      } else {
        emitNotificationEvent('Error', message || 'Something went wrong. Please try again later!', <ErrorNotifySVG/>, 'red')
      }
    } catch (error) {
      emitNotificationEvent('Error', error?.message || 'Unable to start checkout. Please try again later.', <ErrorNotifySVG/>, 'red')
    }
  }

  const handleManageSubscription = async () => {
    const isSessionConnected = await ensureSessionSocketConnected()
    if (!isSessionConnected) return

    try {
      const res = await emitSessionRequest('manage#subscription:stripe', {}, { timeout: 10000 })
      const { success, message, data } = res || {}

      if (success && data) {
        window.location.href = data
      } else {
        emitNotificationEvent('Error', message || 'Unable to open subscription management. Please try again.', <ErrorNotifySVG/>, 'red')
      }
    } catch (error) {
      emitNotificationEvent('Error', error?.message || 'Unable to open subscription management. Please try again.', <ErrorNotifySVG/>, 'red')
    }
  }

  function hexToRgb(hex) {
    if (hex === undefined) return []

    let c = hex.replace('#', '')
    if (c.length === 3) {
      c = c.split('').map(ch => ch + ch).join('')
    }
    const num = parseInt(c, 16)
    return [
      (num >> 16) & 255, // r
      (num >> 8) & 255,  // g
      num & 255          // b
    ]
  }

  const getPassCostAmount = (passInfo) => adSupportEnabled
    ? passInfo?.cost?.adSupportedAmount
    : passInfo?.cost?.amount

  const getSubscriptionAction = (passInfo) => {
    if (!adSupportEnabled) return `${passInfo?.ticker}_subs`
    if (passInfo?.ticker === 'tier-1') return 'standard_ads'
    return `${passInfo?.ticker}_ads_subs`
  }

  // eslint-disable-next-line react/prop-types
  const RenderAccessCard = ({accessLevel, disabled}) => {
    if (ACCESS_LEVEL_INFO[accessLevel] === undefined) return <div></div>

    const passInfo = ACCESS_LEVEL_INFO[accessLevel]
    const passCostAmount = getPassCostAmount(passInfo)
    const passTitleConfig = accessLevel === 2
      ? isBeyondConfig ? 'Beyond' : isMaxConfig ? 'Max' : isHighConfig ? 'High' : ''
      : ''
    const selectedAccessLevel = accessLevel === 2 ? proPassTierIndex : accessLevel

    return (<AccessCardWrap>
      <AccessInfoContainer
        style={{
          backgroundColor: theme.deepSpaceBay,
          borderColor: theme.atmosphericBay,
          pointerEvents: disabled ? 'none': 'all'
        }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 26 }}>
            {passInfo?.title}
            {passTitleConfig && (<span style={{ opacity: 0.45 }}> {passTitleConfig}</span>)}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 24 }}>{passInfo?.cost?.symbol}{passCostAmount}</div>
            {adSupportEnabled && (
              <div style={{ fontSize: 11, opacity: 0.6, marginTop: -2 }}>with Ad Support</div>
            )}
          </div>
        </div>
        <div>
          <div>
            <div style={{ fontSize: 16, marginTop: 20, opacity: 0.5 }}>Benefits</div>
            <div style={{ margin: '10px'}}>
              {ACCESS_LEVEL_INFO[accessLevel]?.benefits?.map((benefit, i) => (
                <div key={`beni-${i}`} style={{
                  display: 'grid',
                  gridTemplateColumns: '16px 1fr',
                  padding: '0 4px',
                  gap: 10,
                  margin: '20px 0',
                  alignItems: 'center'
                }}>
                  <BenefitIcon>{benefit?.icon}</BenefitIcon>
                  <BenefitText>{benefit?.text}</BenefitText>
                </div>
              ))}
            </div>
            {accessLevel === 2 && !disabled && (
              <div style={{ margin: '-6px 10px 0' }}>
                <TabSelection
                  tabs={['Standard', 'High', 'Max', 'Beyond']}
                  tabValues={['standard', 'high', 'max', 'beyond']}
                  initTab={proPassConfig}
                  stateMirror={setProPassConfig}
                />
              </div>
            )}
          </div>
        </div>
        {/* Pass action buttons */}
        {(() => {
          const isCurrentTier = selectedAccessLevel === userState.accessLevel
          const isLowerTier   = selectedAccessLevel < userState.accessLevel
          const isHigherTier  = selectedAccessLevel > userState.accessLevel
          const hasActiveSub  = userState.accessLevel >= 0 && userState.accessSource === 'subscription'
          const isAdSupportedStandard = adSupportEnabled && accessLevel === 0
          const isCurrentAdSupportedStandard = isAdSupportedStandard && isCurrentTier && userState.accessAdSupportEnabled

          return (
            <div>
              <div style={{ display: 'flex', gap: 4, justifyContent: 'end' }}>

                {/* Subscribe / Collected / Manage */}
                {isCurrentAdSupportedStandard ? (
                  <Button
                    backgroundColor={theme.deepSpaceBay}
                    borderStyle={'none'}
                    text={'Enabled'}
                    sx={{ width: '100px', '& > button': { margin: 0, borderRadius: 14, fontSize: 14, opacity: 0.35, cursor: 'default' } }}
                  />
                ) : isCurrentTier && hasActiveSub ? (
                  <Button
                    backgroundColor={theme.deepSpaceBay}
                    borderStyle={'solid'}
                    borderColor={ACCESS_LEVEL_INFO[accessLevel].color}
                    onClick={handleManageSubscription}
                    text={'Manage'}
                    sx={{ width: '100px', '& > button': { margin: 0, borderRadius: 14, fontSize: 14 } }}
                  />
                ) : isLowerTier ? (
                  <Button
                    backgroundColor={theme.deepSpaceBay}
                    borderStyle={'none'}
                    text={'Collected'}
                    sx={{ width: '100px', '& > button': { margin: 0, borderRadius: 14, fontSize: 14, opacity: 0.35, cursor: 'default' } }}
                  />
                ) : (
                  <Button
                    backgroundColor={theme.deepSpaceBay}
                    borderStyle={'solid'}
                    borderColor={ACCESS_LEVEL_INFO[accessLevel].color}
                    onClick={_ => handlePurchaseAction({ action: getSubscriptionAction(ACCESS_LEVEL_INFO[accessLevel]) })}
                    text={isAdSupportedStandard ? 'Enable' : isHigherTier && hasActiveSub ? 'Upgrade' : 'Subscribe'}
                    tooltipContents={isHigherTier && hasActiveSub ? 'Your current subscription will be cancelled when the new one activates.' : undefined}
                    sx={{ width: '100px', '& > button': { margin: 0, borderRadius: 14, fontSize: 14 } }}
                  />
                )}

                <Button
                  backgroundColor={theme.deepSpaceBay}
                  borderStyle={'none'}
                  onClick={_ => handlePurchaseAction({ action: `${ACCESS_LEVEL_INFO[accessLevel]?.ticker}_gift` })}
                  text={'Gift'}
                  sx={{ width: '100px', '& > button': { margin: 0, borderRadius: 14, fontSize: 14 } }}
                />
              </div>
              {adSupportEnabled && (
                <div style={{ fontSize: 10, opacity: 0.45, textAlign: 'right', marginTop: 4 }}>
                  Ad Support remains enabled for the subscription duration until renewal or expiration.
                </div>
              )}
            </div>
          )
        })()}
      </AccessInfoContainer>

      <InfoGlow
        glowColor={!disabled && ACCESS_LEVEL_INFO[accessLevel]?.color}
        multi={((accessLevel+0.1))/10}
      />

      {!disabled && (
        <Glitter3D
          count={(() => {
            switch (accessLevel) {
            case 0: return 8
            case 1: return 16
            case 2: return 28
            case 3: return 40
            }
          })()}
          hue={hexToRgb(ACCESS_LEVEL_INFO[accessLevel]?.color)}
          scale={`${50 + (10 * (accessLevel*3))}%`}
        />
      )}
    </AccessCardWrap>
    )
  }

  const RenderBitArtwork = (bundle = 0) => {
    switch (bundle) {
    case 0: return <StarBits size='25px' color={theme._p_purple}/>
    case 1: return <StarBits size='35px' color={theme._p_purple}/>
    case 2: return <>
      <StarBits size='45px' color={theme._p_purple}/>
      <Glitter3D count={20} hue={hexToRgb(theme._p_purple)} scale={`50%`}/>
    </>
    case 3: return <>
      <StarBits size='55px' color={theme._p_purple}/>
      <Glitter3D count={20} hue={hexToRgb(theme._p_purple)} scale={`60%`}/>
    </>
    case 4: return <>
      <StarBits size='55px' color={theme._p_purple}/>
      <StarBits size='55px' color={theme._p_purple}/>
      <Glitter3D count={25} hue={hexToRgb(theme._p_purple)} scale={`70%`}/>
    </>
    case 5: return <>
      <StarBits size='42px' color={theme._p_purple} delay={'0.5s'} sx={{ position: 'absolute', transform: 'translateX(22px)' }}/>
      <StarBits size='50px' color={theme._p_purple} delay={'1s'} sx={{ position: 'absolute' }}/>
      <StarBits size='58px' color={theme._p_purple} sx={{ position: 'absolute', transform: 'translateX(-22px)' }}/>
      <Glitter3D count={30} hue={hexToRgb(theme._p_purple)} scale={`70%`}/>
    </>
    case 6: return <>
      <StarBits size='45px' color={theme._p_purple} delay={'0.5s'} sx={{ position: 'absolute', marginTop: -15, transform: 'translateX(20px)' }}/>
      <StarBits size='60px' color={theme._p_purple} delay={'1s'}   sx={{ position: 'absolute', marginTop: -60 }}/>
      <StarBits size='70px' color={theme._p_purple}                sx={{ position: 'absolute', marginTop: -30, transform: 'translateX(-20px)' }}/>
      <StarBits size='85px' color={theme._p_purple}                sx={{ position: 'absolute', marginTop: 60, zIndex: 11 }}/>
      <Glitter3D count={40} hue={hexToRgb(theme._p_purple)} scale={`90%`} deg={'0deg'} />
    </>
    }
  }

  // eslint-disable-next-line react/prop-types
  const RenderBitCard = ({bundle = 0}) => {
    if (BIT_LEVEL_INFO[bundle] === undefined) return <div></div>

    return (
      <BitsBundleCard theme={theme}>
        <BitsBundleArt theme={theme}>
          {RenderBitArtwork(bundle)}
        </BitsBundleArt>
        <BitsBundleName>{BIT_LEVEL_INFO[bundle]?.title}</BitsBundleName>
        <BitsBundleInfo>
          <BitsBundleDescription>{BIT_LEVEL_INFO[bundle]?.description}</BitsBundleDescription>
          <BitsBundleMeta>
            <span>{BIT_LEVEL_INFO[bundle]?.cost?.symbol}{BIT_LEVEL_INFO[bundle]?.cost?.amount}</span>
            {BIT_LEVEL_INFO[bundle]?.bonus && <BonusTag theme={theme}>{BIT_LEVEL_INFO[bundle]?.bonus}</BonusTag>}
          </BitsBundleMeta>
        </BitsBundleInfo>
        <Button
          backgroundColor={theme.deepSpaceBay}
          borderStyle={'solid'}
          borderColor={theme._p_purple}
          onClick={_ => handlePurchaseAction({ action: `bit_bundle_${BIT_LEVEL_INFO[bundle]?.ticker}` })}
          text={'Purchase'}
          sx={{
            width: '96px',
            marginRight: '15px',
            button: {
              margin: 0,
              borderRadius: 10,
              fontSize: 13
            }
          }}
        />
      </BitsBundleCard>
    )
  }

  const PassesTab = () => (
    <PassesWrap>
      <AdSupportCard theme={theme}>
        <div>
          <div style={{ fontSize: 14 }}>Ad Support</div>
          <div style={{ fontSize: 12, opacity: 0.48 }}>
            Enable Ad Support to reduce monthly pass cost.
          </div>
        </div>
        <AdSupportControls>
          <Toggle
            initState={adSupportEnabled}
            stateMirror={setAdSupportEnabled}
          />
          <AdSupportStateText>{adSupportEnabled ? 'Enabled' : 'Disabled'}</AdSupportStateText>
        </AdSupportControls>
      </AdSupportCard>

      <PassCarouselFrame>
        <PassNavButton
          theme={theme}
          onClick={() => moveAccessLevel(-1)}
          disabled={accessLevel === 0}
        >
          <ArrowSVG />
        </PassNavButton>
        <PassCarouselViewport {...bindPassCarouselDrag()}>
          <PassCarouselTrack
            $accessLevel={accessLevel}
            $dragX={passDragX}
            $isDragging={isPassDragging}
          >
            {ACCESS_LEVEL_INFO.map((_, index) => (
              <PassCarouselPanel key={`pass-carousel-panel-${index}`}>
                {RenderAccessCard({ accessLevel: index })}
              </PassCarouselPanel>
            ))}
          </PassCarouselTrack>
        </PassCarouselViewport>
        <PassNavButton
          theme={theme}
          $direction='next'
          onClick={() => moveAccessLevel(1)}
          disabled={accessLevel === maxAccessLevelIndex}
        >
          <ArrowSVG />
        </PassNavButton>
      </PassCarouselFrame>
    </PassesWrap>
  )

  const BitsTab = () => (
    <BitsListWrap>
      <BitsBalanceCard theme={theme}>
        <BitsBundleArt theme={theme}>
          <StarBits size='35px' color={theme._p_purple} animation='spin'/>
        </BitsBundleArt>
        <BitsBalanceInfo>
          <BitsBalanceLabel>Current Balance</BitsBalanceLabel>
          <BitsBalanceMeta>
            <span>Available bits for purchases, gifts, and boosts.</span>
          </BitsBalanceMeta>
        </BitsBalanceInfo>
        <BitsBalanceAmount>
          <span>{formattedBitCount}</span>
          <span style={{ opacity: 0.58, fontSize: 12, fontWeight: 400 }}>bits</span>
        </BitsBalanceAmount>
      </BitsBalanceCard>
      {BIT_LEVEL_INFO.map((_, bundle) => (
        <React.Fragment key={`bit-bundle-${bundle}`}>
          {RenderBitCard({ bundle })}
        </React.Fragment>
      ))}
    </BitsListWrap>
  )

  const RedeemTab = () => {
    const onRedeem = () => {
      const codeTrim = String(giftCode || '').trim()
      if (!codeTrim) {
        emitNotificationEvent('Redeem', 'Please enter your gift code', <AlertNotifySVG/>, theme._p_orange)
        return
      }

      ;(async () => {
        const isSessionConnected = await ensureSessionSocketConnected()
        if (!isSessionConnected) return

        try {
          const res = await emitSessionRequest('redeem#gift-code', { code: codeTrim })
          const success = res?.success === true
          const message = res?.message || (success ? 'Gift applied! Enjoy your new access level.' : 'Invalid or already used code.')
          if (success) {
            const updatedData = await fetchSelfUserData()
            await updateInternalReduxStates({
              data: updatedData,
              setUserState: setUserStateAwait,
              setUserPref: setPreferencesStateAwait
            })
          }
          emitNotificationEvent(success ? 'Redeemed' : 'Error', message, success ? <SuccessNotifySVG/> : <ErrorNotifySVG/>, success ? theme._p_green : theme._p_red)
          setGiftCode('')
        } catch (error) {
          emitNotificationEvent('Error', error?.message || 'Unable to redeem this code right now.', <ErrorNotifySVG/>, theme._p_red)
        }
      })()
    }

    return (
      <RedeemTabWrap>
        <RedeemSection>
          <BitsBundleName>Redeem Gift Code</BitsBundleName>
          <div style={{ fontSize: 14, lineHeight: 1.2, opacity: 0.58 }}>
            Enter your gift code to upgrade your access level.
          </div>
          <RedeemEntryRow>
            <Field
              initText={'Enter code'}
              text={giftCode}
              setText={setGiftCode}
              sx={{ margin: 0, input: { backgroundColor: theme.deeperSpaceBay, borderColor: theme.atmosphericBay } }}
            />
            <Button
              backgroundColor={theme.deepSpaceBay}
              borderStyle={'solid'}
              borderColor={theme._p_purple}
              onClick={onRedeem}
              text={'Submit'}
              sx={{
                width: '96px',
                button: {
                  margin: 0,
                  borderRadius: 10,
                  fontSize: 13
                }
              }}
            />
          </RedeemEntryRow>
        </RedeemSection>
      </RedeemTabWrap>
    )
  }

  return (
    <ShopPanelRoot>
      {(() => {
        switch (tab) {
        case 'passes':
        case 'access': return PassesTab()
        case 'bits': return BitsTab()
        case 'redeem': return RedeemTab()
        }
      })()}
    </ShopPanelRoot>
  )
}

ShopPanel.displayName = 'Shop Panel'
ShopPanel.propTypes = {
  tab: PropTypes.string
}