// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef } from 'react'
import styled from 'styled-components'
import { fetchSelfUserData, updateInternalReduxStates } from './UserReduxStateWatchdog.js'

import useUserReduxState from '../hooks/useUserReduxState.js'
import usePreferencesReduxState from '../hooks/usePreferencesReduxState.js'

import { emitModalPushEvent, emitNotificationEvent, emitModalPopAllEvent } from '../../components/event-components/index.jsx'

import { COLOR_PALETTE } from '../../constants/themes.constants.js'
import { SESSION_SOCKET } from '../managers/SocketStateManager.js'

// Import Access Level Badges
import Tier1SVG from '../../assets/svgs/access/t1.svg?react'
import Tier2SVG from '../../assets/svgs/access/t2.svg?react'
import Tier3SVG from '../../assets/svgs/access/t3.svg?react'
import Tier4SVG from '../../assets/svgs/access/t4.svg?react'
import Tier5SVG from '../../assets/svgs/access/t5.svg?react'
import Tier6SVG from '../../assets/svgs/access/t6.svg?react'
import Tier0SVG from '../../assets/svgs/access/t0.svg?react'
import OrbComponent from '../../components/fun-components/spirit-orb.component.jsx'
import { Glitter3D } from '../../components/core-components/glitter.component.jsx'

const WaitingBox = styled.div`
  // Animation
  @keyframes snake {
    0% {
      border-top-color: ${props => props.color + 'FF'};
      border-left-color: ${props => props.color + 'B3'};
      border-bottom-color: ${props => props.color + '66'};
      border-right-color: ${props => props.color + '40'};
    }
    25% {
      border-right-color: ${props => props.color + 'FF'};
      border-top-color: ${props => props.color + 'B3'};
      border-left-color: ${props => props.color + '66'};
      border-bottom-color: ${props => props.color + '40'};
    }
    50% {
      border-bottom-color: ${props => props.color + 'FF'};
      border-right-color: ${props => props.color + 'B3'};
      border-top-color: ${props => props.color + '66'};
      border-left-color: ${props => props.color + '40'};
    }
    75% {
      border-left-color: ${props => props.color + 'FF'};
      border-bottom-color: ${props => props.color + 'B3'};
      border-right-color: ${props => props.color + '66'};
      border-top-color: ${props => props.color + '40'};
    }
    100% {
      border-top-color: ${props => props.color + 'FF'};
      border-left-color: ${props => props.color + 'B3'};
      border-bottom-color: ${props => props.color + '66'};
      border-right-color: ${props => props.color + '40'};
    }
  }

  // Prevent Highlight
  -webkit-user-select: none; /* safari/chrome */
  -moz-user-select: none;    /* firefox */
  -ms-user-select: none;     /* ie10+ */
  user-select: none;         /* standard */

  // General Styling
  width: 180px;
  display: flex;
  gap: 10px;
  padding: 25px;
  text-align: center;
  flex-direction: column;
  align-items: center;
  position: relative;
  border: 0px solid transparent;
  overflow: hidden;

  background-color: #0f0f0f;
  z-index: 99;
  

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    border: 5px solid transparent;
    box-sizing: border-box;
    animation: snake 2s linear infinite;
  }

  & > div:nth-child(1) {
    svg {
      height: 125px;
      fill: #FFFFFF;
      padding-bottom: 15px;
    }
  }

  & > div:nth-child(2) {
    opacity: 0.8;
    padding-bottom: 5px;
    font-size: 22px;
  }

  & > div:nth-child(4) {
    margin-top: 5px;
    opacity: 0.2;
  }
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
    0%   { transform: scale(calc(var(--multi) + 0.9))  ; opacity: .7; }
    50%  { transform: scale(calc(var(--multi) + 1.1))  ; opacity:  1; }
    100% { transform: scale(calc(var(--multi) + 0.9))  ; opacity: .7; }
  }
`

/**
 * Description:
 * - Handle communications from Session about Stripe
 */
export default
function StripeWatchdog () {
  const { userState, setUserState } = useUserReduxState()
  const { setPreferencesState } = usePreferencesReduxState()
  const PENDING_STRIPE_CHECKOUT_KEY = 'pubsub.pendingStripeCheckout'

  const userStateRef        = useRef({})
  const pendingActionRef    = useRef(null)  // action being waited on after Stripe redirect
  const pollTimerRef        = useRef(null)  // interval handle for completion poll
  const completePurchaseRef = useRef(null)  // always-current ref to completePurchase

  // Keeping an active reference to data
  useEffect(() => { userStateRef.current = userState }, [userState])

  // Helpers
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
  const deteremineOrbBundleToRender = (bundle) => {
    switch (bundle) {
    case 'f': return <OrbComponent size='25px' color={COLOR_PALETTE._p_purple}/>
    case 'r': return <OrbComponent size='35px' color={COLOR_PALETTE._p_purple}/>
    case 'e1': return <>
      <OrbComponent size='45px' color={COLOR_PALETTE._p_purple}/>
    </>
    case 'e2': return <>
      <OrbComponent size='55px' color={COLOR_PALETTE._p_purple}/>
    </>
    case 'd': return <>
      <OrbComponent size='55px' color={COLOR_PALETTE._p_purple}/>
      <OrbComponent size='55px' color={COLOR_PALETTE._p_purple}/>
    </>
    case 'o': return <>
      <OrbComponent size='55px' color={COLOR_PALETTE._p_purple} delay={'0.5s'} sx={{ marginTop: 30, transform: 'translateX(20px)' }}/>
      <OrbComponent size='65px' color={COLOR_PALETTE._p_purple} delay={'1s'} sx={{ marginTop: -20 }}/>
      <OrbComponent size='75px' color={COLOR_PALETTE._p_purple} sx={{ marginTop: 30, transform: 'translateX(-20px)' }}/>
    </>
    case 'm': return <>
      <OrbComponent size='45px' color={COLOR_PALETTE._p_purple} delay={'0.5s'} sx={{ position: 'absolute', marginTop: -15, transform: 'translateX(20px)' }}/>
      <OrbComponent size='60px' color={COLOR_PALETTE._p_purple} delay={'1s'}   sx={{ position: 'absolute', marginTop: -60 }}/>
      <OrbComponent size='70px' color={COLOR_PALETTE._p_purple}                sx={{ position: 'absolute', marginTop: -30, transform: 'translateX(-20px)' }}/>
      <OrbComponent size='85px' color={COLOR_PALETTE._p_purple}                sx={{ position: 'absolute', marginTop: 60, zIndex: 11 }}/>
    </>
    }
  }
  const determinedBadge = (key, bundle='') => {
    switch (key) {
    // rank specific
    case 'tier-1': return <Tier1SVG/>
    case 'tier-2': return <Tier2SVG/>
    case 'tier-3': return <Tier3SVG/>
    case 'tier-4': return <Tier4SVG/>
    case 'tier-5': return <Tier5SVG/>
    case 'tier-6': return <Tier6SVG/>
      // orb specific
    case 'orb': return deteremineOrbBundleToRender(bundle)

      // ehhh
    default: return <Tier0SVG/> // guest if someone is messing with the string
    }
  }
  const detereminedHexColor = (key) => {
    switch (key) {
    // rank specific
    case 'tier-1': return COLOR_PALETTE._p_green
    case 'tier-2': return COLOR_PALETTE._p_blue
    case 'tier-3': return COLOR_PALETTE._p_red
    case 'tier-4': return COLOR_PALETTE._p_yellow
    case 'tier-5': return COLOR_PALETTE._p_purple
    case 'tier-6': return COLOR_PALETTE.textino || '#ffffff'

      // orb orders
    case 'orb' : return COLOR_PALETTE._p_purple

      // meh
    default: return '#000'
    }
  }
  const detereminedText = (subject, type, bundle) => {
    const subjectLabelMap = {
      'tier-1': 'Tier 1',
      'tier-2': 'Tier 2',
      'tier-3': 'Tier 3',
      'tier-4': 'Tier 4',
      'tier-5': 'Tier 5',
      'tier-6': 'Tier 6',
      orb: 'Orb'
    }
    const subjectUpdated = subjectLabelMap[subject] || (subject?.charAt(0).toUpperCase() + subject?.slice(1))
    const typeUpdated    = type?.charAt(0).toUpperCase()    + type?.slice(1)
    const bundleUpdated  = bundle?.charAt(0).toUpperCase()  + bundle?.slice(1)
    const text = [subjectUpdated, typeUpdated, bundleUpdated]
      .filter(txt => !!txt)
      .join(' ')
    return text
  }
  const ensureSessionSocketConnected = async () => {
    if (!SESSION_SOCKET) return false
    if (SESSION_SOCKET?.socket?.connected) return true

    try {
      return await SESSION_SOCKET.connect()
    } catch {
      return false
    }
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
  const cancelPendingPurchase = async () => {
    const isConnected = await ensureSessionSocketConnected()
    if (!isConnected) {
      throw new Error('Failed to connect to Session.')
    }

    const res = await emitSessionRequest('cancel#purchase:stripe', {})
    if (res?.success === false) {
      throw new Error(res?.message || 'Failed to cancel the pending Stripe checkout.')
    }
  }
  const readPendingStripeCheckout = () => {
    try {
      const raw = window.sessionStorage.getItem(PENDING_STRIPE_CHECKOUT_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }
  const clearPendingStripeCheckout = () => {
    try {
      window.sessionStorage.removeItem(PENDING_STRIPE_CHECKOUT_KEY)
    } catch {}
  }

  // Waiting animation for transaction to complete
  const waitModalRender = (action) => {
    const tokens  = action.split('_')
    const subject = tokens?.at?.(0)   // orb, <tier>
    let type    = tokens?.at?.(1)     // gift, subs, bundle
    const bundle  = tokens?.at?.(2)   // bundle level

    // override for subs as it needs to be expanded
    if (type === 'subs') type = 'subscription'

    const color = detereminedHexColor(subject)
    const badge = determinedBadge(subject, bundle)
    const text  = detereminedText(subject, type, bundle)

    // Return the modal
    return (<div style={{ position: 'relative' }}>
      <WaitingBox color={color}>
        <div style={{
          minHeight: 150,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center'
        }}>
          {badge}
        </div>
        <div>
          {text}
        </div>
        <div style={{ height: 3, width: '80%', backgroundColor: 'rgb(27, 27, 27)' }}/>
        <div>
          Purchase Processing...
        </div>
      </WaitingBox>

      <InfoGlow glowColor={color} multi={0.5}/>

      <Glitter3D count={35} hue={hexToRgb(color)} scale={`300%`}/>
    </div>)
  }

  /**
   * Shared purchase completion handler — called by either the socket fast-path or the
   * polling fallback, whichever wins the race.
   *
   * Guarded by pendingActionRef so only the first caller runs; subsequent calls are no-ops.
   */
  const completePurchase = async (action) => {
    if (!pendingActionRef.current) return
    pendingActionRef.current = null

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }

    clearPendingStripeCheckout()

    const tokens  = action.split('_')
    const subject = tokens?.at?.(0)
    let   type    = tokens?.at?.(1)
    const bundle  = tokens?.at?.(2)

    if (type === 'subs') type = 'subscription'

    const color = detereminedHexColor(subject)
    let   badge = determinedBadge(subject, bundle)
    const text  = detereminedText(subject, type, bundle)

    if (subject === 'orb') { badge = <OrbComponent size='15px' color={COLOR_PALETTE._p_purple}/> }

    const updatedData = await fetchSelfUserData()
    await updateInternalReduxStates({
      data: updatedData,
      cancelled: false,
      setUserState: setUserState,
      setUserPref: setPreferencesState
    })

    const completionMessage = type === 'gift'
      ? 'Thank you and enjoy! Go to Settings > Orders > Purchased to find your gift codes.'
      : 'Thank you and enjoy!'

    emitModalPopAllEvent()
    emitNotificationEvent(`${text} Order Complete!`, completionMessage, badge, color)
  }

  // Keep completePurchaseRef pointing at the latest closure so the stable socket
  // listener (registered once at mount) always calls the current version.
  completePurchaseRef.current = completePurchase

  // Parameter Processing upon initial Stripe Redirect + polling fallback
  useEffect(() => {
    const clearStripeResponseParameter = () => {
      const url = new URL(window.location)
      url.searchParams.delete('stripe_status')
      url.searchParams.delete('action')
      window.history.replaceState({}, '', url)
    }
    const releasePendingCheckout = async () => {
      pendingActionRef.current = null

      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }

      try {
        await cancelPendingPurchase()
        emitNotificationEvent('Purchase Cancelled', '', '', 'gray')
      } catch (_error) {
        emitNotificationEvent('Purchase Cancelled', 'Checkout cleanup is still finishing. Please wait a moment before retrying.', '', 'gray')
      } finally {
        clearPendingStripeCheckout()
        clearStripeResponseParameter()
      }
    }

    const pendingCheckout = readPendingStripeCheckout()
    const params        = new URLSearchParams(window.location.search)
    const stripe_status = params.get('stripe_status')
    const action        = params.get('action')

    if (stripe_status === 'success' && action) {
      emitModalPushEvent(waitModalRender(action), false)
      pendingActionRef.current = action
      clearPendingStripeCheckout()
      clearStripeResponseParameter()

      // Polling fallback: the socket emit from Session can be lost if the socket
      // hasn't reconnected by the time PayIn processes the webhook. Poll until
      // the completed transaction appears in the user doc, or time out.
      const MAX_POLLS      = 20   // 20 × 3s = 60s maximum wait
      const POLL_INTERVAL  = 3000
      const RECENT_SECS    = 600  // consider transactions created within last 10m
      let   pollCount      = 0

      pollTimerRef.current = setInterval(async () => {
        if (!pendingActionRef.current) {
          clearInterval(pollTimerRef.current)
          pollTimerRef.current = null
          return
        }

        if (++pollCount > MAX_POLLS) {
          clearInterval(pollTimerRef.current)
          pollTimerRef.current = null
          pendingActionRef.current = null
          emitModalPopAllEvent()
          emitNotificationEvent(
            'Processing Delay',
            'Your order is still processing — check the Orders tab in a moment.',
            '',
            'gray'
          )
          return
        }

        try {
          const data         = await fetchSelfUserData()
          const transactions = data?.userState?.transactions || []
          const nowSec       = Math.floor(Date.now() / 1000)

          const found = transactions.some(t => {
            const raw     = t?.pubsub?.created_at
            const created = raw > 1e11 ? Math.floor(raw / 1000) : raw
            return t?.pubsub?.action === action && (nowSec - (created || 0)) < RECENT_SECS
          })

          if (found) await completePurchaseRef.current(action)
        } catch { /* socket not ready yet — retry on next tick */ }
      }, POLL_INTERVAL)

    } else if (stripe_status === 'canceled') {
      void releasePendingCheckout()
    } else if (pendingCheckout) {
      void releasePendingCheckout()
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [])

  // Socket fast-path: Session emits purchase#content-ack directly when the socket
  // is connected in time. Uses a stable handler that delegates to the current
  // completePurchaseRef so stale-closure is not a concern.
  useEffect(() => {
    const handler = async ({ action }) => completePurchaseRef.current(action)
    SESSION_SOCKET?.on('purchase#content-ack', handler)
    return () => SESSION_SOCKET?.off('purchase#content-ack', handler)
  }, [])

}
