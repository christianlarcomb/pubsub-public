// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Notifications
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, {
  useEffect,
  useState,
  useContext,
  useRef
} from 'react'
import { emitter } from './index.jsx'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import { MOBILE_VIEWPORT_MEDIA } from '../../constants/viewport.constants.js'

// Asset imports
import XSVG from '../../assets/svgs/x.svg?react'
import SuccessSVG from '../../assets/svgs/check.svg?react'
// Components
import Button from '../core-components/button.component.jsx'

/** Set to `true` while tuning layout; turn off before shipping. */
const DEBUG_ALWAYS_SHOW_NOTIFICATION = false

const NOTIFICATION_VIEWPORT_MARGIN_PX = 20

const NotificationContainer = styled.div`
  box-sizing: border-box;
  display: grid;
  position: fixed;
  grid-template-columns: 52px auto 48px;
  align-items: center;
  gap: 8px;

  background-color: ${props => props.backgroundColor};
  color: ${props => props.color};

  left: 50%;
  transform: translate(-50%, 0);
  z-index: 9999999;

  width: max-content;
  max-width: calc(100vw - ${NOTIFICATION_VIEWPORT_MARGIN_PX * 2}px);
  min-width: min(400px, calc(100vw - ${NOTIFICATION_VIEWPORT_MARGIN_PX * 2}px));
  min-height: 64px;
  padding: 10px 12px;
  padding-left: max(12px, env(safe-area-inset-left, 0px));
  padding-right: max(12px, env(safe-area-inset-right, 0px));

  border-radius: 14px;
  border: 1px solid ${props => props.theme.ashBay};
  border-left: 3px solid ${props => props.accentColor};
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.38),
    0 0 0 1px rgba(255, 255, 255, 0.04) inset;
  backdrop-filter: blur(18px) saturate(130%);
  -webkit-backdrop-filter: blur(18px) saturate(130%);

  transition: bottom 0.25s ease, opacity 0.25s ease;
  bottom: ${props =>
    props.shown
      ? 'calc(60px + env(safe-area-inset-bottom, 0px))'
      : '-180px'};
  opacity: ${props => (props.shown ? '1' : '0')};
  pointer-events: ${props => (props.shown ? 'auto' : 'none')};

  ${MOBILE_VIEWPORT_MEDIA} {
    grid-template-columns: 44px auto 44px;
    gap: 6px;
    padding: 8px 10px;
    padding-left: max(10px, env(safe-area-inset-left, 0px));
    padding-right: max(10px, env(safe-area-inset-right, 0px));
    border-radius: 12px;
    min-height: 56px;
    bottom: auto;
    transition: top 0.25s ease, opacity 0.25s ease;
    top: ${props => (props.shown ? `calc(${NOTIFICATION_VIEWPORT_MARGIN_PX + 15}px + env(safe-area-inset-top, 0px))` : '-180px')};
  }
`

const IconContainer = styled.div`
  width: 44px;
  height: 44px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 10px;
  background: ${props => props.theme.atmosphericBay};

  & > svg {
    height: 22px;
    width: 22px;
  }

  ${MOBILE_VIEWPORT_MEDIA} {
    width: 40px;
    height: 40px;
    border-radius: 10px;

    & > svg {
      height: 20px;
      width: 20px;
    }
  }
`

const TextContainer = styled.div`
  padding: 0 4px;
  min-width: 0;
  max-width: 500px;

  & > div:nth-child(1) {
    margin-top: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.01em;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  & > div:nth-child(2) {
    margin-top: 4px;
    margin-bottom: 0;
    font-size: 14px;
    line-height: 1.45;
    color: ${props => props.theme.textino};
    opacity: 0.72;
    overflow-wrap: anywhere;
  }

  ${MOBILE_VIEWPORT_MEDIA} {
    & > div:nth-child(1) {
      font-size: 12px;
    }

    & > div:nth-child(2) {
      font-size: 13px;
    }
  }
`

/* Notification handling and placement on parent component */
export default
function Notifications () {
  const DELAY_IN_SECONDS = 3 * 1000
  const hideTimeoutRef = useRef(null)

  const theme = useContext(ThemeContext)

  const [show, setShow] = useState(DEBUG_ALWAYS_SHOW_NOTIFICATION)
  const [title, setTitle] = useState(
    DEBUG_ALWAYS_SHOW_NOTIFICATION ? 'Copied' : undefined
  )
  const [icon, setIcon] = useState()
  const [message, setMessage] = useState(
    DEBUG_ALWAYS_SHOW_NOTIFICATION
      ? 'Link copied to clipboard — styling preview.'
      : undefined
  )
  const [color, setColor] = useState()

  useEffect(() => {
    if (!DEBUG_ALWAYS_SHOW_NOTIFICATION || !theme) return
    setIcon(
      <SuccessSVG style={{ height: 22, width: 22, fill: theme.textino }} />
    )
    setColor(theme._p_green)
  }, [theme])

  /* Sets the state of the notification and displays it: Implements a timeout */
  const handleNotification = (title, message, icon, color) => {
    setTitle(title)
    setMessage(message)
    setIcon(icon)
    setColor(color)

    setShow(true)

    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current)

    if (!DEBUG_ALWAYS_SHOW_NOTIFICATION) {
      hideTimeoutRef.current = setTimeout(() => setShow(false), DELAY_IN_SECONDS)
    }
  }

  // Handles event-components/index event emission
  useEffect(() => {
    const handleNotificationEvent = (title, message, icon, color) =>
      handleNotification(title, message, icon, color)

    emitter.on('notification.event', handleNotificationEvent)
    return () => emitter.off?.('notification.event', handleNotificationEvent)
  }, [])

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current)
    }
  }, [])

  const accent = color ?? theme?.ashBay

  return (
    <NotificationContainer
      shown={show}
      backgroundColor={theme?.liteSpaceBay}
      accentColor={accent}
      color={theme?.textino}
      style={{ fill: theme?.textino }}
    >
      <IconContainer>
        {icon}
      </IconContainer>

      <TextContainer>
        <div>
          {title}
        </div>
        <div>
          {message}
        </div>
      </TextContainer>

      <Button
        onClick={() => {
          if (!DEBUG_ALWAYS_SHOW_NOTIFICATION) setShow(false)
        }}
        contents={
          <>
            <XSVG
              style={{
                height: 15,
                width: 15
              }}
            />
          </>
        }
        sx={{
          marginRight: 'auto',
          flexShrink: 0,
          '& > button': {
            height: '44px !important',
            width: '44px !important',
            backgroundColor: `${theme.atmosphericBay} !important`,
            borderRadius: '10px !important',
            borderStyle: 'none'
          },
          [MOBILE_VIEWPORT_MEDIA]: {
            '& > button': {
              height: '40px !important',
              width: '40px !important'
            }
          }
        }}
      />
    </NotificationContainer>
  )
}

Notifications.displayName = 'Notifications'
Notifications.propTypes = {
  backgroundColor: PropTypes.string,
  color: PropTypes.string,
  closeBackgroundColor: PropTypes.string,
  closeBorderColor: PropTypes.string
}
Notifications.defaultProps = {
  backgroundColor: '#111111',
  color: '#ffffff',
  closeBackgroundColor: '',
  closeBorderColor: ''
}
