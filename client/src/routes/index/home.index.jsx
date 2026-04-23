// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useRef, useState } from 'react'
import styled, { ThemeContext, css, keyframes } from 'styled-components'
import { useNavigate } from 'react-router-dom'
import * as THREE from 'three'
import MiscIcon from '../../assets/svgs/dots.svg?react'
import ArrowLeftIcon from '../../assets/svgs/arrow-left.svg?react'
import OriginalPosterSVG from '../../assets/svgs/original_poster.svg?react'
import CardModeratorSVG from '../../assets/svgs/shield-solid.svg?react'
import CommunityMasterSVG from '../../assets/svgs/strategy.svg?react'
import TimedOutSVG from '../../assets/svgs/slowdown.svg?react'
import SuspendedSVG from '../../assets/svgs/alert.notify.svg?react'
import NsfwIcon from '../../assets/svgs/nsfw.svg?react'
import SfwIcon from '../../assets/svgs/sfw.svg?react'
import StreamIcon from '../../assets/svgs/signal-stream.svg?react'
import ChatIcon from '../../assets/svgs/comments.svg?react'
import Tier1Icon from '../../assets/svgs/access/t1.svg?react'
import Tier2Icon from '../../assets/svgs/access/t2.svg?react'
import Tier3Icon from '../../assets/svgs/access/t3.svg?react'
import Tier4Icon from '../../assets/svgs/access/t4.svg?react'
import Tier5Icon from '../../assets/svgs/access/t5.svg?react'
import Tier6Icon from '../../assets/svgs/access/t6.svg?react'

import lateNightDesignImg from '../../assets/demo-cards/late-night-design.webp'
import aiForBeginnersImg from '../../assets/demo-cards/ai-for-beginners.webp'
import skyrimChatImg from '../../assets/demo-cards/skyrim-chat.webp'
import nightCodeRadioImg from '../../assets/demo-cards/night-code-radio.webp'
import creatorTownhallImg from '../../assets/demo-cards/creator-townhall.webp'
import beatLabImg from '../../assets/demo-cards/beat-lab.webp'

import {
  PageRoot,
  PageSurface,
  PrimaryButton,
  PublicSiteFooter,
  useHashAnchorNavigation,
  usePublicPageMeta
} from './public-page.shared.jsx'

const vertexShader = `
  varying vec2 vUv;
  void main() {
    gl_Position = vec4(position, 1.0);
    vUv = uv;
  }
`

const fragmentShader = `
  precision highp float;
  uniform vec2 u_resolution;
  uniform float u_time;
  varying vec2 vUv;

  vec3 orb(vec2 uv, vec2 pos, float radius, vec3 color) {
    float dist = length(uv - pos);
    float glow = smoothstep(radius, 0.0, dist);
    glow = pow(glow, 1.5);
    return color * glow;
  }

  float relativeLuminance(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  vec3 keepTextSafe(vec3 color) {
    // Soft-roll the highlights so overlapping orbs stay saturated instead of clipping to white.
    color = 1.0 - exp(-color * 0.92);

    float brightness = relativeLuminance(color);
    if (brightness > 0.48) {
      color *= 0.48 / brightness;
    }

    float peak = max(max(color.r, color.g), color.b);
    if (peak > 0.82) {
      color *= 0.82 / peak;
    }

    return color;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / u_resolution.y;
    float t = u_time * 0.25;

    vec2 p = uv;
    for (float i = 1.0; i < 4.0; i++) {
      vec2 newP = p;
      newP.x += 0.25 / i * sin(i * p.y * 3.0 + t * 1.5) + 0.1 * cos(t);
      newP.y += 0.25 / i * cos(i * p.x * 3.0 + t * 1.2) - 0.1 * sin(t);
      p = newP;
    }

    vec3 finalColor = vec3(0.0);
    finalColor += orb(p, vec2(sin(t * 0.5) * 0.4, cos(t * 0.3) * 0.3), 0.8, vec3(0.2, 0.1, 1.0));
    finalColor += orb(p, vec2(cos(t * 0.6) * 0.5, sin(t * 0.4) * 0.4), 0.7, vec3(0.9, 0.1, 0.5));
    finalColor += orb(p, vec2(sin(t * 0.7 + 2.0) * 0.3, cos(t * 0.8) * 0.5), 0.6, vec3(0.1, 0.9, 0.8));
    finalColor += orb(p, vec2(cos(t * 0.4 + 1.0) * 0.6, sin(t * 0.6 + 3.0) * 0.4), 0.7, vec3(0.9, 0.4, 0.0));
    finalColor += orb(p, vec2(sin(t * 0.9) * 0.5, cos(t * 1.1) * 0.6), 0.5, vec3(0.5, 0.0, 0.9));

    float screenY = gl_FragCoord.y / u_resolution.y;
    float fadeStart = 0.52 + 0.02 * sin(uv.x * 6.0 + t * 0.7);
    float fadeEnd = 0.70 + 0.03 * sin(uv.x * 5.0 + t * 0.9 + 1.2);
    float verticalMask = 1.0 - smoothstep(fadeStart, fadeEnd, screenY);

    finalColor = pow(finalColor, vec3(1.4));
    finalColor *= verticalMask;
    finalColor = keepTextSafe(finalColor);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`

const ENABLE_WEBGL_BACKGROUND = true
const ENABLE_HERO_DEMO_SECTION = true

const narrativeChapters = [
  {
    id: 'creator-returns',
    eyebrow: 'Creator returns',
    value: '80%+',
    heading: 'Back to creators.',
    body: 'Audience time and direct support are meant to flow to creators instead of disappearing into ad inventory.',
    statusUpdate: 'Last updated 2026 - 80%',
    supportNote: 'Over time, as we improve the system, we intend to increase this percentage to maximize creator returns. Our goal is to raise it by 1% year over year until doing so is no longer financially sustainable.',
    chips: ['Watch-Seconds', 'Orbs', 'Tier multipliers'],
    points: [
      'Value ties to real time spent with a creator.',
      'Higher tiers increase creator allocation instead of buying status.'
    ],
    metrics: [
      { label: 'Focus', value: 'Low-to-mid creators' },
      { label: 'Model', value: 'Transparent by design' }
    ],
    glow: 'rgba(255, 57, 149, 0.5)'
  },
  {
    id: 'no-ads',
    eyebrow: 'Platform model',
    value: 'No ads',
    heading: 'No ad auctions shaping the product.',
    body: 'Visibility, layout, and creator value are not built around sponsor pressure or attention extraction.',
    chips: ['No ad network', 'No sponsor weighting', 'No engagement traps'],
    points: [
      'The product is not forced to optimize for interruptions.',
      'Creators are not pushed toward brand-safe sameness to survive.'
    ],
    metrics: [
      { label: 'Priority', value: 'Creator experience' },
      { label: 'Pressure', value: 'Not advertiser-led' }
    ],
    glow: 'rgba(73, 112, 255, 0.52)'
  },
  {
    id: 'one-stack',
    eyebrow: 'Integrated product',
    value: '1 stack',
    heading: 'Streaming, chat, moderation, and economics together.',
    body: 'PubSub is being built so creators do not have to glue together five separate tools just to run a community cleanly.',
    chips: ['Streaming', 'Chat', 'Moderation', 'Creator economics'],
    points: [
      'Production, community, and support systems stay in the same operating surface.',
      'Cleaner tooling means less setup debt and less friction for smaller teams.'
    ],
    metrics: [
      { label: 'Setup', value: 'Less plugin sprawl' },
      { label: 'Experience', value: 'Closer to one system' }
    ],
    glow: 'rgba(18, 218, 188, 0.46)'
  },
  {
    id: 'beta-first',
    eyebrow: 'Release philosophy',
    value: 'Beta first',
    heading: 'Ship cleaner before scale.',
    body: 'The goal is not to inflate numbers early. It is to harden the product, safety systems, and creator experience before opening the floodgates.',
    chips: ['Invite-only calibration', 'Safety hardening', 'Feedback loops'],
    points: [
      'Pressure-test the system under real conditions before broad rollout.',
      'Keep the release cycle honest while the foundation is still being tuned.'
    ],
    metrics: [
      { label: 'Approach', value: 'Integrity over hype' },
      { label: 'Outcome', value: 'Stronger launch surface' }
    ],
    glow: 'rgba(255, 162, 0, 0.46)'
  }
]

const destinationCards = [
  {
    title: 'Product',
    body: 'See how streaming, chat, moderation, and creator economics fit together.',
    to: '/product'
  },
  {
    title: 'Community',
    body: 'Read the mission, creator fit, roadmap, and early-access direction.',
    to: '/community'
  },
  {
    title: 'Pricing',
    body: 'Explore access tiers, creator returns, invite-code sign up, and orb bundles.',
    to: '/pricing'
  },
  {
    title: 'Resources',
    body: 'Review the public structure, legal surface, open-source posture, and contact paths.',
    to: '/resources'
  }
]

const HERO_DEMO_EXPIRATION_WINDOW_MS = 24 * 60 * 60 * 1000
const HERO_DEMO_META_EPOCH = Number(process.env.REACT_APP_META_EPOCH) || 0

const buildHeroDemoExpirationEpoch = hoursFromNow => {
  return (Date.now() - HERO_DEMO_META_EPOCH) + (hoursFromNow * 60 * 60 * 1000)
}

const determineHeroDemoExpirationPercentage = (expirationEpoch, currentDateMs = Date.now()) => {
  if (expirationEpoch === -1) return 99.9999

  const currentTime = currentDateMs - HERO_DEMO_META_EPOCH
  const startValue = expirationEpoch - HERO_DEMO_EXPIRATION_WINDOW_MS
  let percentage = 100 - (((currentTime - startValue) / HERO_DEMO_EXPIRATION_WINDOW_MS) * 100)

  percentage = Math.max(0, Math.min(percentage, 99.9999))

  return percentage
}

const getHeroDemoExpirationColor = percentage => {
  const white = [255, 255, 255]
  const orange = [255, 165, 0]
  const red = [255, 0, 0]

  let color
  if (percentage > 50) {
    color = white
  } else if (percentage > 10) {
    const ratio = (50 - percentage) / 40
    color = white.map((start, idx) => Math.round(start + (ratio * (orange[idx] - start))))
  } else {
    const ratio = (10 - percentage) / 10
    color = orange.map((start, idx) => Math.round(start + (ratio * (red[idx] - start))))
  }

  return `rgb(${color[0]}, ${color[1]}, ${color[2]})`
}

const getHeroDemoCardVisualFilter = ({ isActive, isNeighbor, isOuter }) => {
  if (isActive) return 'brightness(1)'
  if (isNeighbor) return 'brightness(0.8)'
  if (isOuter) return 'brightness(0.4) blur(1.25px)'
  return 'brightness(0.48)'
}

const heroDemoAccessIcons = [
  Tier1Icon,
  Tier2Icon,
  Tier3Icon,
  Tier4Icon,
  Tier5Icon,
  Tier6Icon
]

// eslint-disable-next-line react/prop-types
function HeroDemoExpirationPie({ percentage }) {
  const polarToCartesian = (centerX, centerY, radius, angleInDegrees) => {
    const angleInRadians = (angleInDegrees - 90) * Math.PI / 180

    return {
      x: centerX + (radius * Math.cos(angleInRadians)),
      y: centerY + (radius * Math.sin(angleInRadians))
    }
  }

  const describeArc = (x, y, radius, startAngle, endAngle) => {
    const start = polarToCartesian(x, y, radius, endAngle)
    const end = polarToCartesian(x, y, radius, startAngle)
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1'

    return [
      'M', start.x, start.y,
      'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y,
      'L', x, y,
      'Z'
    ].join(' ')
  }

  return (
    <svg width="18" height="18" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="rgba(255,255,255,0)" />
      <path fill={getHeroDemoExpirationColor(percentage)} d={describeArc(18, 18, 16, 0, (360 * percentage) / 100)} />
    </svg>
  )
}

const heroDemoCards = [
  {
    id: 'late-night-design',
    title: 'play design late night',
    visibility: 'public',
    language: 'english',
    monetization: 'sponsored content',
    expirationEpoch: buildHeroDemoExpirationEpoch(-3),
    accessLevel: 0,
    permissionsLevel: 0,
    safety: 'SFW',
    format: 'chat',
    accent: '#b5c94a',
    accentSoft: 'rgba(83, 93, 29, 0.84)',
    postedBy: 'studio-bolt',
    attributes: { isOriginalPoster: true },
    postedAt: 'today, 12:14 AM',
    description: 'jump in to shaping timers, chat layouts, motion cues, moderation touchpoints, creator prompts, and a longer-running feedback loop with the group while the room stays open for live iteration.',
    cta: 'Closed',
    imageSrc: lateNightDesignImg
  },
  {
    id: 'ai-for-beginners',
    title: 'create ai for beginners',
    visibility: 'followers',
    language: 'spanish',
    monetization: 'pay-per-view',
    expirationEpoch: buildHeroDemoExpirationEpoch(18),
    accessLevel: 1,
    permissionsLevel: 0,
    safety: 'NSFW',
    format: 'stream',
    accent: '#ff4f86',
    accentSoft: 'rgba(102, 22, 54, 0.86)',
    postedBy: 'ana-ramos',
    attributes: { isOriginalPoster: true },
    postedAt: 'today, 6:35 PM',
    orbCost: 360,
    description: 'this is all about random serving tricks, starter prompts, live demos, workflow notes, rough experiments, and practical follow-up ideas that keep stacking as the session keeps moving.',
    cta: 'Unlock',
    imageSrc: aiForBeginnersImg
  },
  {
    id: 'skyrim-chat',
    title: 'chat about skyrim live session',
    visibility: 'unlisted',
    language: 'chinese',
    monetization: 'sponsored content',
    expirationEpoch: buildHeroDemoExpirationEpoch(9),
    accessLevel: 2,
    permissionsLevel: 1,
    safety: 'SFW',
    format: 'chat',
    accent: '#6ec7f2',
    accentSoft: 'rgba(24, 63, 82, 0.86)',
    postedBy: 'modnord',
    attributes: { isOriginalPoster: true, isCardModerator: true },
    postedAt: 'today, 9:08 AM',
    description: 'chill session of building cool stuff, swapping clips, talking through mods, comparing setups, collecting feedback, and letting the conversation drift long enough to pressure-test the scrolling description area.',
    cta: 'Join',
    imageSrc: skyrimChatImg
  },
  {
    id: 'night-code-radio',
    title: 'night code radio dispatch',
    visibility: 'public',
    language: 'english',
    monetization: 'pay-per-view',
    expirationEpoch: buildHeroDemoExpirationEpoch(4),
    accessLevel: 4,
    permissionsLevel: 0,
    safety: 'SFW',
    format: 'stream',
    accent: '#8b5cf6',
    accentSoft: 'rgba(53, 31, 98, 0.84)',
    postedBy: 'night-wave',
    attributes: { isOriginalPoster: true },
    postedAt: 'today, 11:48 PM',
    orbCost: 1000,
    description: 'ship fixes live, walk through decisions, keep the build log open to everyone, narrate the tradeoffs, note the regressions, and leave enough extra copy here to guarantee the card description needs to scroll.',
    cta: 'Unlock',
    imageSrc: nightCodeRadioImg
  },
  {
    id: 'creator-townhall',
    title: 'creator town hall after hours',
    visibility: 'followers',
    language: 'english',
    monetization: 'sponsored content',
    expirationEpoch: buildHeroDemoExpirationEpoch(22),
    accessLevel: 0,
    permissionsLevel: 1,
    safety: 'SFW',
    format: 'chat',
    accent: '#22c55e',
    accentSoft: 'rgba(21, 81, 45, 0.84)',
    postedBy: 'townhall-team',
    attributes: { isOriginalPoster: true, isCardModerator: true },
    postedAt: 'yesterday, 8:20 PM',
    description: 'planning creator tooling, community roles, support models, moderation responsibilities, access rules, onboarding flow, and a wider set of notes in one place so the fixed description window has to overflow.',
    cta: 'Join',
    imageSrc: creatorTownhallImg
  },
  {
    id: 'beat-lab',
    title: 'live beat lab warmup',
    visibility: 'public',
    language: 'english',
    monetization: 'pay-per-view',
    expirationEpoch: buildHeroDemoExpirationEpoch(13),
    accessLevel: 3,
    permissionsLevel: 0,
    safety: 'NSFW',
    format: 'stream',
    accent: '#fb923c',
    accentSoft: 'rgba(101, 46, 16, 0.84)',
    postedBy: 'beat-lab',
    attributes: { isOriginalPoster: true },
    postedAt: 'today, 4:42 PM',
    orbCost: 100,
    description: 'drop into the room, hear rough cuts, watch arrangement ideas take shape, react to mix changes, compare alternate versions, and sit with a deliberately longer description that should now animate on hover.',
    cta: 'Unlock',
    imageSrc: beatLabImg
  }
]

const heroDemoLiveStreamCardIds = new Set(
  heroDemoCards
    .filter(card => card.format === 'stream')
    .filter((_, streamIndex) => streamIndex % 2 === 0)
    .map(card => card.id)
)

const HERO_DEMO_AUTOPLAY_INTERVAL_MS = 6000
const HERO_DEMO_SLIDE_DURATION_MS = 520
const HERO_DEMO_CARD_WIDTH_PX = 276
const HERO_DEMO_CARD_FLIP_DURATION_MS = 620
const HERO_DEMO_TRACK_START_INDEX = 2
const WEBGL_MAX_PIXEL_RATIO = 1.35
const WEBGL_ANIMATION_SPEED = 0.25
const WEBGL_FRAME_INTERVAL_MS = 1000 / 30

const ShaderLayer = styled.div`
  position: absolute;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    inset: auto 0 0 0;
    height: min(52vh, 720px);
    background: linear-gradient(to bottom, rgba(0, 0, 0, 0), #000 82%);
    pointer-events: none;
  }

  canvas {
    filter: blur(10px) saturate(1.08);
    transform: scale(1.02);
    transform-origin: center center;
  }
`

const HomeRoot = styled(PageRoot)`
  position: relative;
`

const HomeSurface = styled(PageSurface)`
  position: relative;
  z-index: 1;
`

const HeroSection = styled.section`
  min-height: 70dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 64px 0 18vh;

  @media (max-width: 980px) {
    min-height: 70dvh;
    padding: 40px 0 8vh;
  }
`

const HeroInner = styled.div`
  width: min(860px, 100%);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 18px;
`

const HeroMediaSlot = styled.div`
  width: 100vw;
  max-width: 100vw;
  min-height: 324px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: -40px;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0;
  box-sizing: border-box;

  @media (max-width: 980px) {
    min-height: 248px;
    margin-top: -24px;
    padding: 0;
  }
`

const HeroDemoRail = styled.div`
  position: relative;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
`

const HeroDemoCarousel = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  gap: clamp(10px, 2.5vw, 24px);
`

const HeroDemoCardViewport = styled.div`
  position: relative;
  width: 100%;
  min-width: 0;
  overflow: visible;
`

const HeroDemoCardTrack = styled.div`
  display: flex;
  align-items: stretch;
  gap: 14px;
  transform: translate3d(${({ $offsetPx }) => `${$offsetPx}px`}, 0, 0);
  transition: ${({ $withTransition }) => ($withTransition ? `transform ${HERO_DEMO_SLIDE_DURATION_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)` : 'none')};
  will-change: transform;
`

const HeroDemoCardShell = styled.div`
  position: relative;
  flex: 0 0 auto;
  width: min(${HERO_DEMO_CARD_WIDTH_PX}px, calc(100vw - 32px));
  min-width: min(${HERO_DEMO_CARD_WIDTH_PX}px, calc(100vw - 32px));
  max-width: 100%;
  opacity: ${({ $isFar }) => ($isFar ? 0 : 1)};
  transform: translateX(${({ $offsetX = 0 }) => `${$offsetX}px`}) scale(${({ $isActive, $isNeighbor, $isOuter }) => ($isActive ? 1 : ($isNeighbor ? 0.91 : ($isOuter ? 0.86 : 0.84)))});
  transition: transform 300ms ease, opacity 300ms ease;
  pointer-events: ${({ $isFar }) => ($isFar ? 'none' : 'auto')};

  @media (max-width: 700px) {
    opacity: ${({ $isActive, $isNeighbor }) => (($isActive || $isNeighbor) ? 1 : 0)};
    transform: translateX(${({ $offsetX = 0 }) => `${$offsetX}px`}) scale(${({ $isActive, $isNeighbor }) => ($isActive ? 1 : ($isNeighbor ? 0.91 : 0.88))});
  }
`

const HeroDemoDots = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 10px;
`

const heroDemoDotFill = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`

const HeroDemoDotButton = styled.button`
  appearance: none;
  position: relative;
  width: ${({ $active }) => ($active ? '30px' : '8px')};
  height: ${({ $active }) => ($active ? '8px' : '8px')};
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  padding: 0;
  cursor: pointer;
  overflow: hidden;
  transition: width 220ms ease, background-color 220ms ease;
`

const HeroDemoDotProgress = styled.span`
  position: absolute;
  inset: 0;
  transform-origin: left center;
  transform: scaleX(${({ $active }) => ($active ? 1 : 0)});
  background: rgba(255, 255, 255, 0.86);
  opacity: ${({ $active }) => ($active ? 1 : 0)};
  transition: opacity 140ms ease;
  animation: ${({ $active, $paused }) => ($active && !$paused ? css`${heroDemoDotFill} var(--hero-dot-duration) linear forwards` : 'none')};
`

const HeroDemoCard = styled.div`
  position: relative;
  width: 100%;
  min-width: 100%;
  aspect-ratio: 7 / 10;
  perspective: 1200px;
  border-radius: 23px;
  transform: scale(1);
  transform-origin: center center;
`

const HeroDemoCardFlip = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  overflow: hidden;
  transform-style: preserve-3d;
  -webkit-transform-style: preserve-3d;
  transition: transform ${({ $withTransition }) => ($withTransition ? `${HERO_DEMO_CARD_FLIP_DURATION_MS / 2}ms cubic-bezier(0.22, 0.84, 0.24, 1)` : 'none')};
  will-change: transform;
  transform: rotateY(${({ $rotationY = 0 }) => `${$rotationY}deg`});
`

const HeroDemoCardFaceFront = styled.div`
  position: absolute;
  inset: 0;
  border: 1px solid transparent;
  border-radius: inherit;
  background:
    linear-gradient(180deg, rgba(28, 28, 31, 0.98), rgba(8, 8, 10, 0.99)) padding-box,
    linear-gradient(180deg, ${({ $accent }) => `${$accent}de`} 0%, ${({ $accent }) => `${$accent}b8`} 56%, ${({ $accent }) => `${$accent}86`} 100%) border-box;
  overflow: hidden;
  filter: ${({ $visualFilter }) => $visualFilter};
  opacity: ${({ $showFace }) => ($showFace ? 1 : 0)};
  visibility: ${({ $showFace }) => ($showFace ? 'visible' : 'hidden')};
  pointer-events: ${({ $showFace }) => ($showFace ? 'auto' : 'none')};
  transition: filter 280ms ease;
`

const HeroDemoCardFaceBack = styled.div`
  position: absolute;
  inset: 0;
  padding: 16px 16px 10px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  color: rgba(255, 255, 255, 0.86);
  text-align: left;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: inherit;
  filter: ${({ $visualFilter }) => $visualFilter};
  opacity: ${({ $showFace }) => ($showFace ? 1 : 0)};
  visibility: ${({ $showFace }) => ($showFace ? 'visible' : 'hidden')};
  pointer-events: ${({ $showFace }) => ($showFace ? 'auto' : 'none')};
  background: linear-gradient(180deg, rgba(24, 24, 28, 0.98), rgba(16, 16, 20, 0.98));
  transition: filter 280ms ease;
`

const HeroDemoOrbBadge = styled.div`
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  background: rgba(8, 8, 10, 0.9);
  color: rgba(255, 255, 255, 0.94);
  font-size: 13px;
  font-weight: 560;
  border-radius: 999px;

  span {
    color: rgba(255, 255, 255, 0.56);
    font-size: 12px;
  }
`

const heroDemoLiveDotPulse = keyframes`
  0% {
    opacity: 1;
    transform: scale(1);
  }
  45% {
    opacity: 0.48;
    transform: scale(0.9);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
`

const HeroDemoLiveBadge = styled.div`
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 11px;
  border-radius: 999px;
  background: rgba(8, 8, 10, 0.9);
  color: rgba(255, 255, 255, 0.95);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.05em;
  text-transform: uppercase;
`

const HeroDemoLiveDot = styled.span`
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #ff3b3b;
  box-shadow: 0 0 10px rgba(255, 59, 59, 0.55);
  animation: ${heroDemoLiveDotPulse} 1.45s ease-in-out infinite;
`

const HeroDemoVisual = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 22%, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0) 52%),
    linear-gradient(180deg, rgba(26, 26, 28, 0.98), ${({ $accentSoft }) => $accentSoft} 115%);
  display: flex;
  align-items: center;
  justify-content: center;

  &::after {
    content: '';
    position: absolute;
    inset: auto 0 0 0;
    height: 54%;
    background: linear-gradient(180deg, rgba(9, 9, 11, 0) 0%, rgba(9, 9, 11, 0.72) 62%, rgba(9, 9, 11, 0.98) 100%);
  }
`

const HeroDemoVisualImage = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(0.85);
`

const HeroDemoVisualNoise = styled.div`
  position: absolute;
  inset: auto 18px 26px 18px;
  height: 44px;
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.045), rgba(255, 255, 255, 0.015)),
    repeating-linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.05) 0,
      rgba(255, 255, 255, 0.05) 1px,
      rgba(0, 0, 0, 0) 1px,
      rgba(0, 0, 0, 0) 11px
    );
  opacity: 0.18;
  filter: blur(0.2px);
`

const HeroDemoEmptyState = styled.div`
  position: relative;
  z-index: 2;
  margin-top: -26px;
  color: rgba(255, 255, 255, 0.1);
  font-size: 22px;
  font-weight: 520;
  letter-spacing: -0.03em;
`

const HeroDemoContent = styled.div`
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 8px;
  box-sizing: border-box;
`

const HeroDemoTitle = styled.div`
  min-width: 0;
  color: #fff;
  font-size: 19px;
  font-weight: 300;
  line-height: 1.04;
  letter-spacing: -0.03em;
  text-align: left;
  overflow: hidden;
  overflow-wrap: anywhere;
`

const HeroDemoTextWrap = styled.div`
  position: relative;
  min-width: 0;
  padding: 0 4px 4px;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(5, 5, 7, 0) 0%, rgba(5, 5, 7, 0.2) 40%, rgba(5, 5, 7, 0.48) 58%, rgba(5, 5, 7, 0.78) 100%);
    pointer-events: none;
    z-index: 0;
  }

  > * {
    position: relative;
    z-index: 1;
  }
`

const HeroDemoTagRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  min-height: 24px;
  width: 100%;
  min-width: 0;
`

const HeroDemoTag = styled.div`
  flex: 0 1 auto;
  color: rgba(255, 255, 255, 0.58);
  font-size: 10px;
  line-height: 1.1;
  text-transform: lowercase;
  white-space: nowrap;
`

const HeroDemoSignalRow = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 2px;
`

const HeroDemoSignal = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
`

const HeroDemoSignalIcon = styled.div`
  color: ${({ $color }) => $color};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${({ $width = 18 }) => `${$width}px`};
  height: ${({ $height = 18 }) => `${$height}px`};

  svg {
    width: ${({ $iconSize = 18 }) => `${$iconSize}px`};
    height: ${({ $iconSize = 18 }) => `${$iconSize}px`};
    fill: currentColor;
    transform: scale(${({ $scale = 1 }) => $scale});
    transform-origin: center center;
  }
`

const HeroDemoAccessIcon = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;

  svg {
    width: 16px;
    height: 16px;
    fill: initial;
    transform: none;
  }
`

const HeroDemoAccessPlus = styled.span`
  color: #ffffffa0;
  font-size: 11px;
  font-weight: 650;
  line-height: 1;
  transform: translateY(-0.5px);
`

const HeroDemoSignalLabel = styled.div`
  color: ${({ $color }) => $color || 'rgba(255, 255, 255, 0.32)'};
  font-size: 10px;
  font-weight: 560;
  line-height: 1.05;
  text-align: center;
  text-transform: lowercase;
`

const HeroDemoInfoPanel = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 12px 12px 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0 0 15px 15px;
  background: rgba(20, 20, 24, 0.54);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.24);
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: -46px;
    right: -36px;
    width: 190px;
    height: 170px;
    background: radial-gradient(circle at 100% 0%, ${({ $accent }) => `${$accent}20`} 0%, ${({ $accent }) => `${$accent}00`} 74%);
    pointer-events: none;
    z-index: 0;
  }

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    border: 1px solid transparent;
    background: radial-gradient(circle at 100% 0%, ${({ $accent }) => `${$accent}5c`} 0%, ${({ $accent }) => `${$accent}00`} 58%) border-box;
    -webkit-mask:
      linear-gradient(#fff 0 0) padding-box,
      linear-gradient(#fff 0 0);
    mask:
      linear-gradient(#fff 0 0) padding-box,
      linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
    z-index: 0;
  }

  > * {
    position: relative;
    z-index: 1;
  }
`

const HeroDemoFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: auto;
  padding: 5px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
`

const HeroDemoBackFooter = styled(HeroDemoFooter)`
  justify-content: flex-start;
`

const HeroDemoBackBody = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
`

const HeroDemoBackCreatorRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
`

const HeroDemoBackCreatorAvatar = styled.img`
  width: 48px;
  height: 48px;
  flex: 0 0 auto;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  object-fit: cover;
`

const HeroDemoBackCreatorInfo = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
`

const HeroDemoBackCreatorName = styled.div`
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.15;
  overflow-wrap: anywhere;
`

const HeroDemoBackBadgeRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
`

const HeroDemoBackBadge = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
  border-bottom: 1px solid ${({ theme }) => theme.ashBay};
  background: rgba(0, 0, 0, 0);
  color: ${({ $iconColor, theme }) => $iconColor || theme.textino};

  svg {
    max-width: 13px;
    max-height: 13px;
    fill: currentColor;
  }
`

const HeroDemoBackSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
`

const HeroDemoBackSectionLabel = styled.div`
  color: rgba(255, 255, 255, 0.48);
  font-size: 10px;
  line-height: 1.1;
  letter-spacing: 0.04em;
`

const HeroDemoBackDescription = styled.div`
  min-width: 0;
  color: rgba(255, 255, 255, 0.66);
  font-size: 12px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`

const HeroDemoFooterLabel = styled.button`
  appearance: none;
  flex: 1;
  padding: 9px 13px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(255, 255, 255, 0.9);
  font-size: 12px;
  font-weight: 520;
  text-align: center;
  cursor: pointer;
  transition:
    background-color 160ms ease,
    color 160ms ease;

  &:hover {
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
  }
`

const HeroDemoBackFooterLabel = styled(HeroDemoFooterLabel)`
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  text-align: left;

  svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
    flex: 0 0 auto;
    transform: rotate(180deg);
  }
`

const HeroDemoFrontFlipButton = styled(HeroDemoFooterLabel)`
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 12px;

  svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
    flex: 0 0 auto;
  }
`

const HeroDemoFooterMenu = styled.button`
  appearance: none;
  padding: 9px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: rgba(255, 255, 255, 0.8);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background-color 160ms ease,
    color 160ms ease;

  &:hover {
    background: rgba(255, 255, 255, 0.06);
    color: #ffffff;
  }

  svg {
    width: 18px;
    height: 18px;
    fill: currentColor;
  }
`

const HeroEyebrow = styled.div`
  margin-top: 40px;
  color: rgba(255, 255, 255, 0.58);
  font-size: 13px;
  font-weight: 560;
  letter-spacing: -0.01em;
`

const HeroTitle = styled.h1`
  margin: 0;
  max-width: 600px;
  color: #fff;
  font-size: clamp(60px, 10vw, 72px) !important;
  font-weight: 200;
  line-height: 0.9;
  word-break: normal;
`

const HeroLead = styled.p`
  margin: 0;
  max-width: 610px;
  color: rgba(255, 255, 255, 0.66);
  font-size: clamp(17px, 2vw, 22px);
  line-height: 1.55;
`

const HeroCtaRow = styled.div`
  display: flex;
  justify-content: center;
  margin-top: 8px;
`

const HeroNote = styled.p`
  margin: 0;
  max-width: 420px;
  color: rgba(255, 255, 255, 0.42);
  font-size: 13px;
  line-height: 1.55;
`

const StorySequence = styled.div`
  display: flex;
  flex-direction: column;
  margin-top: 6vh;

  @media (max-width: 980px) {
    margin-top: 18px;
    gap: 22px;
  }
`

const StoryTrack = styled.section`
  position: relative;
  min-height: ${({ $enhanced }) => ($enhanced ? '165svh' : 'auto')};

  margin: 20px 0;

  @media (max-width: 980px) {
    min-height: auto;
  }
`

const StorySticky = styled.div`
  position: ${({ $enhanced }) => ($enhanced ? 'sticky' : 'static')};
  top: ${({ $enhanced }) => ($enhanced ? 'calc(86px + env(safe-area-inset-top, 0px))' : 'auto')};
  min-height: ${({ $enhanced }) => ($enhanced ? 'calc(100dvh - 108px)' : 'auto')};
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 420px);
  gap: 42px;
  align-items: center;

  @media (max-width: 980px) {
    position: static;
    min-height: auto;
    grid-template-columns: 1fr;
    gap: 20px;
    margin-bottom: 40px;
    padding: 0 0 10px;
  }
`

const ChapterValueBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: opacity 420ms ease, transform 520ms ease;
  opacity: ${({ $active, $enhanced }) => ($enhanced ? ($active ? 1 : 0.34) : 1)};
  transform: ${({ $active, $enhanced }) => ($enhanced ? ($active ? 'translateY(0)' : 'translateY(28px) scale(0.98)') : 'none')};
`

const ChapterEyebrow = styled.div`
  color: rgba(255, 255, 255, 0.44);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`

const ChapterValue = styled.div`
  color: #fff;
  font-size: clamp(72px, 13vw, 184px);
  font-weight: 680;
  line-height: 0.88;
  letter-spacing: -0.08em;
`

const ChapterValueMark = styled.sup`
  margin-left: 4px;
  font-size: 0.28em;
  font-weight: 600;
  line-height: 1;
  vertical-align: top;
`

const ChapterLead = styled.div`
  max-width: 420px;
  color: rgba(255, 255, 255, 0.62);
  font-size: 18px;
  line-height: 1.5;
`

const ChapterSupport = styled.div`
  position: relative;
  padding: 28px;
  border-radius: 30px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(10, 10, 12, 0.68);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(24px) saturate(140%);
  -webkit-backdrop-filter: blur(24px) saturate(140%);
  overflow: hidden;
  transition: opacity 420ms ease, transform 520ms ease;
  opacity: ${({ $active, $enhanced }) => ($enhanced ? ($active ? 1 : 0.22) : 1)};
  transform: ${({ $active, $enhanced }) => ($enhanced ? ($active ? 'translateY(0)' : 'translateY(32px) scale(0.97)') : 'none')};

  ${({ $glow }) => $glow && css`
    &::before {
      content: '';
      position: absolute;
      inset: auto -10% -18% auto;
      width: 280px;
      height: 280px;
      border-radius: 999px;
      background: radial-gradient(circle, ${$glow} 0%, rgba(0, 0, 0, 0) 70%);
      pointer-events: none;
      filter: blur(8px);
    }
  `}
`

const SupportHeading = styled.h2`
  position: relative;
  margin: 0 0 10px;
  color: #fff;
  font-size: clamp(28px, 4vw, 40px);
  line-height: 0.98;
  letter-spacing: -0.05em;
  font-weight: 540;
  z-index: 1;
`

const SupportBody = styled.p`
  position: relative;
  margin: 0;
  color: rgba(255, 255, 255, 0.68);
  font-size: 16px;
  line-height: 1.65;
  z-index: 1;
`

const SupportStatus = styled.p`
  position: relative;
  margin: 10px 0 0;
  color: rgba(255, 255, 255, 0.48);
  font-size: 13px;
  line-height: 1.5;
  z-index: 1;
`

const SupportNote = styled.p`
  position: relative;
  margin: 14px 0 0;
  color: rgba(255, 255, 255, 0.54);
  font-size: 13px;
  line-height: 1.6;
  z-index: 1;
`

const SupportChipRow = styled.div`
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
  z-index: 1;
`

const SupportChip = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 7px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.78);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
`

const SupportPointList = styled.ul`
  position: relative;
  margin: 18px 0 0;
  padding-left: 18px;
  display: grid;
  gap: 10px;
  color: rgba(255, 255, 255, 0.72);
  line-height: 1.55;
  z-index: 1;
`

const SupportMetricGrid = styled.div`
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 22px;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`

const SupportMetric = styled.div`
  padding: 14px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.05);
`

const SupportMetricLabel = styled.div`
  color: rgba(255, 255, 255, 0.44);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`

const SupportMetricValue = styled.div`
  margin-top: 6px;
  color: #fff;
  font-size: 15px;
  font-weight: 560;
  line-height: 1.35;
`

const ExploreSection = styled.section`
  padding: 6vh 0 0;
`

const ExploreHeader = styled.div`
  max-width: 620px;
  margin-bottom: 24px;
`

const ExploreEyebrow = styled.div`
  color: rgba(255, 255, 255, 0.46);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`

const ExploreTitle = styled.h2`
  margin: 10px 0 0;
  color: #fff;
  font-size: clamp(28px, 4vw, 44px);
  line-height: 0.98;
  letter-spacing: -0.05em;
  font-weight: 540;
`

const ExploreGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;

  @media (max-width: 820px) {
    grid-template-columns: 1fr;
  }
`

const ExploreCard = styled.button`
  width: 100%;
  text-align: left;
  padding: 26px 24px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 28px;
  background: rgba(10, 10, 12, 0.64);
  color: #fff;
  cursor: pointer;
  transition: transform 0.22s ease, border-color 0.22s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: rgba(255, 255, 255, 0.18);
  }
`

const ExploreCardTitle = styled.div`
  font-size: 26px;
  font-weight: 540;
  line-height: 1;
  letter-spacing: -0.05em;
`

const ExploreCardBody = styled.div`
  margin-top: 10px;
  max-width: 420px;
  color: rgba(255, 255, 255, 0.64);
  font-size: 15px;
  line-height: 1.6;
`

function attachMediaListener(mediaQueryList, handler) {
  if (mediaQueryList.addEventListener) {
    mediaQueryList.addEventListener('change', handler)
    return () => mediaQueryList.removeEventListener('change', handler)
  }

  mediaQueryList.addListener(handler)
  return () => mediaQueryList.removeListener(handler)
}

export default function HomePage() {
  const navigate = useNavigate()
  const theme = useContext(ThemeContext)
  const shaderRef = useRef(null)
  const chapterRefs = useRef([])
  const [heroDemoFlippedCards, setHeroDemoFlippedCards] = useState({})
  const [heroDemoFlipRotations, setHeroDemoFlipRotations] = useState({})
  const [heroDemoFlipTransitionCards, setHeroDemoFlipTransitionCards] = useState({})
  const [heroDemoNow, setHeroDemoNow] = useState(() => Date.now())
  const [activeHeroDemoIndex, setActiveHeroDemoIndex] = useState(0)
  const [isHeroDemoPaused, setIsHeroDemoPaused] = useState(false)
  const [heroTrackIndex, setHeroTrackIndex] = useState(HERO_DEMO_TRACK_START_INDEX)
  const [heroTrackDirection, setHeroTrackDirection] = useState(1)
  const [heroTrackWithTransition, setHeroTrackWithTransition] = useState(true)
  const [heroCardWidth, setHeroCardWidth] = useState(286)
  const [heroCardGap, setHeroCardGap] = useState(14)
  const [heroViewportWidth, setHeroViewportWidth] = useState(920)
  const [isEnhanced, setIsEnhanced] = useState(false)
  const [activeChapterId, setActiveChapterId] = useState(narrativeChapters[0].id)
  const heroTrackLockRef = useRef(false)
  const heroTrackViewportRef = useRef(null)
  const heroDemoFlipAnimationRefs = useRef({})
  const heroDemoPendingTrackActionTimeoutRef = useRef(0)

  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: Stream, chat, and build communities without platform rot.',
    description: 'PubSub: Stream, chat, and build communities without platform rot.'
  })

  useEffect(() => {
    if (!ENABLE_WEBGL_BACKGROUND) return undefined

    const container = shaderRef.current
    if (!container) return undefined

    const camera = new THREE.Camera()
    camera.position.z = 1

    const scene = new THREE.Scene()
    const geometry = new THREE.PlaneGeometry(2, 2)
    const uniforms = {
      u_time: { value: 1.0 },
      u_resolution: { value: new THREE.Vector2() }
    }

    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
    scene.add(new THREE.Mesh(geometry, material))

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, WEBGL_MAX_PIXEL_RATIO))
    renderer.domElement.style.pointerEvents = 'none'
    container.appendChild(renderer.domElement)

    let frameId = 0
    let lastFrameTime = 0
    let accumulatedFrameTime = 0
    const timeSeed = Math.random() * 1000
    let currentTime = timeSeed

    const renderFrame = (timeValue = currentTime) => {
      currentTime = timeValue
      uniforms.u_time.value = timeValue
      renderer.render(scene, camera)
    }

    const onResize = () => {
      renderer.setSize(window.innerWidth, 1500)
      uniforms.u_resolution.value.set(renderer.domElement.width, renderer.domElement.height)
      renderFrame()
    }

    const animate = timestamp => {
      if (!lastFrameTime) {
        lastFrameTime = timestamp
      }

      const deltaMs = Math.min(80, timestamp - lastFrameTime)
      lastFrameTime = timestamp
      accumulatedFrameTime += deltaMs

      if (accumulatedFrameTime >= WEBGL_FRAME_INTERVAL_MS) {
        currentTime += (accumulatedFrameTime / 1000) * WEBGL_ANIMATION_SPEED
        accumulatedFrameTime = 0
        renderFrame()
      }

      frameId = window.requestAnimationFrame(animate)
    }

    const stopAnimation = () => {
      if (!frameId) return
      window.cancelAnimationFrame(frameId)
      frameId = 0
    }

    const startAnimation = () => {
      if (frameId) return
      lastFrameTime = 0
      accumulatedFrameTime = 0
      frameId = window.requestAnimationFrame(animate)
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopAnimation()
        return
      }

      startAnimation()
    }

    renderFrame(timeSeed)
    onResize()
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisibilityChange)
    startAnimation()

    return () => {
      stopAnimation()
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      renderer.dispose()
      geometry.dispose()
      material.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setHeroDemoNow(Date.now())
    }, 60000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const compactWidthQuery = window.matchMedia('(max-width: 980px)')

    const update = () => {
      setIsEnhanced(!(reducedMotionQuery.matches || compactWidthQuery.matches))
    }

    update()

    const removeReduced = attachMediaListener(reducedMotionQuery, update)
    const removeCompact = attachMediaListener(compactWidthQuery, update)

    return () => {
      removeReduced()
      removeCompact()
    }
  }, [])

  useEffect(() => {
    if (!isEnhanced) {
      setActiveChapterId(narrativeChapters[0].id)
      return undefined
    }

    const thresholds = [0.15, 0.25, 0.4, 0.55, 0.7, 0.85]
    const observer = new IntersectionObserver(entries => {
      const visibleEntries = entries
        .filter(entry => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)

      if (visibleEntries[0]?.target?.id) {
        setActiveChapterId(visibleEntries[0].target.id)
      }
    }, {
      root: null,
      threshold: thresholds
    })

    chapterRefs.current.forEach(element => {
      if (element) observer.observe(element)
    })

    return () => observer.disconnect()
  }, [isEnhanced])

  useEffect(() => {
    if (!ENABLE_HERO_DEMO_SECTION || isHeroDemoPaused) return undefined

    const timeout = window.setTimeout(() => {
      if (heroTrackLockRef.current) return
      const heroTrackEndIndex = heroDemoCards.length + 1
      const nextTrackDirection = heroTrackIndex >= heroTrackEndIndex
        ? -1
        : (heroTrackIndex <= HERO_DEMO_TRACK_START_INDEX ? 1 : heroTrackDirection)

      heroTrackLockRef.current = true
      runAfterFocusedHeroCardFacesFront(() => {
        setHeroTrackDirection(nextTrackDirection)
        setHeroTrackWithTransition(true)
        setHeroTrackIndex(current => current + nextTrackDirection)
      })
    }, HERO_DEMO_AUTOPLAY_INTERVAL_MS)

    return () => window.clearTimeout(timeout)
  }, [activeHeroDemoIndex, heroTrackDirection, heroTrackIndex, heroDemoFlippedCards, isHeroDemoPaused])

  useEffect(() => {
    if (!ENABLE_HERO_DEMO_SECTION) return undefined
    const viewport = heroTrackViewportRef.current
    if (!viewport) return undefined

    const measure = () => {
      const firstCard = viewport.querySelector('[data-hero-demo-card-shell="true"]')
      if (!firstCard) return
      setHeroViewportWidth(viewport.getBoundingClientRect().width)
      const measuredWidth = firstCard.offsetWidth
      if (measuredWidth > 0) {
        setHeroCardWidth(measuredWidth)
      }
      const computedStyles = window.getComputedStyle(viewport.querySelector('[data-hero-demo-card-track="true"]'))
      const parsedGap = Number.parseFloat(computedStyles.columnGap || computedStyles.gap || '14')
      if (!Number.isNaN(parsedGap)) {
        setHeroCardGap(parsedGap)
      }
    }

    measure()
    const resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(viewport)
    window.addEventListener('resize', measure)

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  const selectHeroCard = index => {
    runAfterFocusedHeroCardFacesFront(() => {
      const nextTrackDirection = index <= 0
        ? 1
        : (index >= heroDemoCards.length - 1
          ? -1
          : (index > activeHeroDemoIndex ? 1 : (index < activeHeroDemoIndex ? -1 : heroTrackDirection)))

      heroTrackLockRef.current = false
      setHeroTrackDirection(nextTrackDirection)
      setHeroTrackWithTransition(false)
      setHeroTrackIndex(index + HERO_DEMO_TRACK_START_INDEX)
      setActiveHeroDemoIndex(index)
    })
  }

  const clearHeroDemoCardFlipAnimation = cardKey => {
    const animationRefs = heroDemoFlipAnimationRefs.current[cardKey]
    if (!animationRefs) return

    if (animationRefs.midTimeoutId) {
      window.clearTimeout(animationRefs.midTimeoutId)
    }
    if (animationRefs.completeTimeoutId) {
      window.clearTimeout(animationRefs.completeTimeoutId)
    }
    if (animationRefs.jumpRafId) {
      window.cancelAnimationFrame(animationRefs.jumpRafId)
    }
    if (animationRefs.settleRafId) {
      window.cancelAnimationFrame(animationRefs.settleRafId)
    }

    delete heroDemoFlipAnimationRefs.current[cardKey]
  }

  const clearHeroDemoPendingTrackAction = () => {
    if (!heroDemoPendingTrackActionTimeoutRef.current) return

    window.clearTimeout(heroDemoPendingTrackActionTimeoutRef.current)
    heroDemoPendingTrackActionTimeoutRef.current = 0
  }

  const toggleHeroDemoCardFlip = cardKey => {
    if (heroDemoFlipAnimationRefs.current[cardKey]) return

    const flipDurationHalfMs = Math.floor(HERO_DEMO_CARD_FLIP_DURATION_MS / 2)
    const isShowingBackFace = Boolean(heroDemoFlippedCards[cardKey])
    const nextShowsBackFace = !isShowingBackFace
    const exitRotation = nextShowsBackFace ? -90 : 90
    const enterRotation = nextShowsBackFace ? 90 : -90
    const animationRefs = {}

    setHeroDemoFlipTransitionCards(current => ({
      ...current,
      [cardKey]: true
    }))
    setHeroDemoFlipRotations(current => ({
      ...current,
      [cardKey]: exitRotation
    }))

    animationRefs.midTimeoutId = window.setTimeout(() => {
      setHeroDemoFlipTransitionCards(current => ({
        ...current,
        [cardKey]: false
      }))
      setHeroDemoFlippedCards(current => ({
        ...current,
        [cardKey]: nextShowsBackFace
      }))
      setHeroDemoFlipRotations(current => ({
        ...current,
        [cardKey]: enterRotation
      }))

      animationRefs.jumpRafId = window.requestAnimationFrame(() => {
        animationRefs.settleRafId = window.requestAnimationFrame(() => {
          setHeroDemoFlipTransitionCards(current => ({
            ...current,
            [cardKey]: true
          }))
          setHeroDemoFlipRotations(current => ({
            ...current,
            [cardKey]: 0
          }))

          animationRefs.completeTimeoutId = window.setTimeout(() => {
            delete heroDemoFlipAnimationRefs.current[cardKey]
          }, flipDurationHalfMs)
        })
      })
    }, flipDurationHalfMs)

    heroDemoFlipAnimationRefs.current[cardKey] = animationRefs
  }

  const runAfterFocusedHeroCardFacesFront = onComplete => {
    const focusedCard = heroDemoCards[activeHeroDemoIndex]
    const focusedCardKey = focusedCard ? `${focusedCard.id}-${heroTrackIndex}` : null

    if (!focusedCardKey || !heroDemoFlippedCards[focusedCardKey]) {
      onComplete()
      return
    }

    toggleHeroDemoCardFlip(focusedCardKey)
    clearHeroDemoPendingTrackAction()
    heroDemoPendingTrackActionTimeoutRef.current = window.setTimeout(() => {
      heroDemoPendingTrackActionTimeoutRef.current = 0
      onComplete()
    }, HERO_DEMO_CARD_FLIP_DURATION_MS)
  }

  useEffect(() => {
    return () => {
      clearHeroDemoPendingTrackAction()
      Object.keys(heroDemoFlipAnimationRefs.current).forEach(cardKey => {
        clearHeroDemoCardFlipAnimation(cardKey)
      })
    }
  }, [])

  const heroLoopCards = [
    heroDemoCards[heroDemoCards.length - 2],
    heroDemoCards[heroDemoCards.length - 1],
    ...heroDemoCards,
    heroDemoCards[0],
    heroDemoCards[1]
  ]
  const stepSize = heroCardWidth + heroCardGap
  const heroTrackOffset = ((heroViewportWidth - heroCardWidth) / 2) - (heroTrackIndex * stepSize)

  const handleHeroTrackTransitionEnd = () => {
    if (!heroTrackWithTransition) return
    setActiveHeroDemoIndex(heroTrackIndex - HERO_DEMO_TRACK_START_INDEX)
    heroTrackLockRef.current = false
  }

  const renderHeroDemoCard = (card, renderIndex) => {
    const trackDistance = Math.abs(renderIndex - heroTrackIndex)
    const isActive = trackDistance === 0
    const isNeighbor = trackDistance === 1
    const isOuter = trackDistance === 2
    const isFar = trackDistance > 2
    const outerOffsetX = isOuter
      ? (renderIndex < heroTrackIndex ? 10 : -10)
      : 0
    const cardKey = `${card.id}-${renderIndex}`
    const SafetyAsset = card.safety === 'NSFW' ? NsfwIcon : SfwIcon
    const FormatAsset = card.format === 'stream' ? StreamIcon : ChatIcon
    const AccessAsset = heroDemoAccessIcons[card.accessLevel] || heroDemoAccessIcons[0]
    const safetyColor = card.safety === 'NSFW' ? '#ef4444' : '#9fe870'
    const expirationPercentage = determineHeroDemoExpirationPercentage(card.expirationEpoch, heroDemoNow)
    const expirationLabel = expirationPercentage === 0 ? 'expired' : 'expires'
    const creatorBadgeDescriptors = [
      ...(card.permissionsLevel > 0
        ? [{ key: 'community-master', label: 'Community Master', Icon: CommunityMasterSVG, color: theme.textino }]
        : []),
      ...(card.permissionsLevel < 0
        ? [{ key: 'unavailable', label: 'Unavailable', Icon: SuspendedSVG, color: theme._p_orange }]
        : []),
      ...(card.attributes?.isOriginalPoster
        ? [{ key: 'original-poster', label: 'Original Poster', Icon: OriginalPosterSVG, color: theme._p_orange }]
        : []),
      ...(card.attributes?.isCardModerator
        ? [{ key: 'card-moderator', label: 'Card Moderator', Icon: CardModeratorSVG, color: theme._p_blue }]
        : []),
      ...(card.attributes?.isSuspended
        ? [{ key: 'timed-out', label: 'Timed Out', Icon: TimedOutSVG, color: theme._p_red }]
        : [])
    ]
    const isLiveStreamCard = heroDemoLiveStreamCardIds.has(card.id)
    const showBackFace = Boolean(heroDemoFlippedCards[cardKey])
    const cardFlipRotation = heroDemoFlipRotations[cardKey] || 0
    const cardFlipWithTransition = heroDemoFlipTransitionCards[cardKey] ?? true
    const cardVisualFilter = getHeroDemoCardVisualFilter({ isActive, isNeighbor, isOuter })

    return (
      <HeroDemoCardShell
        key={cardKey}
        data-hero-demo-card-shell='true'
        $isActive={isActive}
        $isNeighbor={isNeighbor}
        $isOuter={isOuter}
        $isFar={isFar}
        $offsetX={outerOffsetX}
      >
        <HeroDemoCard
          $accent={card.accent}
          $isActive={isActive}
          $isNeighbor={isNeighbor}
          $isOuter={isOuter}
        >
          <HeroDemoCardFlip
            $rotationY={cardFlipRotation}
            $withTransition={cardFlipWithTransition}
          >
            <HeroDemoCardFaceFront
              $accent={card.accent}
              $showFace={!showBackFace}
              $visualFilter={cardVisualFilter}
            >
              {isLiveStreamCard && (
                <HeroDemoLiveBadge>
                  <HeroDemoLiveDot />
                  live
                </HeroDemoLiveBadge>
              )}

              {card.orbCost && (
                <HeroDemoOrbBadge>
                  {card.orbCost}
                  <span>orbs</span>
                </HeroDemoOrbBadge>
              )}

              <HeroDemoVisual $accentSoft={card.accentSoft}>
                {card.imageSrc
                  ? <HeroDemoVisualImage src={card.imageSrc} alt='' aria-hidden='true' />
                  : (
                    <>
                      <HeroDemoEmptyState>No Image</HeroDemoEmptyState>
                      <HeroDemoVisualNoise />
                    </>
                  )}
              </HeroDemoVisual>

              <HeroDemoContent>
                <HeroDemoTextWrap>
                  <HeroDemoTitle>{card.title}</HeroDemoTitle>

                  <HeroDemoTagRow>
                    <HeroDemoTag>{card.visibility}</HeroDemoTag>
                    <HeroDemoTag>{card.language}</HeroDemoTag>
                    <HeroDemoTag>{card.monetization}</HeroDemoTag>
                  </HeroDemoTagRow>
                </HeroDemoTextWrap>

                <HeroDemoInfoPanel $accent={card.accent}>
                  <HeroDemoSignalRow>
                    <HeroDemoSignal>
                      <HeroDemoSignalIcon $color='#f59e0b'>
                        <HeroDemoExpirationPie percentage={expirationPercentage} />
                      </HeroDemoSignalIcon>
                      <HeroDemoSignalLabel>{expirationLabel}</HeroDemoSignalLabel>
                    </HeroDemoSignal>

                    <HeroDemoSignal>
                      <HeroDemoSignalIcon $color='#8fdc46' $width={24}>
                        <HeroDemoAccessIcon>
                          <AccessAsset />
                          <HeroDemoAccessPlus>+</HeroDemoAccessPlus>
                        </HeroDemoAccessIcon>
                      </HeroDemoSignalIcon>
                      <HeroDemoSignalLabel>access</HeroDemoSignalLabel>
                    </HeroDemoSignal>

                    <HeroDemoSignal>
                      <HeroDemoSignalIcon $color={safetyColor} $scale={1.22}>
                        <SafetyAsset />
                      </HeroDemoSignalIcon>
                      <HeroDemoSignalLabel>safety</HeroDemoSignalLabel>
                    </HeroDemoSignal>

                    <HeroDemoSignal>
                      <HeroDemoSignalIcon $color='#7c4dff'>
                        <FormatAsset />
                      </HeroDemoSignalIcon>
                      <HeroDemoSignalLabel>{card.format}</HeroDemoSignalLabel>
                    </HeroDemoSignal>
                  </HeroDemoSignalRow>

                  <HeroDemoFooter>
                    <HeroDemoFooterLabel>{card.cta}</HeroDemoFooterLabel>
                    <HeroDemoFrontFlipButton
                      type='button'
                      aria-label='Flip card for details'
                      onClick={() => toggleHeroDemoCardFlip(cardKey)}
                    >
                      <ArrowLeftIcon />
                      <span>Flip</span>
                    </HeroDemoFrontFlipButton>
                    <HeroDemoFooterMenu type='button'>
                      <MiscIcon />
                    </HeroDemoFooterMenu>
                  </HeroDemoFooter>
                </HeroDemoInfoPanel>
              </HeroDemoContent>
            </HeroDemoCardFaceFront>

            <HeroDemoCardFaceBack
              $showFace={showBackFace}
              $visualFilter={cardVisualFilter}
            >
              <HeroDemoBackBody>
                <HeroDemoBackCreatorRow>
                  <HeroDemoBackCreatorAvatar src={card.imageSrc} alt='' aria-hidden='true' />
                  <HeroDemoBackCreatorInfo>
                    <HeroDemoBackCreatorName>@{card.postedBy}</HeroDemoBackCreatorName>
                    <HeroDemoBackBadgeRow>
                      {creatorBadgeDescriptors.map(({ key, label, Icon, color }) => (
                        <HeroDemoBackBadge
                          key={key}
                          $iconColor={color}
                          title={label}
                          aria-label={label}
                        >
                          <Icon />
                        </HeroDemoBackBadge>
                      ))}
                    </HeroDemoBackBadgeRow>
                  </HeroDemoBackCreatorInfo>
                </HeroDemoBackCreatorRow>

                <HeroDemoBackSection>
                  <HeroDemoBackSectionLabel>Description</HeroDemoBackSectionLabel>
                  <HeroDemoBackDescription>{card.description}</HeroDemoBackDescription>
                </HeroDemoBackSection>
                
              </HeroDemoBackBody>

              <HeroDemoBackFooter>
                <HeroDemoBackFooterLabel
                  type='button'
                  onClick={() => toggleHeroDemoCardFlip(cardKey)}
                >
                  <span>Flip back</span>
                  <ArrowLeftIcon />
                </HeroDemoBackFooterLabel>
                <HeroDemoFooterMenu type='button'>
                  <MiscIcon />
                </HeroDemoFooterMenu>
              </HeroDemoBackFooter>
            </HeroDemoCardFaceBack>
          </HeroDemoCardFlip>
        </HeroDemoCard>
      </HeroDemoCardShell>
    )
  }

  return (
    <HomeRoot>
      {ENABLE_WEBGL_BACKGROUND && <ShaderLayer ref={shaderRef} />}

      <HomeSurface>
        <HeroSection>
          <HeroInner>
            {ENABLE_HERO_DEMO_SECTION && (
              <HeroMediaSlot>
                <HeroDemoRail
                  onMouseEnter={() => setIsHeroDemoPaused(true)}
                  onMouseLeave={() => setIsHeroDemoPaused(false)}
                  onFocusCapture={() => setIsHeroDemoPaused(true)}
                  onBlurCapture={event => {
                    if (event.currentTarget.contains(event.relatedTarget)) return
                    setIsHeroDemoPaused(false)
                  }}
                >
                  <HeroDemoCarousel>
                    <HeroDemoCardViewport ref={heroTrackViewportRef}>
                      <HeroDemoCardTrack
                        data-hero-demo-card-track='true'
                        $offsetPx={heroTrackOffset}
                        $withTransition={heroTrackWithTransition}
                        onTransitionEnd={handleHeroTrackTransitionEnd}
                      >
                        {heroLoopCards.map((card, index) => renderHeroDemoCard(card, index))}
                      </HeroDemoCardTrack>
                    </HeroDemoCardViewport>
                  </HeroDemoCarousel>

                  <HeroDemoDots style={{ '--hero-dot-duration': `${HERO_DEMO_AUTOPLAY_INTERVAL_MS}ms` }}>
                    {heroDemoCards.map((card, index) => {
                      const isActive = index === activeHeroDemoIndex
                      return (
                        <HeroDemoDotButton
                          key={card.id}
                          type='button'
                          aria-label={`Show ${card.title}`}
                          onClick={() => selectHeroCard(index)}
                          $active={isActive}
                        >
                          <HeroDemoDotProgress
                            key={isActive ? `${card.id}-${activeHeroDemoIndex}` : card.id}
                            $active={isActive}
                            $paused={isHeroDemoPaused}
                          />
                        </HeroDemoDotButton>
                      )
                    })}
                  </HeroDemoDots>
                </HeroDemoRail>
              </HeroMediaSlot>
            )}
            <HeroEyebrow>PubSub beta</HeroEyebrow>
            <HeroTitle>Stream, chat, and build communities without platform rot.</HeroTitle>
            <HeroLead>
              One stack for streaming, creator returns, and safer moderation. No ad auctions. No plugin sprawl.
              No opaque platform games.
            </HeroLead>
            <HeroCtaRow>
              <PrimaryButton onClick={() => navigate('/app')}>
                Open PubSub in your browser
              </PrimaryButton>
            </HeroCtaRow>
            <HeroNote>
              Signed in? We&apos;ll take you straight into the app. Need access? Head to login or register first.
            </HeroNote>
          </HeroInner>
        </HeroSection>

        <StorySequence>
          {narrativeChapters.map((chapter, index) => {
            const isActive = activeChapterId === chapter.id || !isEnhanced

            return (
              <StoryTrack
                key={chapter.id}
                id={chapter.id}
                ref={element => {
                  chapterRefs.current[index] = element
                }}
                $enhanced={isEnhanced}
              >
                <StorySticky $enhanced={isEnhanced}>
                  <ChapterValueBlock $active={isActive} $enhanced={isEnhanced}>
                    <ChapterEyebrow>{chapter.eyebrow}</ChapterEyebrow>
                    <ChapterValue>
                      {chapter.value}
                      {chapter.supportNote && <ChapterValueMark>*</ChapterValueMark>}
                    </ChapterValue>
                    <ChapterLead>{chapter.body}</ChapterLead>
                  </ChapterValueBlock>

                  <ChapterSupport $active={isActive} $enhanced={isEnhanced} $glow={chapter.glow}>
                    <SupportHeading>{chapter.heading}</SupportHeading>
                    <SupportBody>{chapter.body}</SupportBody>
                    {chapter.statusUpdate && <SupportStatus>{chapter.statusUpdate}</SupportStatus>}
                    {chapter.supportNote && <SupportNote>* {chapter.supportNote}</SupportNote>}

                    <SupportChipRow>
                      {chapter.chips.map(chip => (
                        <SupportChip key={chip}>{chip}</SupportChip>
                      ))}
                    </SupportChipRow>

                    <SupportPointList>
                      {chapter.points.map(point => (
                        <li key={point}>{point}</li>
                      ))}
                    </SupportPointList>

                    <SupportMetricGrid>
                      {chapter.metrics.map(metric => (
                        <SupportMetric key={metric.label}>
                          <SupportMetricLabel>{metric.label}</SupportMetricLabel>
                          <SupportMetricValue>{metric.value}</SupportMetricValue>
                        </SupportMetric>
                      ))}
                    </SupportMetricGrid>
                  </ChapterSupport>
                </StorySticky>
              </StoryTrack>
            )
          })}
        </StorySequence>

        <ExploreSection>
          <ExploreHeader>
            <ExploreEyebrow>Go deeper</ExploreEyebrow>
            <ExploreTitle>The details live in the pages below.</ExploreTitle>
          </ExploreHeader>

          <ExploreGrid>
            {destinationCards.map(card => (
              <ExploreCard key={card.title} onClick={() => navigate(card.to)} type='button'>
                <ExploreCardTitle>{card.title}</ExploreCardTitle>
                <ExploreCardBody>{card.body}</ExploreCardBody>
              </ExploreCard>
            ))}
          </ExploreGrid>
        </ExploreSection>

        <PublicSiteFooter />
      </HomeSurface>
    </HomeRoot>
  )
}