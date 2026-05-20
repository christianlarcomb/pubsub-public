// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef } from 'react'
import styled, { keyframes } from 'styled-components'
import { fetchSelfUserData, updateInternalReduxStates } from './UserReduxStateWatchdog.js'

import useUserReduxState from '../hooks/useUserReduxState.js'
import usePreferencesReduxState from '../hooks/usePreferencesReduxState.js'

import { emitModalPushEvent, emitNotificationEvent, emitModalPopAllEvent } from '../../components/event-components/index.jsx'

import { COLOR_PALETTE, DARK_THEME } from '../../constants/themes.constants.js'
import { SESSION_SOCKET } from '../managers/SocketStateManager.js'

// Import Access Level Badges
import PassBadgeSVG from '../../assets/svgs/pass-badge.svg?react'
import StarBits from '../../components/fun-components/star-bits.component.jsx'
import { Glitter3D } from '../../components/core-components/glitter.component.jsx'

/** Set to `true` while tuning the post-checkout waiting modal; turn off before shipping. */
const DEBUG_ALWAYS_SHOW_POST_CHECKOUT_MODAL = false

/** Sample `action` string for debug modal (`tier` / `type` match production URL params). */
const DEBUG_POST_CHECKOUT_ACTION = 'tier-2_subscription'

function hexToRgb (hex) {
  if (hex === undefined) return []

  let c = hex.replace('#', '')
  if (c.length === 3) {
    c = c.split('').map(ch => ch + ch).join('')
  }
  const num = parseInt(c, 16)
  return [
    (num >> 16) & 255,
    (num >> 8) & 255,
    num & 255
  ]
}

const postCheckoutShimmer = keyframes`
  0% {
    transform: translateX(-130%);
  }
  100% {
    transform: translateX(350%);
  }
`

const PostCheckoutRoot = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: min(300px, calc(100vw - 40px));
  max-width: 360px;
  min-height: 300px;
  padding: 8px;
`

const WaitingCard = styled.div`
  position: relative;
  z-index: 2;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 26px 22px 22px;
  text-align: center;
  user-select: none;
  border-radius: 16px;
  border: 1px solid ${DARK_THEME.atmosphericBay};
  border-left: 3px solid ${p => p.$accent};
  background: linear-gradient(
    165deg,
    ${DARK_THEME.liteSpaceBay}f0 0%,
    ${DARK_THEME.deepSpaceBay}fa 100%
  );
  box-shadow:
    0 16px 44px rgba(0, 0, 0, 0.45),
    0 0 0 1px rgba(255, 255, 255, 0.04) inset;
  backdrop-filter: blur(20px) saturate(130%);
  -webkit-backdrop-filter: blur(20px) saturate(130%);
`

const BadgeSlot = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 112px;
  width: 100%;

  svg {
    height: 108px;
    width: auto;
    max-width: 100%;
    fill: ${DARK_THEME.textino};
    filter: drop-shadow(0 10px 28px ${p => p.$accent}55);
  }
`

const TitleLine = styled.div`
  font-size: 17px;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: -0.02em;
  color: ${DARK_THEME.textino};
`

const ProgressTrack = styled.div`
  width: 100%;
  height: 3px;
  border-radius: 999px;
  background: ${DARK_THEME.atmosphericBay};
  overflow: hidden;
`

const ProgressShimmer = styled.div`
  height: 100%;
  width: 42%;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    ${p => p.$accent} 50%,
    transparent 100%
  );
  animation: ${postCheckoutShimmer} 1.35s ease-in-out infinite;
`

const StatusCaption = styled.div`
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${DARK_THEME.ashBay};
  margin-top: 2px;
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

// eslint-disable-next-line react/prop-types
function PostCheckoutWaitingModal ({ accentColor, badge, title }) {
  return (
    <PostCheckoutRoot>
      <WaitingCard $accent={accentColor}>
        <BadgeSlot $accent={accentColor}>{badge}</BadgeSlot>
        <TitleLine>{title}</TitleLine>
        <ProgressTrack>
          <ProgressShimmer $accent={accentColor} />
        </ProgressTrack>
        <StatusCaption>Purchase processing…</StatusCaption>
      </WaitingCard>

      <InfoGlow glowColor={accentColor} multi={0.45} />

      <Glitter3D
        count={35}
        hue={hexToRgb(accentColor)}
        scale='280%'
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'visible',
          pointerEvents: 'none',
          zIndex: 1
        }}
      />
    </PostCheckoutRoot>
  )
}

PostCheckoutWaitingModal.modalConfig = { transparentChrome: true }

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
  const deteremineBitBundleToRender = (bundle) => {
    switch (bundle) {
    case 'f': return <StarBits size='25px' color={COLOR_PALETTE._p_purple}/>
    case 'r': return <StarBits size='35px' color={COLOR_PALETTE._p_purple}/>
    case 'e1': return <>
      <StarBits size='45px' color={COLOR_PALETTE._p_purple}/>
    </>
    case 'e2': return <>
      <StarBits size='55px' color={COLOR_PALETTE._p_purple}/>
    </>
    case 'd': return <>
      <StarBits size='55px' color={COLOR_PALETTE._p_purple}/>
      <StarBits size='55px' color={COLOR_PALETTE._p_purple}/>
    </>
    case 'o': return <>
      <StarBits size='55px' color={COLOR_PALETTE._p_purple} delay={'0.5s'} sx={{ marginTop: 30, transform: 'translateX(20px)' }}/>
      <StarBits size='65px' color={COLOR_PALETTE._p_purple} delay={'1s'} sx={{ marginTop: -20 }}/>
      <StarBits size='75px' color={COLOR_PALETTE._p_purple} sx={{ marginTop: 30, transform: 'translateX(-20px)' }}/>
    </>
    case 'm': return <>
      <StarBits size='45px' color={COLOR_PALETTE._p_purple} delay={'0.5s'} sx={{ position: 'absolute', marginTop: -15, transform: 'translateX(20px)' }}/>
      <StarBits size='60px' color={COLOR_PALETTE._p_purple} delay={'1s'}   sx={{ position: 'absolute', marginTop: -60 }}/>
      <StarBits size='70px' color={COLOR_PALETTE._p_purple}                sx={{ position: 'absolute', marginTop: -30, transform: 'translateX(-20px)' }}/>
      <StarBits size='85px' color={COLOR_PALETTE._p_purple}                sx={{ position: 'absolute', marginTop: 60, zIndex: 11 }}/>
    </>
    }
  }
  const determinedBadge = (key, bundle='') => {
    switch (key) {
    // rank specific
    case 'tier-1': return <PassBadgeSVG style={{ fill: COLOR_PALETTE._p_green }}/>
    case 'tier-2': return <PassBadgeSVG style={{ fill: COLOR_PALETTE._p_blue }}/>
    case 'tier-3': return <PassBadgeSVG style={{ fill: COLOR_PALETTE._p_red }}/>
    case 'tier-4': return <PassBadgeSVG style={{ fill: COLOR_PALETTE._p_yellow }}/>
    case 'tier-5': return <PassBadgeSVG style={{ fill: COLOR_PALETTE._p_purple }}/>
    case 'tier-6': return <PassBadgeSVG style={{ fill: COLOR_PALETTE.textino || '#ffffff' }}/>
      // bit specific
    case 'bit': return deteremineBitBundleToRender(bundle)

      // ehhh
    default: return <PassBadgeSVG style={{ fill: '#ffffff' }}/> // guest if someone is messing with the string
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

      // bit orders
    case 'bit' : return COLOR_PALETTE._p_purple

      // meh
    default: return '#000'
    }
  }
  const parseStripeAction = (action) => {
    const tokens = action.split('_')
    const subject = tokens?.at?.(0)
    const isAdSupported = tokens?.at?.(1) === 'ads'
    const type = isAdSupported ? tokens?.at?.(2) : tokens?.at?.(1)
    const bundle = subject === 'bit' ? tokens?.at?.(2) : undefined
    return { subject, type, bundle, isAdSupported }
  }
  const detereminedText = (subject, type, bundle, { isAdSupported = false } = {}) => {
    const subjectLabelMap = {
      'tier-1': 'Standard Pass',
      'tier-2': 'Premium Pass',
      'tier-3': 'Pro Pass',
      'tier-4': 'Pro Pass High',
      'tier-5': 'Pro Pass Max',
      'tier-6': 'Pro Pass Beyond',
      bit: 'Bit'
    }
    const subjectUpdated = subjectLabelMap[subject] || (subject?.charAt(0).toUpperCase() + subject?.slice(1))
    const typeUpdated    = type?.charAt(0).toUpperCase()    + type?.slice(1)
    const bundleUpdated  = bundle?.charAt(0).toUpperCase()  + bundle?.slice(1)
    const text = [subjectUpdated, typeUpdated, bundleUpdated]
      .filter(txt => !!txt)
      .join(' ')
    return isAdSupported ? `${text} with Ad Support` : text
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
    const { subject, bundle, isAdSupported, type: rawType } = parseStripeAction(action)
    let type = rawType

    // override for subs as it needs to be expanded
    if (type === 'subs') type = 'subscription'

    const color = detereminedHexColor(subject)
    const badge = determinedBadge(subject, bundle)
    const text  = detereminedText(subject, type, bundle, { isAdSupported })

    return (
      <PostCheckoutWaitingModal accentColor={color} badge={badge} title={text} />
    )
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

    const { subject, bundle, isAdSupported, type: rawType } = parseStripeAction(action)
    let type = rawType

    if (type === 'subs') type = 'subscription'

    const color = detereminedHexColor(subject)
    const badge = determinedBadge(subject, bundle)
    const text  = detereminedText(subject, type, bundle, { isAdSupported })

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
    if (DEBUG_ALWAYS_SHOW_POST_CHECKOUT_MODAL) {
      emitModalPushEvent(waitModalRender(DEBUG_POST_CHECKOUT_ACTION), false)
      return () => emitModalPopAllEvent()
    }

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
