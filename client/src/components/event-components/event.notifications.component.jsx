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

// Asset imports
import XSVG from '../../assets/svgs/x.svg?react'
// Components
import Button from '../core-components/button.component.jsx'

const NotificationContainer = styled.div`
  /* Box Behavior */
  display:  grid;
  position: fixed;

  grid-template-columns: 60px 1fr 60px;

  align-items: center;
  
  /* Prop Configurable Coloring */
  background-color: ${props => props.backgroundColor};
  color:            ${props => props.color};
  
  /* Positioning and Indexing */
  left:      50%;
  transform: translate(-50%, 0);
  z-index:   9999999;

  /* Size Limitations */
  min-width:  400px;
  min-height: 70px;
  
  /* Border Definitions */
  border-radius: 999px;
  border-color:  ${props => props.borderColor};
  border-width:  2px;
  border-style:  solid;

  /* Notification Drop-Shadow */
  -webkit-filter: drop-shadow(0px 4px 1px rgba(0, 0, 0, 0.04));
  filter:         drop-shadow(0px 4px 1px rgba(0, 0, 0, 0.04));

  /* Displays and Hides Notification Panel */
  transition: bottom 0.25s ease, opacity 0.25s ease;
  bottom:     ${props => props.shown ? '75' : '-150'}px;
  opacity:    ${props => props.shown ? '1' : '0'};
`

const IconContainer = styled.div`
  width:           50px;
  height:          50px;
  display:         flex;
  justify-content: center;
  align-items:     center;
  border-radius:   0px;
  margin-left:     auto;
  
  & > svg {
    height: 22px;
    width:  22px;
  }
`

const TextContainer = styled.div`
  padding:   0 5px;
  max-width: 500px;
  
  & > div:nth-child(1){
    margin-top: 10px;
    font-size:  12px;
    font-weight: 600;
  }
  & > div:nth-child(2){
    margin-top:    5px;
    margin-bottom: 10px;
    font-size:     15px;
    opacity:       0.5;
  }
`

// Custom react-hook for easy state management
const useNotificationHook = () => {
  const [show, setShow] = useState(false)
  const [title, setTitle] = useState()
  const [icon, setIcon] = useState()
  const [message, setMessage] = useState()
  const [color, setColor] = useState()

  return [
    show, setShow,
    title, setTitle,
    icon, setIcon,
    message, setMessage,
    color, setColor
  ]
}

/* Notification handling and placement on parent component */
export default
function Notifications () {
  const DELAY_IN_SECONDS = 5 * 1000
  const hideTimeoutRef = useRef(null)

  const theme = useContext(ThemeContext)

  const [
    show, setShow,
    title, setTitle,
    icon, setIcon,
    message, setMessage,
    color, setColor
  ] = useNotificationHook()

  /* Sets the state of the notification and displays it: Implements a timeout */
  const handleNotification = (title, message, icon, color) => {
    /* Defining Essential Fields */
    setTitle(title)
    setMessage(message)
    setIcon(icon)
    setColor(color)

    /* Show the user the message */
    setShow(true)

    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current)

    /* After timeout, set it to not show and clear notification contents */
    hideTimeoutRef.current = setTimeout(() => setShow(false), DELAY_IN_SECONDS)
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

  return (
    <NotificationContainer
      shown={show}
      backgroundColor ={theme.deepSpaceBay}
      borderColor ={color}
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
        onClick ={() => setShow(false)}
        contents={<>
          <XSVG
            style={{
              height: 15,
              width: 15
            }}
          />
        </>}
        sx={{
          marginRight: 'auto',
          '& > button': {
            height: '50px !important',
            width: '50px !important',
            backgroundColor: theme.deepSpaceBay,
            borderRadius: '0px !important',
            borderStyle: 'none'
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
