// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef, useState } from 'react'
import styled, { css } from 'styled-components'
import { useNavigate } from 'react-router-dom'
import * as THREE from 'three'
import MiscIcon from '../../assets/svgs/dots.svg?react'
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

    finalColor = pow(finalColor, vec3(1.6));
    finalColor *= verticalMask;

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
    safety: 'SFW',
    format: 'chat',
    accent: '#b5c94a',
    accentSoft: 'rgba(83, 93, 29, 0.84)',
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
    safety: 'NSFW',
    format: 'stream',
    accent: '#ff4f86',
    accentSoft: 'rgba(102, 22, 54, 0.86)',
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
    safety: 'SFW',
    format: 'chat',
    accent: '#6ec7f2',
    accentSoft: 'rgba(24, 63, 82, 0.86)',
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
    safety: 'SFW',
    format: 'stream',
    accent: '#8b5cf6',
    accentSoft: 'rgba(53, 31, 98, 0.84)',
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
    safety: 'SFW',
    format: 'chat',
    accent: '#22c55e',
    accentSoft: 'rgba(21, 81, 45, 0.84)',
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
    safety: 'NSFW',
    format: 'stream',
    accent: '#fb923c',
    accentSoft: 'rgba(101, 46, 16, 0.84)',
    orbCost: 100,
    description: 'drop into the room, hear rough cuts, watch arrangement ideas take shape, react to mix changes, compare alternate versions, and sit with a deliberately longer description that should now animate on hover.',
    cta: 'Unlock',
    imageSrc: beatLabImg
  }
]

const HERO_DEMO_CARD_GAP = 13
const HERO_DEMO_SCROLL_SPEED = 20
const HERO_DEMO_FRAME_INTERVAL_MS = 1000 / 30
const HERO_DEMO_WAVE_MAX_SCALE_BOOST = 0.11

const ShaderLayer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
`

const HomeRoot = styled(PageRoot)`
  overflow: visible;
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

  @media (max-width: 980px) {
    min-height: 248px;
    margin-top: -24px;
  }
`

const HeroDemoRail = styled.div`
  position: relative;
  width: 100%;
`

const HeroDemoTrack = styled.div`
  display: flex;
  width: max-content;
  padding: 0 8px;
  will-change: transform;
`

const HeroDemoTrackGroup = styled.div`
  display: flex;
  gap: ${HERO_DEMO_CARD_GAP}px;
  padding-right: ${HERO_DEMO_CARD_GAP}px;
  flex-shrink: 0;
`

const HeroDemoCardShell = styled.div`
  position: relative;
  width: clamp(218px, 22.5vw, 244px);
  min-width: clamp(218px, 22.5vw, 244px);
  z-index: var(--hero-demo-z, 1);
  transform: translateX(var(--hero-demo-shift, 0px));
  will-change: transform;
`

const HeroDemoCard = styled.div`
  position: relative;
  width: 100%;
  min-width: 100%;
  aspect-ratio: 7 / 10;
  border: 1px solid ${({ $accent }) => $accent};
  border-radius: 23px;
  background: linear-gradient(180deg, rgba(28, 28, 31, 0.98), rgba(8, 8, 10, 0.99));
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.32);
  overflow: hidden;
  transform: scale(var(--hero-demo-scale, 1));
  transform-origin: center center;
  will-change: transform;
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
  font-size: 17px;
  font-weight: 300;
  line-height: 1.04;
  letter-spacing: -0.03em;
  text-align: left;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-shadow: 0 2px 14px rgba(0, 0, 0,1);
`

const HeroDemoTagRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  min-height: 24px;
  width: 100%;
  min-width: 0;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 1);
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
  color: ${({ $color }) => $color || 'rgba(255, 255, 255, 0.62)'};
  font-size: 10px;
  font-weight: 560;
  line-height: 1.05;
  text-align: center;
  text-transform: lowercase;
`

const HeroDemoDescriptionBlock = styled.div`
  min-width: 0;
`

const HeroDemoDescriptionLabel = styled.div`
  color: rgba(255, 255, 255, 0.9);
  font-size: 11px;
  font-weight: 560;
  line-height: 1.2;
  margin-bottom: 2px;
`

const HeroDemoDescriptionViewport = styled.div`
  min-width: 0;
  height: calc(11px * 1.2 * 2);
  overflow: hidden;
`

const HeroDemoDescriptionText = styled.div`
  min-width: 0;
  color: rgba(255, 255, 255, 0.22);
  font-size: 11px;
  line-height: 1.2;
  white-space: normal;
  overflow-wrap: anywhere;
  transform: translateY(0);
  transition: transform ${({ $shouldScroll }) => ($shouldScroll ? '2.75s linear' : '180ms ease')};
  will-change: transform;

  ${HeroDemoCard}:hover & {
    transition: transform ${({ $shouldScroll }) => ($shouldScroll ? '5.5s linear' : '180ms ease')};
    transform: ${({ $scrollDistance }) => ($scrollDistance > 0 ? `translateY(-${$scrollDistance}px)` : 'translateY(0)')};
  }
`

const HeroDemoInfoPanel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 12px 12px 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 15px;
  background: rgba(20, 20, 24, 0.54);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.24);
`

const HeroDemoFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: auto;
  padding: 5px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
`

const HeroDemoFooterLabel = styled.button`
  appearance: none;
  flex: 1;
  padding: 8px 12px;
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

const HeroDemoFooterMenu = styled.button`
  appearance: none;
  padding: 8px;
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
    width: 16px;
    height: 16px;
    fill: currentColor;
  }
`

const HeroEyebrow = styled.div`
  margin-top: 60px;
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
  const shaderRef = useRef(null)
  const chapterRefs = useRef([])
  const heroDemoDescriptionRefs = useRef({})
  const heroDemoRailRef = useRef(null)
  const heroDemoTrackRef = useRef(null)
  const heroDemoGroupRef = useRef(null)
  const heroDemoOffsetRef = useRef(0)
  const heroDemoLoopWidthRef = useRef(0)
  const heroDemoFrameRef = useRef(0)
  const heroDemoLastTimeRef = useRef(0)
  const [heroDemoDescriptionScrollDistances, setHeroDemoDescriptionScrollDistances] = useState({})
  const [heroDemoNow, setHeroDemoNow] = useState(() => Date.now())
  const [isEnhanced, setIsEnhanced] = useState(false)
  const [activeChapterId, setActiveChapterId] = useState(narrativeChapters[0].id)

  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: Stream, chat, and build communities without platform rot.',
    description: 'PubSub: Stream, chat, and build communities without platform rot.'
  })

  useEffect(() => {
    if (!ENABLE_WEBGL_BACKGROUND) return undefined

    const container = shaderRef.current
    if (!container) return undefined

    const clock = new THREE.Clock()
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
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.domElement.style.pointerEvents = 'none'
    container.appendChild(renderer.domElement)

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight)
      uniforms.u_resolution.value.set(renderer.domElement.width, renderer.domElement.height)
    }

    onResize()
    window.addEventListener('resize', onResize)

    let frameId = 0
    const animate = () => {
      uniforms.u_time.value = clock.getElapsedTime()
      renderer.render(scene, camera)
      frameId = window.requestAnimationFrame(animate)
    }

    animate()

    return () => {
      window.cancelAnimationFrame(frameId)
      window.removeEventListener('resize', onResize)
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

    const scrollRoot = document.querySelector('[data-public-scroll-root="true"]')
    if (!scrollRoot) return undefined

    const thresholds = [0.15, 0.25, 0.4, 0.55, 0.7, 0.85]
    const observer = new IntersectionObserver(entries => {
      const visibleEntries = entries
        .filter(entry => entry.isIntersecting)
        .sort((left, right) => right.intersectionRatio - left.intersectionRatio)

      if (visibleEntries[0]?.target?.id) {
        setActiveChapterId(visibleEntries[0].target.id)
      }
    }, {
      root: scrollRoot,
      threshold: thresholds
    })

    chapterRefs.current.forEach(element => {
      if (element) observer.observe(element)
    })

    return () => observer.disconnect()
  }, [isEnhanced])

  useEffect(() => {
    const rail = heroDemoRailRef.current
    const track = heroDemoTrackRef.current
    const firstGroup = heroDemoGroupRef.current
    if (!ENABLE_HERO_DEMO_SECTION) return undefined
    if (!rail || !track || !firstGroup) return undefined

    const cardWaveMetrics = {
      railWidth: 0,
      cardWidth: 0,
      cardStep: 0
    }
    let trackedCards = []

    const applyTransform = () => {
      track.style.transform = `translate3d(${heroDemoOffsetRef.current}px, 0, 0)`
    }

    const measureLoopWidth = () => {
      heroDemoLoopWidthRef.current = firstGroup.getBoundingClientRect().width
    }

    const measureCardWave = () => {
      const firstGroupCards = Array.from(firstGroup.querySelectorAll('[data-hero-demo-card-shell="true"]'))
      if (!firstGroupCards.length) {
        trackedCards = []
        cardWaveMetrics.railWidth = 0
        cardWaveMetrics.cardWidth = 0
        cardWaveMetrics.cardStep = 0
        return
      }

      const firstCard = firstGroupCards[0]
      const secondCard = firstGroupCards[1]
      const measuredStep = secondCard
        ? (secondCard.offsetLeft - firstCard.offsetLeft)
        : firstCard.offsetWidth + HERO_DEMO_CARD_GAP

      cardWaveMetrics.railWidth = rail.clientWidth
      cardWaveMetrics.cardWidth = firstCard.offsetWidth
      cardWaveMetrics.cardStep = measuredStep > 0 ? measuredStep : (firstCard.offsetWidth + HERO_DEMO_CARD_GAP)

      trackedCards = Array
        .from(track.querySelectorAll('[data-hero-demo-card-shell="true"]'))
        .map(element => ({
          element,
          loopIndex: Number(element.dataset.heroLoopIndex || 0),
          cardIndex: Number(element.dataset.heroCardIndex || 0),
          lastScale: NaN,
          lastZ: NaN,
          lastShift: NaN
        }))
    }

    const applyCardWave = () => {
      if (!trackedCards.length || !cardWaveMetrics.railWidth || !heroDemoLoopWidthRef.current) return

      const railCenterX = cardWaveMetrics.railWidth / 2
      const maxDistance = Math.max(cardWaveMetrics.railWidth * 0.62, 1)
      const cardStates = trackedCards.map(card => {
        const cardCenterX =
          heroDemoOffsetRef.current +
          (card.loopIndex * heroDemoLoopWidthRef.current) +
          (card.cardIndex * cardWaveMetrics.cardStep) +
          (cardWaveMetrics.cardWidth / 2)

        const distanceRatio = Math.min(1, Math.abs(cardCenterX - railCenterX) / maxDistance)
        const centerWeight = 1 - distanceRatio
        const waveStrength = Math.pow(centerWeight, 2.2)
        const scale = 1 + (HERO_DEMO_WAVE_MAX_SCALE_BOOST * waveStrength)
        const z = 1 + Math.round(centerWeight * 30)
        const overflow = (cardWaveMetrics.cardWidth * (scale - 1)) / 2

        return { card, scale, z, overflow }
      })

      const rawShifts = []
      cardStates.forEach((entry, index) => {
        if (!index) {
          rawShifts.push(0)
          return
        }

        const previousEntry = cardStates[index - 1]
        rawShifts.push(rawShifts[index - 1] + previousEntry.overflow + entry.overflow)
      })
      const averageShift = rawShifts.reduce((total, value) => total + value, 0) / rawShifts.length

      cardStates.forEach((entry, index) => {
        const shift = rawShifts[index] - averageShift

        if (Number.isNaN(entry.card.lastScale) || Math.abs(entry.scale - entry.card.lastScale) > 0.002) {
          entry.card.element.style.setProperty('--hero-demo-scale', entry.scale.toFixed(4))
          entry.card.lastScale = entry.scale
        }

        if (Number.isNaN(entry.card.lastZ) || entry.z !== entry.card.lastZ) {
          entry.card.element.style.setProperty('--hero-demo-z', `${entry.z}`)
          entry.card.lastZ = entry.z
        }

        if (Number.isNaN(entry.card.lastShift) || Math.abs(shift - entry.card.lastShift) > 0.05) {
          entry.card.element.style.setProperty('--hero-demo-shift', `${shift.toFixed(2)}px`)
          entry.card.lastShift = shift
        }
      })
    }

    const animate = timestamp => {
      if (!heroDemoLastTimeRef.current) {
        heroDemoLastTimeRef.current = timestamp
      }

      const elapsedMs = timestamp - heroDemoLastTimeRef.current
      if (elapsedMs < HERO_DEMO_FRAME_INTERVAL_MS) {
        heroDemoFrameRef.current = window.requestAnimationFrame(animate)
        return
      }
      const deltaMs = Math.min(48, elapsedMs)
      heroDemoLastTimeRef.current = timestamp
      heroDemoOffsetRef.current -= HERO_DEMO_SCROLL_SPEED * (deltaMs / 1000)

      if (heroDemoLoopWidthRef.current && Math.abs(heroDemoOffsetRef.current) >= heroDemoLoopWidthRef.current) {
        heroDemoOffsetRef.current += heroDemoLoopWidthRef.current
      }

      applyTransform()
      applyCardWave()
      heroDemoFrameRef.current = window.requestAnimationFrame(animate)
    }

    const startAnimation = () => {
      if (heroDemoFrameRef.current) return
      heroDemoFrameRef.current = window.requestAnimationFrame(animate)
    }

    const stopAnimation = () => {
      if (!heroDemoFrameRef.current) return
      window.cancelAnimationFrame(heroDemoFrameRef.current)
      heroDemoFrameRef.current = 0
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopAnimation()
        return
      }

      heroDemoLastTimeRef.current = 0
      startAnimation()
    }

    measureLoopWidth()
    measureCardWave()
    applyTransform()
    applyCardWave()

    const resizeObserver = new ResizeObserver(() => {
      measureLoopWidth()
      measureCardWave()
      applyTransform()
      applyCardWave()
    })

    resizeObserver.observe(rail)
    resizeObserver.observe(track)
    resizeObserver.observe(firstGroup)

    document.addEventListener('visibilitychange', onVisibilityChange)
    startAnimation()

    return () => {
      stopAnimation()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      heroDemoLastTimeRef.current = 0
      heroDemoOffsetRef.current = 0
      applyTransform()
      trackedCards.forEach(card => {
        card.element.style.setProperty('--hero-demo-scale', '1')
        card.element.style.setProperty('--hero-demo-z', '1')
        card.element.style.setProperty('--hero-demo-shift', '0px')
      })
    }
  }, [isEnhanced])

  useEffect(() => {
    const descriptionEntries = Object.entries(heroDemoDescriptionRefs.current).filter(([, element]) => element)
    if (!descriptionEntries.length) return undefined

    const measureDescriptions = entries => {
      setHeroDemoDescriptionScrollDistances(current => {
        const next = { ...current }
        let didChange = false

        entries.forEach(([key, element]) => {
          const scrollDistance = Math.max(0, Math.ceil(element.scrollHeight - element.clientHeight))

          if (next[key] !== scrollDistance) {
            next[key] = scrollDistance
            didChange = true
          }
        })

        return didChange ? next : current
      })
    }

    measureDescriptions(descriptionEntries)

    const resizeObserver = new ResizeObserver(() => {
      measureDescriptions(descriptionEntries)
    })
    const handleResize = () => {
      measureDescriptions(descriptionEntries)
    }

    descriptionEntries.forEach(([, element]) => resizeObserver.observe(element))
    window.addEventListener('resize', handleResize)

    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  const renderHeroDemoCards = (cards, loopIndex) => (
    <>
      {cards.map((card, cardIndex) => {
        const cardKey = `${loopIndex}-${card.id}`
        const descriptionScrollDistance = heroDemoDescriptionScrollDistances[cardKey] || 0
        const SafetyAsset = card.safety === 'NSFW' ? NsfwIcon : SfwIcon
        const FormatAsset = card.format === 'stream' ? StreamIcon : ChatIcon
        const AccessAsset = heroDemoAccessIcons[card.accessLevel] || heroDemoAccessIcons[0]
        const safetyColor = card.safety === 'NSFW' ? '#ef4444' : '#9fe870'
        const expirationPercentage = determineHeroDemoExpirationPercentage(card.expirationEpoch, heroDemoNow)
        const expirationLabel = expirationPercentage === 0 ? 'expired' : 'expires'

        return (
          <HeroDemoCardShell
            key={cardKey}
            data-hero-demo-card-shell='true'
            data-hero-loop-index={loopIndex}
            data-hero-card-index={cardIndex}
          >
            <HeroDemoCard $accent={card.accent}>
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
                <HeroDemoTitle>{card.title}</HeroDemoTitle>

                <HeroDemoTagRow>
                  <HeroDemoTag>{card.visibility}</HeroDemoTag>
                  <HeroDemoTag>{card.language}</HeroDemoTag>
                  <HeroDemoTag>{card.monetization}</HeroDemoTag>
                </HeroDemoTagRow>

                <HeroDemoInfoPanel>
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

                  <HeroDemoDescriptionBlock>
                    <HeroDemoDescriptionLabel>Description</HeroDemoDescriptionLabel>
                    <HeroDemoDescriptionViewport
                      ref={element => {
                        if (!element) {
                          delete heroDemoDescriptionRefs.current[cardKey]
                          return
                        }

                        heroDemoDescriptionRefs.current[cardKey] = element
                      }}
                    >
                      <HeroDemoDescriptionText
                        $shouldScroll={descriptionScrollDistance > 0}
                        $scrollDistance={descriptionScrollDistance}
                      >
                        {card.description}
                      </HeroDemoDescriptionText>
                    </HeroDemoDescriptionViewport>
                  </HeroDemoDescriptionBlock>

                  <HeroDemoFooter>
                    <HeroDemoFooterLabel>{card.cta}</HeroDemoFooterLabel>
                    <HeroDemoFooterMenu>
                      <MiscIcon />
                    </HeroDemoFooterMenu>
                  </HeroDemoFooter>
                </HeroDemoInfoPanel>
              </HeroDemoContent>
            </HeroDemoCard>
          </HeroDemoCardShell>
        )
      })}
    </>
  )

  return (
    <HomeRoot>
      {ENABLE_WEBGL_BACKGROUND && <ShaderLayer ref={shaderRef} />}

      <HomeSurface>
        <HeroSection>
          <HeroInner>
            {ENABLE_HERO_DEMO_SECTION && (
              <HeroMediaSlot>
                <HeroDemoRail ref={heroDemoRailRef}>
                  <HeroDemoTrack ref={heroDemoTrackRef}>
                    <HeroDemoTrackGroup ref={heroDemoGroupRef}>
                      {renderHeroDemoCards(heroDemoCards, 0)}
                    </HeroDemoTrackGroup>
                    <HeroDemoTrackGroup>
                      {renderHeroDemoCards(heroDemoCards, 1)}
                    </HeroDemoTrackGroup>
                  </HeroDemoTrack>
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
              Signed in? We&apos;ll take you straight into the app. Need access? You&apos;ll land in the account portal first.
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