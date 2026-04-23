// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { emitNotificationEvent } from '../../../components/event-components/index.jsx'
import { SESSION_SOCKET } from '../../../state_management/managers/SocketStateManager.js'
import PropTypes from 'prop-types'

import { Glitter3D } from '../../../components/core-components/glitter.component.jsx'
import Field from '../../../components/core-components/field.component.jsx'

// Views
import TabSection from './tab-section.panel.jsx'
// Components
import SelectAccess from '../../../components/core-components/select_access.component.jsx'
import Button from '../../../components/core-components/button.component.jsx'
import useUserReduxState from '../../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../../state_management/hooks/usePreferencesReduxState.js'
import { fetchSelfUserData, updateInternalReduxStates } from '../../../state_management/watchdogs/UserReduxStateWatchdog.js'

import EllipsesSVG from '../../../assets/svgs/dots.svg?react'
import ProfileSVG from '../../../assets/svgs/mode-id.svg?react'
import ChatSVG from '../../../assets/svgs/comments.svg?react'
import SignalStreamSVG from '../../../assets/svgs/signal-stream.svg?react'
import KeySVG from '../../../assets/svgs/key.svg?react'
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
import Tier1SVG from '../../../assets/svgs/access/t1.svg?react'
import Tier2SVG from '../../../assets/svgs/access/t2.svg?react'
import Tier3SVG from '../../../assets/svgs/access/t3.svg?react'
import Tier4SVG from '../../../assets/svgs/access/t4.svg?react'
import Tier5SVG from '../../../assets/svgs/access/t5.svg?react'
import Tier6SVG from '../../../assets/svgs/access/t6.svg?react'
import OrbComponent from '../../../components/fun-components/spirit-orb.component.jsx'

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
  font-size: 15px;
  padding: 14px;
  gap: 4px;
  
  & > div > div > ul {
    margin: 5px 0;
    line-height: 18px;
    padding-left: 30px;
  }
`

const OrbInfoContainer = styled.div`
  position: relative;
  z-index: 5;
  border-width: 2px;
  border-style: solid;
  box-sizing: border-box;
  display: grid;
  grid-template-rows: 30px 1fr 50px;
  height: 350px;
  width: 350px;
  font-size: 15px;
  padding: 14px;
  gap: 4px;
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

  animation: glow 6s ease-in-out infinite alternate;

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
  font-size: 12px;
`

const CarouselView = styled.div`
  display: grid;
  grid-template-columns: 375px 375px 375px;
  align-items: center;
  width: 100%;
  justify-content: center;
  overflow: hidden;

  // setting layers
  & > div:nth-child(1), & > div:nth-child(3) { z-index: 2; }
  & > div:nth-child(2) { z-index: 3; }

  & > div:nth-child(1), & > div:nth-child(3) {
    opacity: 0.2;
    filter: saturate(0);
  }

  & > div:nth-child(1) {
    transform: translateX(100px) scale(0.90);
  }
  & > div:nth-child(3) {
    transform: translateX(-100px) scale(0.90);
  }

  ${props=>props.sx}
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

const OrbInfo = styled.div`
  height: 35px;
  width: auto;
  background-color: ${props => props.theme.deepSpaceBay+'50'};
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 13px;
  gap: 4px;
  overflow: hidden;
  padding: 2px 8px;
  margin-bottom: 6px;
`

export default
function ShopPanel ({ tab, setTab }) {
  const theme = useContext(ThemeContext)
  const [accessLevel, setAccessLevel] = useState(0)
  const { userState, setUserStateAwait } = useUserReduxState()
  const { setPreferencesStateAwait } = usePreferencesReduxState()
  const [orbBundle, setOrbBundle] = useState(0)
  const [giftCode, setGiftCode] = useState('')
  const PENDING_STRIPE_CHECKOUT_KEY = 'pubsub.pendingStripeCheckout'
  const formattedOrbCount = Number.isFinite(Number(userState?.orbs)) && Number(userState?.orbs) >= 0
    ? Number(userState?.orbs).toLocaleString()
    : '...'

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

  // access-levels
  const ACCESS_LEVEL_INFO = [
    { // 0 (Tier 1 - green)
      title: 'Tier 1 | Emerald',
      ticker: 'tier-1',
      cost: { currency: 'USD', symbol: '$', amount: 2, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <Tier1SVG/>,    text: 'Emerald Badge' },
        { icon: <KeySVG/>,      text: 'Access to Tier 1-restricted Cards' },
        { icon: <ChatSVG/>,     text: 'Can join Chats and listen to Podcasts' },
        { icon: <CreateSVG/>,   text: 'Create Cards (Chats)' },
        { icon: <ProfileSVG/>,  text: 'Profile Customization: Avatar, Color' },
        { icon: <IncreaseSVG/>, text: 'Card user-limit capped at 50 joinable users' },
      ],
      color: theme._p_green
    },
    { // 1 (Tier 2 - blue)
      title: 'Tier 2 | Sapphire',
      ticker: 'tier-2',
      cost: { currency: 'USD', symbol: '$', amount: 10, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'All previous tiers perks' },

        { icon: <Tier2SVG/>,    text: 'Sapphire Badge' },
        { icon: <KeySVG/>,      text: 'Access to Tier 2-restricted Cards and below' },
        { icon: <SignalStreamSVG/>,     text: 'Can view Streams' },
        { icon: <CreateSVG/>,   text: 'Create Cards (Chats, Podcasts, and Streams)' },
        { icon: <ProfileSVG/>,  text: 'Profile Customization: Banner, Secondary Color, Name Color' },
        { icon: <IncreaseSVG/>, text: 'Card user-limit capped at 100 joinable users' },
        { icon: <StreamSVG/>,   text: '150 Watch-hours @ 720p/120fps' }
      ],
      color: theme._p_blue
    },
    { // 2 (Tier 3 - red)
      title: 'Tier 3 | Ruby',
      ticker: 'tier-3',
      cost: { currency: 'USD', symbol: '$', amount: 20, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'All previous tiers perks' },

        { icon: <Tier3SVG/>,     text: 'Ruby Badge' },
        { icon: <KeySVG/>,       text: 'Access to Tier 3-restricted Cards and below' },
        { icon: <MonetizeSVG/>,  text: <>Content Monetization <sup>2</sup></> },
        { icon: <IncreaseSVG/>,  text: 'Card user-limit capped at 1000 joinable users' },
        { icon: <StreamSVG/>,    text: '150 Watch-hours @ 1080p/120fps' },
        { icon: <EmoteSVG/>,     text: <>Unlocks Emotes/Stickers for your Community <sup>1</sup></> },
        { icon: <DashboardSVG/>, text: <>Creator Dashboard <sup>1</sup></> }
      ],
      color: theme._p_red
    },
    { // 3 (Tier 4 - gold)
      title: 'Tier 4 | Citrine',
      ticker: 'tier-4',
      cost: { currency: 'USD', symbol: '$', amount: 35, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'All previous tiers perks' },

        { icon: <Tier4SVG/>,    text: 'Citrine Badge' },
        { icon: <KeySVG/>,      text: 'Access to Tier 4-restricted Cards and below' },
        { icon: <IncreaseSVG/>, text: 'Card user-limit capped at 10,000 joinable users' },
        { icon: <StreamSVG/>,   text: '175 Watch-hours @ 4K/60fps' },
        { icon: <EmoteSVG/>,    text: <>Upload Custom Emotes/Stickers (beyond defaults) <sup>1</sup></> },
        { icon: <ModToolsSVG/>, text: <>Advanced Mod Tools: Ban logs, word filters, auto-mod levels <sup>1</sup></> }
      ],
      color: theme._p_yellow
    },
    { // 4 (Tier 5 - purple)
      title: 'Tier 5 | Amethyst',
      ticker: 'tier-5',
      cost: { currency: 'USD', symbol: '$', amount: 50, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'All previous tiers perks' },

        { icon: <Tier5SVG/>,    text: 'Amethyst Badge' },
        { icon: <KeySVG/>,      text: 'Access to Tier 5-restricted Cards and below' },
        { icon: <IncreaseSVG/>, text: 'Card user-limit capped at 100,000 joinable users' },
        { icon: <StreamSVG/>,   text: '200 Watch-hours @ 4K/120fps' },
        { icon: <BadgesSVG/>,   text: <>Community Badges <sup>1</sup></> }
      ],
      color: theme._p_purple
    },
    { // 5 (Tier 6 - white)
      title: 'Tier 6 | Onyx',
      ticker: 'tier-6',
      cost: { currency: 'USD', symbol: '$', amount: 100, frequency: '/mo.', type: 'Upgrade' },
      benefits: [
        { icon: <EllipsesSVG/>, text: 'All previous tiers perks' },

        { icon: <Tier6SVG/>,    text: 'Onyx Badge' },
        { icon: <KeySVG/>,      text: 'Access to Tier 6-restricted Cards and below' },
        { icon: <StreamSVG/>,   text: 'Uncapped @ 4K/120fps' },
        { icon: <IncreaseSVG/>, text: 'Card user-limit capped at 1,000,000 joinable users' },
        { icon: <TrophySVG/>,   text: <>Trophy Showcase for Profiles (Clips/Photos) <sup>1</sup></> },
        { icon: <PrioritySVG/>, text: <>Priority communications with PubSub team for real-time operations assistance <sup>1</sup></> }
      ],
      color: theme.textino
    }
  ]

  const ORB_LEVEL_INFO = [
    {
      title: <>F</>,
      ticker: 'f',
      description: '150 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 2 },
      bonus: undefined
    },
    {
      title: <>R</>,
      ticker: 'r',
      description: '382 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 5 },
      bonus: '+2% Bonus'
    },
    {
      title: <>E<sub>1</sub></>,
      ticker: 'e1',
      description: '788 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 10 },
      bonus: '+5% Bonus'
    },
    {
      title: <>E<sub>2</sub></>,
      ticker: 'e2',
      description: '1620 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 20 },
      bonus: '+8% Bonus'
    },
    {
      title: <>D</>,
      ticker: 'd',
      description: '2914 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 35 },
      bonus: '+11% Bonus'
    },
    {
      title: <>O</>,
      ticker: 'o',
      description: '4275 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 50 },
      bonus: '+14% Bonus'
    },
    {
      title: <>M</>,
      ticker: 'm',
      description: '8850 orbs',
      cost: { currency: 'USD', symbol: '$', amount: 100 },
      bonus: '+18% Bonus'
    }
  ]

  const handlePurchaseAction = async ({ action }) => {
    const isSessionConnected = await ensureSessionSocketConnected()
    if (!isSessionConnected) return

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

  // eslint-disable-next-line react/prop-types
  const RenderAccessCard = ({accessLevel, disabled}) => {
    if (ACCESS_LEVEL_INFO[accessLevel] === undefined) return <div></div>

    return (<div style={{ position: 'relative' }}>
      <AccessInfoContainer
        style={{
          backgroundColor: theme.deepSpaceBay,
          borderColor: theme.atmosphericBay,
          pointerEvents: disabled ? 'none': 'all'
        }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 26 }}>{ACCESS_LEVEL_INFO[accessLevel]?.title}</div>
          <div style={{ fontSize: 24 }}>{ACCESS_LEVEL_INFO[accessLevel]?.cost?.symbol}{ACCESS_LEVEL_INFO[accessLevel]?.cost?.amount}</div>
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
          </div>
        </div>
        {/* Tier action buttons */}
        {(() => {
          const isCurrentTier = accessLevel === userState.accessLevel
          const isLowerTier   = accessLevel < userState.accessLevel
          const isHigherTier  = accessLevel > userState.accessLevel
          const hasActiveSub  = userState.accessLevel >= 0 && userState.accessSource === 'subscription'

          return (
            <div style={{ display: 'flex', gap: 4, justifyContent: 'end' }}>

              {/* Subscribe / Collected / Manage */}
              {isCurrentTier && hasActiveSub ? (
                <Button
                  backgroundColor={theme.deepSpaceBay}
                  borderStyle={'solid'}
                  borderColor={ACCESS_LEVEL_INFO[accessLevel].color}
                  onClick={handleManageSubscription}
                  text={'Manage'}
                  sx={{ width: '100px', button: { margin: 0, borderRadius: 0, fontSize: 14 } }}
                />
              ) : isLowerTier ? (
                <Button
                  backgroundColor={theme.deepSpaceBay}
                  borderStyle={'none'}
                  text={'Collected'}
                  sx={{ width: '100px', button: { margin: 0, borderRadius: 0, fontSize: 14, opacity: 0.35, cursor: 'default' } }}
                />
              ) : (
                <Button
                  backgroundColor={theme.deepSpaceBay}
                  borderStyle={'solid'}
                  borderColor={ACCESS_LEVEL_INFO[accessLevel].color}
                  onClick={_ => handlePurchaseAction({ action: `${ACCESS_LEVEL_INFO[accessLevel]?.ticker}_subs` })}
                  text={isHigherTier && hasActiveSub ? 'Upgrade' : 'Subscribe'}
                  tooltipContents={isHigherTier && hasActiveSub ? 'Your current subscription will be cancelled when the new one activates.' : undefined}
                  sx={{ width: '100px', button: { margin: 0, borderRadius: 0, fontSize: 14 } }}
                />
              )}

              <Button
                backgroundColor={theme.deepSpaceBay}
                borderStyle={'none'}
                onClick={_ => handlePurchaseAction({ action: `${ACCESS_LEVEL_INFO[accessLevel]?.ticker}_gift` })}
                text={'Gift'}
                sx={{ width: '100px', button: { margin: 0, borderRadius: 0, fontSize: 14 } }}
              />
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
            case 1: return 10
            case 2: return 20
            case 3: return 40
            case 4: return 60
            case 5: return 80
            case 6: return 100
            }
          })()} 
          hue={hexToRgb(ACCESS_LEVEL_INFO[accessLevel]?.color)} 
          scale={`${50 + (10 * (accessLevel*3))}%`}
        />
      )}
    </div>
    )
  }

  // eslint-disable-next-line react/prop-types
  const RenderOrbCard = ({bundle = 0, disabled}) => {
    if (ORB_LEVEL_INFO[bundle] === undefined) return <div></div>

    const OrbsToRender = () => {
      switch (bundle) {
      case 0: return <OrbComponent size='25px' color={theme._p_purple}/>
      case 1: return <OrbComponent size='35px' color={theme._p_purple}/>
      case 2: return <>
        <OrbComponent size='45px' color={theme._p_purple}/>
        {!disabled && (<Glitter3D count={20} hue={hexToRgb(theme._p_purple)} scale={`50%`}/>)}
      </>
      case 3: return <>
        <OrbComponent size='55px' color={theme._p_purple}/>
        {!disabled && (<Glitter3D count={20} hue={hexToRgb(theme._p_purple)} scale={`60%`}/>)}
      </>
      case 4: return <>
        <OrbComponent size='55px' color={theme._p_purple}/>
        <OrbComponent size='55px' color={theme._p_purple}/>
        {!disabled && (<Glitter3D count={25} hue={hexToRgb(theme._p_purple)} scale={`70%`}/>)}
      </>
      case 5: return <>
        <OrbComponent size='55px' color={theme._p_purple} delay={'0.5s'} sx={{ marginTop: 30, transform: 'translateX(20px)' }}/>
        <OrbComponent size='65px' color={theme._p_purple} delay={'1s'} sx={{ marginTop: -20 }}/>
        <OrbComponent size='75px' color={theme._p_purple} sx={{ marginTop: 30, transform: 'translateX(-20px)' }}/>
        {!disabled && (<Glitter3D count={30} hue={hexToRgb(theme._p_purple)} scale={`70%`}/>)}
      </>
      case 6: return <>
        <OrbComponent size='45px' color={theme._p_purple} delay={'0.5s'} sx={{ position: 'absolute', marginTop: -15, transform: 'translateX(20px)' }}/>
        <OrbComponent size='60px' color={theme._p_purple} delay={'1s'}   sx={{ position: 'absolute', marginTop: -60 }}/>
        <OrbComponent size='70px' color={theme._p_purple}                sx={{ position: 'absolute', marginTop: -30, transform: 'translateX(-20px)' }}/>
        <OrbComponent size='85px' color={theme._p_purple}                sx={{ position: 'absolute', marginTop: 60, zIndex: 11 }}/>
        {!disabled && (<Glitter3D count={40} hue={hexToRgb(theme._p_purple)} scale={`90%`} deg={'0deg'} />)}
      </>
      }
    }

    return (<div style={{ position: 'relative' }}>
      <OrbInfoContainer
        style={{
          backgroundColor: theme.deepSpaceBay,
          borderColor: theme.atmosphericBay,
          pointerEvents: disabled ? 'none': 'all'
        }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 24 }}>{ORB_LEVEL_INFO[bundle]?.title} <span style={{ opacity: 0.5, fontSize: 16 }}>• Bundle</span></div>
          <div style={{ fontSize: 26 }}>{ORB_LEVEL_INFO[bundle]?.cost?.symbol}{ORB_LEVEL_INFO[bundle]?.cost?.amount}</div>
        </div>
        <div>
          <div
            style={{
              height: '100%',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              position: 'relative',
            }}
          >
            {OrbsToRender(bundle)}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4, justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 18 }}>
            <span>{ORB_LEVEL_INFO[bundle]?.description}</span>
            {ORB_LEVEL_INFO[bundle]?.bonus && (<BonusTag theme={theme}>{ORB_LEVEL_INFO[bundle]?.bonus}</BonusTag>)}
          </div>
          <Button
            backgroundColor={theme.deepSpaceBay}
            borderStyle={'solid'}
            borderColor={theme._p_purple}
            onClick={_ => handlePurchaseAction({ action: `orb_bundle_${ORB_LEVEL_INFO[bundle]?.ticker}` })}
            text={'Purchase'}
            sx={{
              width: '100px',
              button: {
                margin: 0,
                borderRadius: 0,
                fontSize: 14
              }
            }}
          />
        </div>
      </OrbInfoContainer>
      
      {!disabled && <InfoGlow glowColor={theme._p_purple} multi={((bundle+0.1))/10}/>}
    </div>
    )
  }

  const AccessTab = () => (
    <div style={{
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: '1fr auto',
      backgroundColor: theme.deeperSpaceBay,
      overflow: 'hidden'
    }}>
      {/* Info */}
      <CarouselView>
        {RenderAccessCard({ accessLevel: accessLevel-1, disabled: true })}
        {RenderAccessCard({ accessLevel: accessLevel,   disabled: false })}
        {RenderAccessCard({ accessLevel: accessLevel+1, disabled: true })}
      </CarouselView>

      {/* Selector */}
      <div style={{ marginBottom: 8 }}>
        <SelectAccess
          accessLevel={userState.accessLevel}
          selection={accessLevel}
          onSelect={setAccessLevel}
          displayIcons={true}
        />
        <div style={{ width: '100%', textAlign: 'center', fontSize: 14, opacity: 0.5, marginTop: 2, marginBottom: 4 }}>Entities</div>
        <div style={{ width: '100%', textAlign: 'center', fontSize: 11, opacity: 0.2, marginTop: -2 }}>1. This feature is not yet available - it will be made available in PubSub Beta</div>
        <div style={{ width: '100%', textAlign: 'center', fontSize: 11, opacity: 0.2, marginTop: -2 }}>2. Registration must be completed and accepted prior to accessing this feature</div>
      </div>
    </div>
  )

  const OrbsTab = () => (
    <div style={{
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: '1fr auto',
      backgroundColor: theme.deeperSpaceBay,
      overflow: 'hidden'
    }}>
      {/* Info */}
      <CarouselView sx={{ gridTemplateColumns: 'repeat(3, 350px)' }}>
        {RenderOrbCard({ bundle: orbBundle-1, disabled: true })}
        {RenderOrbCard({ bundle: orbBundle,   disabled: false })}
        {RenderOrbCard({ bundle: orbBundle+1, disabled: true })}
      </CarouselView>

      {/* Selector */}
      <div style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <OrbInfo theme={theme}> 
            <div style={{ opacity: 0.3 }}>Current Balance:</div>
            <OrbComponent size='8px' color={theme._p_purple} sx={{ margin: '0 3px' }} animation='spin'/>
            <span>{formattedOrbCount}</span>
            <div style={{ opacity: 0.3 }}>orbs</div>
          </OrbInfo>
        </div>
        <div style={{ display: 'flex', gap: 5, justifyContent: 'center', alignItems: 'center' }}>
          <Button
            contents={<>
              <ArrowSVG style={{ height: 10, width: 10, fill: theme.textino, marginRight: '5px' }}/>
              <span>Previous</span>
            </>}
            onClick={_=>setOrbBundle(p=>(p>0?(p-1):p))}
            width={'100px'}
            backgroundColor={theme.deepSpaceBay}
            borderColor={theme.atmosphericBay}
          />
          <Button
            contents={<>
              <span>Next</span>
              <ArrowSVG style={{ height: 10, width: 10, fill: theme.textino, transform: 'rotate(180deg)', marginLeft: '5px' }}/>
            </>}
            onClick={_=>setOrbBundle(p=>(p<6?(p+1):p))}
            width={'100px'}
            backgroundColor={theme.deepSpaceBay}
            borderColor={theme.atmosphericBay}
          />
        </div>
        <div style={{ width: '100%', textAlign: 'center', fontSize: 14, opacity: 0.5, marginTop: 2 }}>Orb Bundles</div>
      </div>
    </div>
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
      <div style={{
        height: '100%',
        width: '100%',
        position: 'relative',
        backgroundColor: theme.deeperSpaceBay
      }}>
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          display: 'grid',
          gridTemplateRows: 'auto auto auto',
          gap: 8,
          width: 450,
          maxWidth: '90vw',
          padding: 16,
          border: `2px solid ${theme.atmosphericBay}`,
          backgroundColor: theme.deepSpaceBay
        }}>
          <div style={{ fontSize: 20 }}>Redeem Gift Code</div>
          <div style={{ fontSize: 13, opacity: 0.7 }}>
            Enter your gift code to upgrade your access level.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
            <Field
              initText={'Enter code'}
              text={giftCode}
              setText={setGiftCode}
              sx={{ margin: 0, input: { backgroundColor: theme.deeperSpaceBay, borderColor: theme.atmosphericBay } }}
            />
            <Button
              onClick={onRedeem}
              text={'Submit'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme._p_green}
              height={'47px'}
              sx={{ width: '110px', '& > button': { margin: 0 } }}
            />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto 1fr'
    }}>
      <TabSection
        tabs={[
          { text: 'Access', selection: 'access' },
          { text: 'Orbs', selection: 'orbs' },
          { text: 'Redeem', selection: 'redeem' }
        ]}
        header={'Marketplace'}
        subHeader={'Shop'}
        initSelection={'access'}
        onSelect={setTab}
      />
      {(() => {
        switch (tab) {
        case 'access': return AccessTab()
        case 'orbs': return OrbsTab()
        case 'redeem': return RedeemTab()
        }
      })()}
    </div>
  )
}

ShopPanel.displayName = 'Shop Panel'
ShopPanel.propTypes = {
  tab: PropTypes.string,
  setTab: PropTypes.func
}