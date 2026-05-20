// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
/* eslint-disable react/display-name */
// UpgradeAccessOverlay.jsx
import React, { useRef, useCallback } from 'react'
import styled, { useTheme } from 'styled-components'
import PropTypes from 'prop-types'

import { emitModalPushEvent } from '../event-components/index.jsx'
import ControlPanelModal from '../../modals/control-panel/index.jsx'
import ArrowSVG from '../../assets/svgs/angle-right.svg?react'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { Glitter3D } from './glitter.component.jsx'

const HoverGate = styled.div`
  position: relative;
  isolation: isolate;
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
`

const Content = styled.div`
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  overflow: visible;
  transition: filter 120ms ease;

  &:hover {
    filter: saturate(60%) brightness(0.86);
  }
`

const Hit = styled.div`
  position: absolute;
  inset: 0;
  z-index: 2;
  background: transparent;
  pointer-events: none;

  ${Content}:hover ~ &,
  &:hover {
    pointer-events: auto;
    cursor: pointer;
  }
`

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  z-index: 3;

  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  backdrop-filter: blur(4px) saturate(130%);
  -webkit-backdrop-filter: blur(4px) saturate(130%);

  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 120ms ease, visibility 120ms linear;

  ${Content}:hover ~ ${Hit} ~ &,
  ${Hit}:hover ~ &,
  &:hover {
    opacity: 1;
    visibility: visible;
    pointer-events: auto;
    cursor: pointer;
  }
`

const Backdrop = styled.div`
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: visible;

  opacity: 0;
  visibility: hidden;
  transition: opacity 140ms ease, visibility 140ms linear;

  ${Content}:hover ~ ${Hit} ~ ${Overlay} ~ &,
  ${Hit}:hover ~ ${Overlay} ~ &,
  ${Overlay}:hover ~ & {
    opacity: 1;
    visibility: visible;
  }
`

const InfoGlow = styled.div`
  position: absolute;
  inset: -15%;
  background: radial-gradient(circle at var(--bx, 50%) var(--by, 50%),
    ${p => p.glowColor || 'red'} 0%,
    rgba(0,0,0,0) 70%);
  filter: blur(48px);
  pointer-events: none;
  animation: glow 6s ease-in-out infinite alternate;
  will-change: transform, opacity, background-position;

  @keyframes glow {
    0%   { transform: scale(0.96) translate(0,0);        opacity:.65; }
    50%  { transform: scale(1.04) translate(12px,-12px); opacity:.95; }
    100% { transform: scale(0.96) translate(-12px,12px); opacity:.65; }
  }
`

export const UpgradeAccessOverlay = ({
  onUpgradeClick = _ => emitModalPushEvent(<ControlPanelModal panel='shop' tab='passes'/>),
  accessLevelRequired = 0,
  isUpgradeRequired,
  disabled = false,
  label,
  children
}) => {
  const theme = useTheme()
  const { userState } = useUserReduxState()

  const needsTier = userState?.accessLevel < accessLevelRequired
  const active = !disabled && (isUpgradeRequired ?? needsTier)

  function hexToRgb(hex) {
    if (!hex) return []
    let c = hex.replace('#', '')
    if (c.length === 3) c = c.split('').map(ch => ch + ch).join('')
    const num = parseInt(c, 16)
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
  }

  const AccessTiers = {
    0: { label: 'Standard Pass', color: theme._p_green },
    1: { label: 'Premium Pass', color: theme._p_blue },
    2: { label: 'Pro Pass', color: theme._p_red },
    3: { label: 'Pro Pass High', color: theme._p_yellow },
    4: { label: 'Pro Pass Max', color: theme._p_purple },
    5: { label: 'Pro Pass Beyond', color: theme.textino }
  }

  const hostRef = useRef(null)
  const glowRef = useRef(null)

  const onMove = useCallback((e) => {
    const host = hostRef.current
    const glow = glowRef.current
    if (!host || !glow) return

    const r = host.getBoundingClientRect()
    const x = Math.min(Math.max(e.clientX - r.left, 0), r.width)
    const y = Math.min(Math.max(e.clientY - r.top, 0), r.height)

    glow.style.setProperty('--bx', `${(x / r.width) * 100}%`)
    glow.style.setProperty('--by', `${(y / r.height) * 100}%`)
  }, [])

  return (
    <HoverGate ref={hostRef} onPointerMove={onMove}>
      <Content>{children}</Content>

      <Hit
        onClick={active ? onUpgradeClick : undefined}
        style={!active ? { pointerEvents: 'none' } : undefined}
      />

      <Overlay
        onClick={active ? onUpgradeClick : undefined}
        style={{
          borderStyle: 'solid',
          borderColor: theme.atmosphericBay,
          borderWidth: 1,
          backgroundColor: theme.deeperSpaceBay + 'F0',
          padding: '0 8px',
          ...(active ? {} : { opacity: 0, visibility: 'hidden', pointerEvents: 'none' })
        }}
      >
        <div style={{
          color: 'white', fontWeight: 600, fontSize: 14,
          display: 'flex', alignItems: 'center', gap: 6
        }}>
          <div>
            {label || `${AccessTiers[accessLevelRequired].label} Feature • Upgrade`}
          </div>
          <ArrowSVG style={{ height: 10, width: 10, fill: theme.textino, flexShrink: 0 }}/>
        </div>
      </Overlay>

      <Backdrop style={!active ? { opacity: 0, visibility: 'hidden' } : undefined}>
        <InfoGlow ref={glowRef} glowColor={AccessTiers[accessLevelRequired].color} />
        <Glitter3D
          deg='0'
          count={5}
          hue={hexToRgb(AccessTiers[accessLevelRequired].color)}
          scale='150%'
          style={{ overflow: 'visible', willChange: 'transform', ...(active ? {} : { display: 'none' }) }}
        />
      </Backdrop>
    </HoverGate>
  )
}

export const WithUpgradeOverlay = ({ isUpgradeRequired, onUpgradeClick, children, icon, accessLevelRequired }) => (
  <UpgradeAccessOverlay
    isUpgradeRequired={isUpgradeRequired}
    accessLevelRequired={accessLevelRequired}
    onUpgradeClick={onUpgradeClick}
    icon={icon}
  >
    {children}
  </UpgradeAccessOverlay>
)

export const withUpgradeOverlay = (Component, opts = {}) => props => (
  <WithUpgradeOverlay
    isUpgradeRequired={opts.isUpgradeRequired ?? props.isUpgradeRequired}
    accessLevelRequired={opts.accessLevelRequired ?? props.accessLevelRequired}
    onUpgradeClick={opts.onUpgradeClick ?? props.onUpgradeClick}
    icon={opts.icon}
  >
    <Component {...props} />
  </WithUpgradeOverlay>
)

UpgradeAccessOverlay.propTypes = {
  accessLevelRequired: PropTypes.number,
  onUpgradeClick: PropTypes.func,
  children: PropTypes.node.isRequired,
  disabled: PropTypes.bool,
  label: PropTypes.string,
  isUpgradeRequired: PropTypes.bool
}