// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React from 'react'
import styled from 'styled-components'
import ScreenRotation from '@mui/icons-material/ScreenRotation'
import useCrampedLandscapeViewport from '../../state_management/hooks/useCrampedLandscapeViewport.js'

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 10000100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 24px;
  text-align: center;
  background: rgba(10, 11, 14, 0.94);
  backdrop-filter: blur(16px) saturate(120%);
  color: ${({ theme }) => theme.textino};
`

const IconWrap = styled.div`
  transform: rotate(-90deg);
  color: rgba(255, 255, 255, 0.92);

  svg {
    font-size: 56px;
  }
`

const Title = styled.h2`
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
`

const Subtitle = styled.p`
  margin: 0;
  max-width: 320px;
  font-size: 15px;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.72);
`

export default
function RotateToPortraitOverlay () {
  const cramped = useCrampedLandscapeViewport()
  if (!cramped) return null

  return (
    <Backdrop role='dialog' aria-modal='true' aria-live='polite' aria-labelledby='rotate-to-portrait-title'>
      <IconWrap aria-hidden>
        <ScreenRotation />
      </IconWrap>
      <Title id='rotate-to-portrait-title'>Rotate your device</Title>
      <Subtitle>
        This layout needs more vertical space. Please switch to portrait orientation.
      </Subtitle>
    </Backdrop>
  )
}
