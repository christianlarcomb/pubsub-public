// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React from 'react'
import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import styled, { keyframes } from 'styled-components'

import Button from '../../components/core-components/button.component.jsx'
import AppLogoAccessMode from '../../components/core-components/app-logo-access-mode.component.jsx'
import ArrowLeftSVG from '../../assets/svgs/arrow-left.svg?react'

const backdropPulse = keyframes`
  0%, 100% {
    opacity: 0.55;
    transform: translate(-50%, -40%) scale(1);
  }
  50% {
    opacity: 0.85;
    transform: translate(-50%, -40%) scale(1.06);
  }
`

const backdropDrift = keyframes`
  0%, 100% {
    transform: translate(0, 0) rotate(0deg);
  }
  33% {
    transform: translate(2%, -3%) rotate(2deg);
  }
  66% {
    transform: translate(-2%, 2%) rotate(-1deg);
  }
`

const ringSpin = keyframes`
  to {
    transform: rotate(360deg);
  }
`

const shimmer = keyframes`
  0% {
    background-position: 200% center;
  }
  100% {
    background-position: -200% center;
  }
`

const arrowNudge = keyframes`
  0%, 100% {
    transform: translateX(0) rotate(-2deg);
  }
  35% {
    transform: translateX(-7px) rotate(-8deg);
  }
  65% {
    transform: translateX(2px) rotate(6deg);
  }
`

const Shell = styled.div`
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  min-height: 100dvh;
  overflow: hidden;
  background: #000;
  z-index: 1300;
`

const Atmosphere = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;

  &::before {
    content: '';
    position: absolute;
    width: min(120vw, 900px);
    height: min(70vh, 560px);
    left: 50%;
    top: 42%;
    transform: translate(-50%, -40%);
    border-radius: 50%;
    background: radial-gradient(
      ellipse at center,
      rgba(30, 95, 255, 0.28) 0%,
      rgba(80, 40, 180, 0.12) 42%,
      transparent 68%
    );
    animation: ${backdropPulse} 7s ease-in-out infinite;
  }

  &::after {
    content: '';
    position: absolute;
    inset: -15%;
    background:
      radial-gradient(circle at 20% 30%, rgba(255, 80, 140, 0.09) 0%, transparent 42%),
      radial-gradient(circle at 78% 65%, rgba(30, 180, 255, 0.1) 0%, transparent 45%);
    animation: ${backdropDrift} 18s ease-in-out infinite;
    opacity: 0.9;
  }
`

const LogoRow = styled.div`
  position: fixed;
  top: 10px;
  left: 10px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  max-width: calc(100vw - 20px);
  fill: white;
  color: white;
`

const ArrowCue = styled.span`
  display: inline-flex;
  flex-shrink: 0;
  animation: ${arrowNudge} 1.75s ease-in-out infinite;
`

const ArrowIcon = styled(ArrowLeftSVG)`
  display: block;
  width: 17.6px;
  height: 17.6px;
  fill: rgba(255, 255, 255, 0.85);
  filter: drop-shadow(0 0 10px rgba(100, 180, 255, 0.35));
`

const HomeHintButton = styled.button`
  margin: 0;
  padding: 6px 2px 4px 0;
  border: none;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
  font-weight: 450;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: rgba(255, 255, 255, 0.3);
  text-align: left;
  max-width: min(280px, 52vw);

  &:hover {
    color: rgba(255, 255, 255, 0.72);
  }

  &:focus-visible {
    outline: 2px solid rgba(120, 185, 255, 0.55);
    outline-offset: 3px;
    border-radius: 6px;
  }
`

const Main = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-height: 100%;
  padding: 72px 28px 48px;
  text-align: center;
`

const RingWrap = styled.div`
  position: relative;
  width: 72px;
  height: 72px;
`

const RingTrack = styled.div`
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.07);
`

const RingArc = styled.div`
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid transparent;
  border-top-color: rgba(120, 185, 255, 0.95);
  border-right-color: rgba(160, 110, 255, 0.45);
  animation: ${ringSpin} 1s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
`

const Title = styled.h1`
  margin: 32px 0 0;
  padding: 0;
  font-size: clamp(22px, 4.2vw, 30px);
  font-weight: 520;
  letter-spacing: -0.03em;
  line-height: 1.2;
  color: rgba(255, 255, 255, 0.96);
`

const TitleAccent = styled.span`
  background: linear-gradient(
    92deg,
    rgba(255, 255, 255, 0.98) 0%,
    rgba(140, 195, 255, 0.95) 35%,
    rgba(200, 160, 255, 0.92) 65%,
    rgba(255, 255, 255, 0.96) 100%
  );
  background-size: 220% auto;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: ${shimmer} 6s ease-in-out infinite;
`

const Subtitle = styled.p`
  margin: 14px 0 0;
  max-width: 320px;
  padding: 0;
  font-size: 15px;
  font-weight: 400;
  line-height: 1.45;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.38);
`

const DetailLine = styled.p`
  margin: 20px 0 0;
  max-width: 280px;
  padding: 0;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.42);
`

export default
function APIStatusView () {
  const navigate = useNavigate()

  const goHome = () => {
    navigate('/')
  }

  return (
    <Shell>
      <Atmosphere />

      <LogoRow>
        <Button
          onClick={goHome}
          contents={<AppLogoAccessMode height={25} fill='white' labelFontSize={13}/>}
          sx={{
            height: 30,
            width: 'auto',
            flexShrink: 0,
            '& > button': {
              backgroundColor: 'rgba(0,0,0,0)',
              borderStyle: 'none'
            }
          }}
        />
        <ArrowCue aria-hidden>
          <ArrowIcon />
        </ArrowCue>
        <HomeHintButton type='button' onClick={goHome}>
          Waiting awhile?
          <br />
          Head back to home page for possible outage news
        </HomeHintButton>
      </LogoRow>

      <Main>
        <RingWrap aria-hidden>
          <RingTrack />
          <RingArc />
        </RingWrap>

        <Title>
          <TitleAccent>Connecting</TitleAccent>
        </Title>

        <Subtitle>
          Establishing secure session
        </Subtitle>

        <DetailLine>
          Hang tight — we are syncing with PubSub services.
        </DetailLine>
      </Main>
    </Shell>
  )
}

APIStatusView.displayName = 'API Status View'
APIStatusView.propTypes = {
  retryTimeCounter: PropTypes.number
}
APIStatusView.defaultProps = {
  retryTimeCounter: 0
}
