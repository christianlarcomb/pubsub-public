// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name CardsView
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

/* React & Style Imports */
import React, { createContext, useEffect, useState, useContext, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate, Outlet } from 'react-router-dom'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { clearAllCookies, getCookie } from '../../scripts/authCookies.js'

import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
import { DemoCards } from '../../misc/demo_data/data.js'

import { LogErr } from '../../_ps_modules_/LogMessage_t.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'

import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import { clearLocalStorage, humanReadableIdConvert } from '../../scripts/global.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'

/* Styled Containers */
const Container = styled.div`
  padding: 0;
  overflow: hidden;
  height: 100%;
  width: 100%;
  display: flex;
  position: absolute;
  z-index: 0;
`

const CardViewport = styled.div`
  height: 100%;
  width: 100%;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
`

// context api
const NavigatorContext = createContext()
export const useNavigator = () => useContext(NavigatorContext)

export default
function NavigatorView () {
  // Context/Navigate
  const navigate = useNavigate()
  const theme = useContext(ThemeContext)

  // Redux
  const { userState, clearUserState } = useUserReduxState()
  const { clearPreferencesState } = usePreferencesReduxState()

  // State
  const [cards, setCards] = useState([])
  const [users, setUsers] = useState([])
  const [cursor, setCursor] = useState(null)
  const [cardOpenedData, setCardOpenedData] = useState(undefined)

  // References
  const userStateRef = useRef({})
  const cardsRef = useRef([])
  const usersRef = useRef([])
  const cardOpenedRef = useRef(null)
  const isCardOpenedRef = useRef(false)

  // Ref updates
  useEffect(() => { cardOpenedRef.current = !!cardOpenedData}, [cardOpenedData])
  useEffect(() => { isCardOpenedRef.current = !!cardOpenedData}, [cardOpenedData])
  useEffect(() => { userStateRef.current = userState}, [userState])
  useEffect(() => { cardsRef.current = cards }, [cards])
  useEffect(() => { usersRef.current = users }, [users])

  // Application-level Moderation Event Listening
  useEffect(() => {
    const handleUserPermsAck = ({ _id, permissionsLevel }) => {
      const isSelf = userStateRef?.current?.uuid === _id
      const isSuspension = permissionsLevel < 0

      // Handle Rendering if Self-Suspended
      if (isSelf)
      {
        if (isSuspension) 
        {
          // Notify of event
          emitNotificationEvent(
            'User Suspended', 
            'Uh uh. Looks like the you were suspended. Better luck next time!', 
            <ShieldSVG style={{ fill: theme.textino }}/>, 
            'red')
          // Reroute to index
          // Note: doing this will cause leave event to take place and it will reflect for others
          navigate('/')
          // Clear all cookies and localStorage
          setTimeout(() => clearAllCookies(), 0) 
          clearLocalStorage()
          // Clear redux state
          clearUserState()
          clearPreferencesState()
        }

      // Someone else had update
      } else {
        // If user is already present in state - update it
        const currentSet = structuredClone(usersRef.current)
        const foundUserRef = currentSet?.find(doc => humanReadableIdConvert(doc._id) === humanReadableIdConvert(_id))
        if (foundUserRef) {
          foundUserRef.status.permissions.level = permissionsLevel
          setUsers(currentSet)
        }
      }
    }
    const handleCardPermsAck = ({ _id, permissionsLevel }) => {
      // Disconnect logic
      const isCardActivelyOpened = humanReadableIdConvert(isCardOpenedRef?.current?._id) === humanReadableIdConvert(_id)
      const isSuspension = permissionsLevel < 0

      if (isSuspension)
      {
        // Navigate accordingly
        if (isCardActivelyOpened) 
        {
          // Update state
          setCardOpenedData(undefined)

          // Notify of event
          emitNotificationEvent(
            'Card Suspended', 
            'Uh oh. Looks like the card you were in was suspended and can no-longer be used... Carry on.', 
            <ShieldSVG style={{ fill: theme.textino }}/>, 
            'red')

          // Reroute to navigator
          navigate('/app')
        }

        // Purge suspended cards from state
        const isCardPresentInState = cardsRef?.current?.find(doc => humanReadableIdConvert(doc?._id) === humanReadableIdConvert(_id))
        if (isCardPresentInState) {
          setCards(prev => prev?.filter(doc => humanReadableIdConvert(doc?._id) !== humanReadableIdConvert(_id)))
        }
      }
    }

    SESSION_SOCKET?.on('set-perms#user-ack', handleUserPermsAck)
    SESSION_SOCKET?.on('set-perms#card-ack', handleCardPermsAck)

    return () => {
      SESSION_SOCKET?.off('set-perms#user-ack', handleUserPermsAck)
      SESSION_SOCKET?.off('set-perms#card-ack', handleCardPermsAck)
    }
  }, [])

  // Application-level socket-connection logic
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE === 'LIVE') {
      if (!getCookie('ajwt')) {
        LogErr('Client', 'cards.view.jsx', 'No AJWT available to process requests.')
        emitNotificationEvent('Uh oh', 'No access token available. Resetting.')
        navigate('/account-portal')
      }

      // Ensuring connection is established
      // Note: Connection is made at app mount level
      if (!SESSION_SOCKET?.socket?.connected) {
        SESSION_SOCKET?.socket?.connect()
      }
    } else if (process.env.REACT_APP_DATA_MODE === 'MOCK') {
      setCards(DemoCards)
    }
  }, [])

  return (<>
    <div style={{ height: '100%', width: '100%', position: 'relative' }}>
      <Container id='navigator_container'>
        <CardViewport>
          {/* Providing Card and Cards Data via React Context */}
          <NavigatorContext.Provider value={{
            // queried users/cards
            users: users,
            cards: cards,
            // selected card state
            cardData: cardOpenedData,
            // callbacks
            setCardOpenedData, // cards selects a card for view
            setCards, // child-components manage parent state
            setUsers, // ditto

            // make sure cursor persists - prevents moot pulls on cards unmount for card render
            cursor, setCursor
          }}>
            <Outlet/>
          </NavigatorContext.Provider>
        </CardViewport>
      </Container>
    </div>
  </>)
}
