// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name NavigatorView
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

/* React & Style Imports */
import React, { useEffect, useState, useContext, useMemo, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate, Outlet, useLocation } from 'react-router-dom'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { clearAllCookies, getCookie } from '../../scripts/authCookies.js'

import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
import { DemoContent } from '../../misc/demo_data/data.js'

import { LogErr } from '../../_ps_modules_/LogMessage_t.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'

import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import { clearLocalStorage, humanReadableIdConvert } from '../../scripts/global.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import MobileRouteFrame from '../../components/core-components/mobile-route-frame.component.jsx'
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'
import { NavigatorContext } from '../../state_management/contexts/NavigatorContext.js'
import HomeView from './home.view.jsx'
import FeedView from './feed.view.jsx'
import ChatView from './chat.view.jsx'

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

const ContentViewport = styled.div`
  height: 100%;
  width: 100%;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
`

const getCachedRouteKey = (pathname, isMobileViewport) => {
  if (pathname === '/app/home') return isMobileViewport ? 'home' : 'streams'
  if (pathname === '/app/streams') return 'streams'
  if (pathname === '/app/groups') return 'groups'
  if (pathname === '/app/chat' || pathname.startsWith('/app/chat/')) return 'chat'
  return undefined
}

const getRouteChatId = (pathname) => {
  if (!pathname.startsWith('/app/chat/')) return ''
  return pathname.replace('/app/chat/', '').split('/')[0] || ''
}

export default
function NavigatorView () {
  // Context/Navigate
  const navigate = useNavigate()
  const location = useLocation()
  const theme = useContext(ThemeContext)
  const isMobileViewport = useMobileViewport()

  // Redux
  const { userState, clearUserState } = useUserReduxState()
  const { clearPreferencesState } = usePreferencesReduxState()

  // State
  const [streamContent, setStreamContent] = useState([])
  const [groupContent, setGroupContent] = useState([])
  const [streamUsers, setStreamUsers] = useState([])
  const [groupUsers, setGroupUsers] = useState([])
  const [streamCursor, setStreamCursor] = useState(null)
  const [groupCursor, setGroupCursor] = useState(null)
  const [contentOpenedData, setContentOpenedData] = useState(undefined)

  const cachedRouteKey = getCachedRouteKey(location.pathname, isMobileViewport)
  const routeChatId = getRouteChatId(location.pathname)
  const combinedContent = useMemo(() => [...streamContent, ...groupContent], [streamContent, groupContent])
  const combinedUsers = useMemo(() => [...streamUsers, ...groupUsers], [streamUsers, groupUsers])

  useEffect(() => {
    if (!isMobileViewport && location.pathname === '/app/home') {
      navigate('/app/streams', { replace: true })
    }
  }, [isMobileViewport, location.pathname, navigate])

  // References
  const userStateRef = useRef({})
  const streamContentRef = useRef([])
  const groupContentRef = useRef([])
  const streamUsersRef = useRef([])
  const groupUsersRef = useRef([])
  const contentRef = useRef([])
  const contentOpenedRef = useRef(null)
  const isContentOpenedRef = useRef(false)

  // Ref updates
  useEffect(() => { contentOpenedRef.current = !!contentOpenedData}, [contentOpenedData])
  useEffect(() => { isContentOpenedRef.current = !!contentOpenedData}, [contentOpenedData])
  useEffect(() => { userStateRef.current = userState}, [userState])
  useEffect(() => { streamContentRef.current = streamContent }, [streamContent])
  useEffect(() => { groupContentRef.current = groupContent }, [groupContent])
  useEffect(() => { streamUsersRef.current = streamUsers }, [streamUsers])
  useEffect(() => { groupUsersRef.current = groupUsers }, [groupUsers])
  useEffect(() => { contentRef.current = combinedContent }, [combinedContent])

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
        const updateUserSet = (currentUsers, setCurrentUsers) => {
          const currentSet = structuredClone(currentUsers)
          const foundUserRef = currentSet?.find(doc => humanReadableIdConvert(doc._id) === humanReadableIdConvert(_id))
          if (!foundUserRef) return

          foundUserRef.status.permissions.level = permissionsLevel
          setCurrentUsers(currentSet)
        }

        updateUserSet(streamUsersRef.current, setStreamUsers)
        updateUserSet(groupUsersRef.current, setGroupUsers)
      }
    }
    const handleContentPermsAck = ({ _id, permissionsLevel }) => {
      // Disconnect logic
      const isContentActivelyOpened = humanReadableIdConvert(isContentOpenedRef?.current?._id) === humanReadableIdConvert(_id)
      const isSuspension = permissionsLevel < 0

      if (isSuspension)
      {
        // Navigate accordingly
        if (isContentActivelyOpened)
        {
          // Update state
          setContentOpenedData(undefined)

          // Notify of event
          emitNotificationEvent(
            'Content Suspended',
            'Uh oh. Looks like the content you were in was suspended and can no-longer be used... Carry on.',
            <ShieldSVG style={{ fill: theme.textino }}/>,
            'red')

          // Reroute to navigator
          navigate('/app')
        }

        // Purge suspended content from state
        const isContentPresentInState = contentRef?.current?.find(doc => humanReadableIdConvert(doc?._id) === humanReadableIdConvert(_id))
        if (isContentPresentInState) {
          setStreamContent(prev => prev?.filter(doc => humanReadableIdConvert(doc?._id) !== humanReadableIdConvert(_id)))
          setGroupContent(prev => prev?.filter(doc => humanReadableIdConvert(doc?._id) !== humanReadableIdConvert(_id)))
        }
      }
    }

    SESSION_SOCKET?.on('set-perms#user-ack', handleUserPermsAck)
    SESSION_SOCKET?.on('set-perms#content-ack', handleContentPermsAck)

    return () => {
      SESSION_SOCKET?.off('set-perms#user-ack', handleUserPermsAck)
      SESSION_SOCKET?.off('set-perms#content-ack', handleContentPermsAck)
    }
  }, [])

  // Application-level socket-connection logic
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE === 'LIVE') {
      if (!getCookie('ajwt')) {
        LogErr('Client', 'feed.view.jsx', 'No AJWT available to process requests.')
        emitNotificationEvent('Uh oh', 'No access token available. Resetting.')
        navigate('/login')
      }

      // Ensuring connection is established
      // Note: Connection is made at app mount level
      if (!SESSION_SOCKET?.socket?.connected) {
        SESSION_SOCKET?.socket?.connect()
      }
    } else if (process.env.REACT_APP_DATA_MODE === 'MOCK') {
      setStreamContent(DemoContent)
      setGroupContent(DemoContent)
    }
  }, [])

  const buildNavigatorValue = ({
    content,
    users,
    cursor,
    setContent,
    setUsers,
    setCursor
  }) => ({
    // queried users/contents
    users,
    content,
    // selected content state
    contentData: contentOpenedData,
    // callbacks
    setContentOpenedData,
    setContent,
    setUsers,
    // make sure cursor persists - prevents moot pulls on content unmount for content render
    cursor,
    setCursor
  })

  const streamNavigatorValue = useMemo(() => buildNavigatorValue({
    content: streamContent,
    users: streamUsers,
    cursor: streamCursor,
    setContent: setStreamContent,
    setUsers: setStreamUsers,
    setCursor: setStreamCursor
  }), [contentOpenedData, streamContent, streamCursor, streamUsers])

  const groupNavigatorValue = useMemo(() => buildNavigatorValue({
    content: groupContent,
    users: groupUsers,
    cursor: groupCursor,
    setContent: setGroupContent,
    setUsers: setGroupUsers,
    setCursor: setGroupCursor
  }), [contentOpenedData, groupContent, groupCursor, groupUsers])

  const combinedNavigatorValue = useMemo(() => buildNavigatorValue({
    content: combinedContent,
    users: combinedUsers,
    cursor: null,
    setContent: setStreamContent,
    setUsers: setStreamUsers,
    setCursor: setStreamCursor
  }), [combinedContent, combinedUsers, contentOpenedData])

  const persistentRoutePanes = useMemo(() => [
    {
      key: 'home',
      render: () => (
        <NavigatorContext.Provider value={combinedNavigatorValue}>
          <HomeView/>
        </NavigatorContext.Provider>
      )
    },
    {
      key: 'streams',
      render: () => (
        <NavigatorContext.Provider value={streamNavigatorValue}>
          <FeedView mode='streams'/>
        </NavigatorContext.Provider>
      )
    },
    {
      key: 'groups',
      render: () => (
        <NavigatorContext.Provider value={groupNavigatorValue}>
          <FeedView mode='groups'/>
        </NavigatorContext.Provider>
      )
    },
    {
      key: 'chat',
      render: () => (
        <NavigatorContext.Provider value={combinedNavigatorValue}>
          <ChatView routeChatId={routeChatId}/>
        </NavigatorContext.Provider>
      )
    }
  ], [combinedNavigatorValue, groupNavigatorValue, routeChatId, streamNavigatorValue])

  return (<>
    <div style={{ height: '100%', width: '100%', position: 'relative' }}>
      <Container id='navigator_container'>
        <ContentViewport>
          {cachedRouteKey
            ? (
              <MobileRouteFrame panes={persistentRoutePanes}/>
            )
            : (
              <NavigatorContext.Provider value={combinedNavigatorValue}>
                <MobileRouteFrame>
                  <Outlet/>
                </MobileRouteFrame>
              </NavigatorContext.Provider>
            )
          }
        </ContentViewport>
      </Container>
    </div>
  </>)
}
