// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Error
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext, useEffect, useRef, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'

/* Components */
import Button from '../../components/core-components/button.component'

/* Image Imports */
import NowHowDidWeGetHere from '../../assets/images/now-how-did-we-get-here.gif'
import ArrowLeftSVG from '../../assets/svgs/arrow-left.svg?react'
const Container = styled.div`
  width:           100vw;
  height:          100vh;
  display:         flex;
  flex-direction:  column;
  justify-content: center;
  align-items:     center;
  background-color: ${props => props.backgroundColor};
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
`

const DodgeWrapper = styled.div`
  transition: transform 85ms ease-out;
  will-change: transform;
`

export default
function ErrorIndex () {
  const theme = useContext(ThemeContext)
  const [buttonOffset, setButtonOffset] = useState({ x: 0, y: 0 })
  const [recoverySeconds, setRecoverySeconds] = useState(0)
  const [clickAttempts, setClickAttempts] = useState(0)
  const dodgeWrapperRef = useRef(null)

  useEffect(() => {
    const counterInterval = setInterval(() => {
      setRecoverySeconds(current => current + 1)
    }, 1000)

    return () => clearInterval(counterInterval)
  }, [])

  const handleMouseMove = (e) => {
    if (!dodgeWrapperRef.current) return
    const rect = dodgeWrapperRef.current.getBoundingClientRect()
    const centerX = rect.left + (rect.width / 2)
    const centerY = rect.top + (rect.height / 2)
    const dx = e.clientX - centerX
    const dy = e.clientY - centerY
    const distance = Math.hypot(dx, dy)

    const triggerDistance = 225
    const maxTranslate = 145
    if (distance < triggerDistance) {
      const normalizedX = dx / (distance || 1)
      const normalizedY = dy / (distance || 1)
      const pushStrength = Math.pow((triggerDistance - distance) / triggerDistance, 0.65)
      const targetX = -normalizedX * maxTranslate * pushStrength
      const targetY = -normalizedY * maxTranslate * pushStrength

      setButtonOffset(prev => ({
        x: (prev.x * 0.5) + (targetX * 0.5),
        y: (prev.y * 0.5) + (targetY * 0.5)
      }))
      return
    }

    setButtonOffset(prev => ({
      x: prev.x * 0.74,
      y: prev.y * 0.74
    }))
  }

  const handleMouseLeave = () => setButtonOffset({ x: 0, y: 0 })

  return (
    <Container
      backgroundColor={'#000'}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={() => setClickAttempts(current => current + 1)}
    >
      <div style={{ display: 'grid', gap: 16, justifyItems: 'center' }}>
        <div
          style={{
            width: 'min(460px, 92vw)',
            borderRadius: 2,
            overflow: 'hidden'
          }}
        >
          <img
            src={NowHowDidWeGetHere}
            alt='Now how did we get here'
            style={{
              width: '100%',
              display: 'block'
            }}
          />
        </div>
        <div
          style={{
            fontSize: 11,
            color: '#7f7f7f',
            letterSpacing: 0.2
          }}
        >
          (route not found)
        </div>
        <div
          style={{
            fontSize: 26,
            color: theme.textino,
            maxWidth: 550,
            textAlign: 'center',
            fontWeight: 200
          }}
        >
          Now how did we get here?
        </div>
        <div
          style={{
            fontSize: 13,
            fontWeight: 200,
            color: theme.textino,
            maxWidth: 550,
            textAlign: 'center',
            opacity: 0.5
          }}
        >
          No problem - head back home.
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            color: '#8c8c8c',
            letterSpacing: 0.25,
            padding: '7px 12px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.03)'
          }}
        >
          <span>
            Seconds till home: <span style={{ color: theme.textino, fontWeight: 600 }}>{recoverySeconds}</span>
          </span>
          <span style={{ opacity: 0.5 }}>|</span>
          <span>
            Click attempts: <span style={{ color: theme.textino, fontWeight: 600 }}>{clickAttempts}</span>
          </span>
        </div>
      </div>

      <DodgeWrapper
        ref={dodgeWrapperRef}
        style={{ transform: `translate(${buttonOffset.x}px, ${buttonOffset.y}px)` }}
      >
        <Button
          contents={<>
            <ArrowLeftSVG style={{ height: 14, width: 14, marginRight: 7, fill: theme.textino }} />
            <span>Go Home</span>
          </>}
          margin ={'18px 0 0 0'}
          padding={'0 16px'}
          onClick ={() => {}}
          borderRadius ={'999px'}
          linkTo={'/'}
          sx={{
            '& > button': {
              height: 42,
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderStyle: 'none',
              '&:hover': {
                backgroundColor: `${theme._p_purple} !important`,
                filter: 'brightness(100%)'
              }
            }
          }}
        />
      </DodgeWrapper>
    </Container>
  )
}
