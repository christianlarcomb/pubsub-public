// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */

/**
 * @name StreamView
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

// imports
import React, { useEffect, useState, useRef, useContext, useCallback, useLayoutEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate, useParams } from 'react-router-dom'
import { useNavigator } from '../../state_management/contexts/NavigatorContext.js'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { Portal } from 'react-portal'

/* Core-Components */
import Button from '../../components/core-components/button.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'
import AppLogoAccessMode from '../../components/core-components/app-logo-access-mode.component.jsx'

/* Content Navbar */
// components
import InfoPanel       from '../../components/core-components/info-panel.component.jsx'
import ContentStages      from '../../components/core-components/content-stages.component.jsx'
import { StreamStudioSessionProvider } from '../../components/core-components/stream-studio-session.context.jsx'
import LiveChatGroup from '../../components/core-components/livechat.group.component.jsx'
import LiveChatStream from '../../components/core-components/livechat.stream.component.jsx'

// demo data
import { DemoContent, DemoMessages, DemoMembers } from '../../misc/demo_data/data.js'
import { CHAT_SOCKET, SESSION_SOCKET, STREAM_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { useMedia } from '../../state_management/contexts/MediaContextProvider.js'
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'
import MobilePanelPager from '../../components/core-components/mobile-panel-pager.component.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

// icons
import ShieldIcon from '../../assets/svgs/shield-solid.svg?react'
import LeftPanelIcon from '../../assets/svgs/left-panel-toggle.svg?react'
import MiddlePanelIcon from '../../assets/svgs/middle-panel-toggle.svg?react'
import RightPanelIcon from '../../assets/svgs/right-panel-toggle.svg?react'
import ExitIcon from '../../assets/svgs/exit.svg?react'

const LeftPanelStyled = styled(LeftPanelIcon)`
  height: 15px;

  & > rect:nth-child(1) {
    opacity: ${props => props?.toggled ? 1 : 0.5};
  }
`
const MiddlePanelStyled = styled(MiddlePanelIcon)`
  height: 15px;

  & > rect {
    opacity: ${props => props?.toggled ? 1 : 0.5};
  }
`
const RightPanelStyled = styled(RightPanelIcon)`
  height: 15px;

  & > rect:nth-child(2) {
    opacity: ${props => props?.toggled ? 1 : 0.5};
  }
`
const Container = styled.div`
  height: calc(100% - 20px);
  width: calc(100% - 20px);

  padding: 10px;

  display: flex;
  gap: 10px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 100%;
    width: 100%;
    padding: 0;
    gap: 0;
  }
`

const SplitShell = styled.div`
  flex: 1 1 auto;
  min-width: 0;
`

const mobilePanelVoidBackground = props => `
  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    background-color: ${props.theme.void};
  }
`

const mobilePanelVoidShellBackground = props => `
  ${mobilePanelVoidBackground(props)}

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    & > div {
      background-color: ${props.theme.void};
    }
  }
`

const MobilePanelVoidShell = styled.div`
  display: contents;
  height: 100%;
  width: 100%;

  ${mobilePanelVoidShellBackground}

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: block;
  }
`

const NavBarContainer = styled.div`
  display: flex;
  height:  100%;
  width:   calc(100% - 20px);
  justify-content: space-between;
  align-items: center;
  padding: 0 10px 0 10px;

  -webkit-user-select: none; /* chrome/safari */
  -moz-user-select: none;    /* firefox */
  -ms-user-select: none;     /* ie/edge */
  user-select: none;         /* modern browsers */

  section {
    display: flex;

    div {
      margin: 0 8px;
    }
  }
`

function SplitPane({
  min = 360,          // left min
  max = Infinity,     // left max
  initial = 330,      // right start width
  rightMin = 300,     // right min
  handleW = 4,        // visual handle width
  showLeft = true,
  showRight = true,
  left,
  right,
}) {
  const theme = useContext(ThemeContext)
  const ref = useRef(null)
  const [rightSize, setRightSize] = useState(initial)

  // when either side is hidden, separator consumes 0 space
  const effectiveHandleW = (showLeft && showRight) ? handleW : 0

  const clampRight = useCallback((proposed) => {
    const total = ref.current?.clientWidth ?? proposed
    if (!showRight) return 0

    // left visible → keep left ≥ min; left max if provided
    const rightMaxIfLeftShown = Math.max(0, total - min - effectiveHandleW)
    let rightMinBoundIfLeftShown = rightMin
    if (isFinite(max)) rightMinBoundIfLeftShown = Math.max(rightMinBoundIfLeftShown, total - effectiveHandleW - max)

    if (!showLeft) {
      // left hidden → right can take full width
      const rightMax = total // no handle in layout when hidden (effectiveHandleW already 0)
      const rightMinBound = Math.min(rightMin, rightMax) // guard tiny containers
      return Math.max(rightMinBound, Math.min(rightMax, proposed))
    }

    // both shown
    return Math.max(rightMinBoundIfLeftShown, Math.min(rightMaxIfLeftShown, proposed))
  }, [showLeft, showRight, min, max, rightMin, effectiveHandleW])

  const enforceMins = useCallback(() => {
    if (!ref.current || !showRight) return
    setRightSize(s => clampRight(s))
  }, [clampRight, showRight])

  // init + respond to visibility/constraints
  useLayoutEffect(() => {
    const total = ref.current?.clientWidth ?? 0
    if (!showRight) setRightSize(0)
    else if (!showLeft) setRightSize(clampRight(Math.max(initial, rightMin, Math.min(total, initial))))
    else setRightSize(clampRight(Math.max(initial, rightMin)))

    const ro = new ResizeObserver(() => {
      setRightSize(s => clampRight(s))
      requestAnimationFrame(enforceMins)
    })
    if (ref.current) ro.observe(ref.current)
    return () => ro.disconnect()
  }, [showLeft, showRight, rightMin, initial, clampRight, enforceMins])

  useLayoutEffect(() => { enforceMins() }, [enforceMins])

  const startDrag = useCallback((e) => {
    if (!(showLeft && showRight)) return
    const startX = e.clientX ?? e.touches?.[0]?.clientX
    const start = rightSize
    const onMove = (ev) => {
      const x = ev.clientX ?? ev.touches?.[0]?.clientX
      if (typeof x !== 'number') return
      const dx = x - startX
      setRightSize(clampRight(start - dx)) // dragging right decreases right pane
    }
    const stop = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', stop)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', stop)
      enforceMins()
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', stop)
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', stop)
  }, [rightSize, clampRight, enforceMins, showLeft, showRight])

  const reset = () => {
    if (!showRight) return setRightSize(0)
    if (!showLeft) {
      setRightSize(clampRight(Math.max(initial, rightMin)))
    } else {
      setRightSize(clampRight(Math.max(initial, rightMin)))
    }
    requestAnimationFrame(enforceMins)
  }

  return (
    <div
      ref={ref}
      style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden', userSelect: 'none' }}
    >
      {/* left stays mounted, collapses when hidden */}
      <div
        style={{
          flex: showLeft ? '1 1 0' : '0 0 auto',
          width: showLeft ? undefined : 0,
          minWidth: showLeft ? min : 0,
          maxWidth: showLeft && isFinite(max) ? max : undefined,
          visibility: showLeft ? 'visible' : 'hidden',
          pointerEvents: showLeft ? 'auto' : 'none',
          overflow: 'hidden',
          border: `2px solid ${theme.atmosphericBay}`,
          borderRadius: '18px',
          boxSizing: 'border-box'
        }}
      >
        {left}
      </div>

      {/* separator only when both visible */}
      {showLeft && showRight && (
        <div
          role='separator'
          aria-orientation='vertical'
          tabIndex={0}
          title='drag to resize • double-click to reset'
          onDoubleClick={reset}
          onMouseDown={startDrag}
          onTouchStart={startDrag}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') setRightSize(s => clampRight(s + 16))
            if (e.key === 'ArrowRight') setRightSize(s => clampRight(s - 16))
            requestAnimationFrame(enforceMins)
          }}
          style={{
            borderRadius: '18px',
            flex: '0 0 auto',
            width: handleW,
            cursor: 'col-resize',
            touchAction: 'none',
            backgroundColor: theme.atmosphericBay,
            margin: 'auto 5px',
            height: '50%',
          }}
        />
      )}

      {/* right stays mounted, collapses when hidden; expands when left hidden */}
      <div
        style={{
          flex: showLeft ? '0 0 auto' : '1 1 0',
          width: showRight ? (showLeft ? rightSize : '100%') : 0,
          minWidth: showRight ? rightMin : 0,
          visibility: showRight ? 'visible' : 'hidden',
          pointerEvents: showRight ? 'auto' : 'none',
          overflow: 'hidden',
          border: `2px solid ${theme.atmosphericBay}`,
          borderRadius: '18px',
          boxSizing: 'border-box',
        }}
      >
        {right}
      </div>
    </div>
  )
}

export default
function StreamView () {
  const { REACT_APP_DATA_MODE } = process.env

  const theme = useContext(ThemeContext)
  const isMobileViewport = useMobileViewport()

  const { stopAll: stopAllMedia } = useMedia()

  // User state
  const { userState } = useUserReduxState()

  // useState Hooks
  const [messages, setMessages] = useState([]) // Managed Messages Buffer
  const [userDocs, setUserDocs] = useState([]) // Manage user documents
  const [connectedUUIDs, setConnectedUUIDs] = useState(new Set([])) // Currently connected user ids (set ensuring uniqueness)
  const [_impressionCount, setImpressionCount] = useState(0) // Chat impression count
  const [_logs, setLogs] = useState()
  const [metaData, setMetaData] = useState() // Used to determine original poster (OP)
  const [streamSocketJoined, setStreamSocketJoined] = useState(true)
  const [streamPresenceAck, setStreamPresenceAck] = useState(null)
  const [chatSocketJoined, setChatSocketJoined] = useState(false)

  const [showLeftPanel, setShowLeftPanel] = useState(false)
  const [showMiddlePanel, setShowMiddlePanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(true)
  const [mobilePanelIndex, setMobilePanelIndex] = useState(1)

  // useParams Hook
  const { contentId } = useParams()
  const { content, contentData, setContentOpenedData } = useNavigator()
  const navigate = useNavigate()
  const activeContentData = React.useMemo(() => {
    if (REACT_APP_DATA_MODE !== 'MOCK') return contentData

    const requestedContentId = humanReadableIdConvert(contentId)
    if (!requestedContentId) return contentData

    const matchedContextContent = (content || []).find(content => humanReadableIdConvert(content?._id) === requestedContentId)
    const matchedDemoContent = DemoContent.find(content => humanReadableIdConvert(content?._id) === requestedContentId)

    return matchedContextContent || matchedDemoContent || contentData
  }, [REACT_APP_DATA_MODE, contentData, contentId, content])
  const activeContentType = activeContentData?.preferences?.content?.type
  const isStreamContent = activeContentType === 'stream'

  const streamSessionContentKey = humanReadableIdConvert(activeContentData?._id)

  // useRef Hooks
  const messagesRef = useRef([])
  const userDocsRef = useRef([])
  const pendingDataPullSet = useRef([])
  const pendingDocUpdateSet = useRef([])
  const disconnectedRef = useRef(false)

  // Monitoring message stage for useRef hook
  useEffect(() => { messagesRef.current = messages }, [messages])
  useEffect(() => { userDocsRef.current = userDocs }, [userDocs])

  const ACK_TIMEOUT_MS = 10_000
  function emitAck(socket, event, payload) {
    return new Promise((resolve, reject) => {
      if (!socket?.isConnected) return reject(new Error('Not connected to service...'))
      const timer = setTimeout(() => reject(new Error('Ack timeout...')), ACK_TIMEOUT_MS)
      socket?.emit(event, payload, (ack) => {
        clearTimeout(timer)
        resolve(ack)
      })
    })
  }

  const handleUserJoin = async  () => {
    if (REACT_APP_DATA_MODE !== 'LIVE') return

    try {
      // 1. Ensure Session is connected + authenticate/join content (gatekeeper)
      if (!SESSION_SOCKET?.socket?.connected) await SESSION_SOCKET?.connect()

      // Useful vars
      const contentId = humanReadableIdConvert(activeContentData?._id)
      const contentType = activeContentData?.preferences?.content?.type
      const isStream = contentType === 'stream'

      // 1a. Session join (disconnects existing sessions, sets readiness flags)
      // Note: Session is the gatekeeper for all content joins. It will disconnect existing sessions and set readiness flags for Chat/Stream.
      const sessionAck = await emitAck(SESSION_SOCKET, 'join#content', { contentId })
      if (!sessionAck?.success) throw new Error('Failed to authorize join')

      // 2. Now connect to Chat/Stream sockets based on content type (post-authentication)
      if (!CHAT_SOCKET?.socket?.connected) await CHAT_SOCKET?.connect() // Note: Chat is always joined for all content types.
      if (isStream && !STREAM_SOCKET?.socket?.connected) await STREAM_SOCKET?.connect() // Note: Restrict join to stream-only content.

      // 3. Perform individual joins based on content type

      // 3a. Join Chat (all content types have chat)
      // Note: We always join Chat for all content types.
      {
        const chatAck = await emitAck(CHAT_SOCKET, 'join#chat', { contentId })
        if (!chatAck?.success) throw new Error('Failed to join Chat')
        setChatSocketJoined(chatAck?.success)

        const { logs, messages, meta } = chatAck.data || {}
        setMetaData(meta)
        setMessages(messages)
        setLogs(logs)
      }

      // 3b. Join Stream if content type is stream
      if (isStream) {
        const streamAck = await emitAck(STREAM_SOCKET, 'join#stream', { contentId })
        if (!streamAck?.success) {
          // throw only-if not a watch-seconds err
          // watch-seconds just prevents join if invalid time and is not a critical err
          const invalidWatchSeconds = streamAck?.errors?.some(err => err?.code === 'depleted-watch-seconds')
          if (!invalidWatchSeconds) { throw new Error('Failed to join content via Stream') }
        }

        // leverage this to determine whether or not to render portal
        // NOTE: If this is FALSE and the panel rendered - it is IMPLIED to be a watch-seconds err. No need for extra state.
        //       Just render watch-seconds needed.
        setStreamSocketJoined(streamAck?.success)
        setStreamPresenceAck(streamAck?.success ? streamAck : null)
        setShowMiddlePanel(streamAck?.success)
      }

    } catch (err) {
      navigate('/app')
      emitNotificationEvent('Uh oh...', err?.message || 'Failed to join Content')
    }
  }

  const handleLocalContentCleanup = () => {
    if (REACT_APP_DATA_MODE !== 'LIVE') return

    // Clear state
    setMetaData(undefined)
    setMessages([])
    setUserDocs([])
    setLogs([])
    setConnectedUUIDs(new Set([]))
    setStreamPresenceAck(null)
    setImpressionCount(0)
  }

  const handleUserDisconnect = () => {
    if (REACT_APP_DATA_MODE !== 'LIVE') return
    if (disconnectedRef.current) return
    disconnectedRef.current = true

    setStreamSocketJoined(false)

    // Content-level teardown:
    // 1) Stop all local capture/consumption (also emits `disconnect#streams` to teardown mediasoup peer)
    // 2) Then leave Chat/Stream rooms to update impressions + locals server-side
    ;(async () => {
      try { await stopAllMedia?.() } catch {}
      SESSION_SOCKET?.emit('leave#content')
      CHAT_SOCKET?.emit('leave#chat')
      STREAM_SOCKET?.emit('leave#stream')
    })()

    // Always clear local UI state
    handleLocalContentCleanup()
  }

  const handleContentDataFetch = () => {
    if (REACT_APP_DATA_MODE !== 'LIVE') return

    // Perform socket connection if not established already
    if (!SESSION_SOCKET?.socket?.connected) { SESSION_SOCKET?.connect() }
    // Retrieve ID via URL
    const _id = humanReadableIdConvert(contentId)
    // Fetch the chat data
    SESSION_SOCKET?.emit('query#content', { query: { _id } }, (data) => {
      // Attempt to fetch data
      setContentOpenedData(data)
    })
  }

  const handleClose = () => {
    handleUserDisconnect()
    navigate('/app')
    setContentOpenedData(undefined)
  }

  // User possibly joined directly with no Content data avail - pull it.
  useEffect(() => { if (!activeContentData && REACT_APP_DATA_MODE === 'LIVE') handleContentDataFetch() }, [activeContentData])

  // Make sure Chat/Stream sockets are joined given the Content.
  useEffect(() => { (async () => {
    const isContentInfoAvail = !!activeContentData
    const isSocketsConnected = chatSocketJoined && streamSocketJoined
    if (!isSocketsConnected && isContentInfoAvail) await handleUserJoin()
  })() }, [activeContentData?._id])

  // Demo mode mount - populate with random member and message data
  useEffect(() => {
    if (REACT_APP_DATA_MODE === 'MOCK') {
      // Data validation checks not required
      // Setting messages and members to demo data
      setMessages(DemoMessages)
      setUserDocs(DemoMembers)
    }
  }, [REACT_APP_DATA_MODE, activeContentData?._id])

  useEffect(() => {
    if (REACT_APP_DATA_MODE !== 'MOCK') return
    if (!activeContentData) return

    const isRouteContentAlreadyActive = humanReadableIdConvert(contentData?._id) === humanReadableIdConvert(activeContentData?._id)
    if (!isRouteContentAlreadyActive) setContentOpenedData(activeContentData)
  }, [REACT_APP_DATA_MODE, activeContentData, contentData?._id, setContentOpenedData])

  // Closing Content on Escape Key
  useEffect(() => {
    const handleKeyPress = (e) => {
      if (e.code === 'Escape') {
        handleUserDisconnect()
        navigate('/app')
      }
    }

    document.addEventListener('keydown', handleKeyPress)

    return () => {
      document.removeEventListener('keydown', handleKeyPress)
    }
  }, [])

  // SESSION | Listen:
  // - User Update
  // - Content Update
  // - Device Switch
  useEffect(() => {
    const handleSessionUpdateUser = ({ data }) => {
      const foundUserIdx = userDocsRef?.current?.findIndex(doc => humanReadableIdConvert(doc?._id) === humanReadableIdConvert(data?._id))

      if (foundUserIdx === -1) {
        setUserDocs(prev => [...prev, data])
        return
      }

      userDocsRef.current[foundUserIdx] = data
      setUserDocs([...userDocsRef?.current])
    }
    const handleSessionUpdateContent = ({ data }) => {
      setContentOpenedData(data)

      const isContentSuspended = data?.status?.permissions?.level === -1
      if (!isContentSuspended) return

      emitNotificationEvent('Content unavailable', 'This content is no longer available.', <ShieldIcon/>, 'red')
      try { stopAllMedia?.() } catch {}
      handleLocalContentCleanup()
      navigate('/app')
    }
    const handleDeviceSwitch = ({ reason }) => {
      emitNotificationEvent('Switched devices', reason || 'This content was opened on another device.', <ShieldIcon/>, theme._p_blue)
      try { stopAllMedia?.() } catch {}
      handleLocalContentCleanup()
      navigate('/app')
    }

    SESSION_SOCKET?.on('update#user-ack', handleSessionUpdateUser)
    SESSION_SOCKET?.on('update#content-ack', handleSessionUpdateContent)
    SESSION_SOCKET?.on('device-switch', handleDeviceSwitch)

    return () => {
      SESSION_SOCKET?.off('update#user-ack', handleSessionUpdateUser)
      SESSION_SOCKET?.off('update#content-ack', handleSessionUpdateContent)
      SESSION_SOCKET?.off('device-switch', handleDeviceSwitch)
    }
  }, [])

  // CHAT | Listen:
  // - Message Addition
  // - Join Content
  // - Leave Content
  // - Message Deletion
  // - Moderation Actions
  useEffect(() => {
    const handleCreateMessage = message => {
      setMessages([...messagesRef?.current, message?.data])
    }
    const handleJoinContent = ({ chat, user }) => {
      // Updating currently connect set
      setConnectedUUIDs(new Set(chat?.impressions?.uuids))
      // Update Impressions
      setImpressionCount(chat?.impressions?.count)
      // Update user docs
      setUserDocs(prev => {
        // Locate user in local storage if already present
        const userRef = prev?.find(us => us._id === user._id)
        // If present, update it within prev state, return updated prev state
        if (userRef) { Object.assign(userRef, user); return prev }
        // Otherwise, append to the set
        else { return [...prev, user] }
      })
    }
    const handleLeaveContent = ({ data }) => {
      const { connected_uuids } = data
      setConnectedUUIDs(new Set(connected_uuids))
    }
    const handleDeleteMessage = ({ data }) => {
      // Parse
      const { messageId } = data
      // Update message state to not include the specified message ID
      setMessages(prev => prev.filter(msg => humanReadableIdConvert(msg._id) !== humanReadableIdConvert(messageId)))
    }
    const handleModerateUser = ({ data }) => {
      const {
        form = {
          targetUUID,
          action,
          expiration
        }
      } = data

      const handleSelfSuspension = () => {
        // If self is the person suspended - navigate back
        const isSelfSuspended = humanReadableIdConvert(form?.targetUUID) === humanReadableIdConvert(userState?.uuid)

        // If self was suspended
        if (isSelfSuspended)
        {
          // Emit notification event to self
          emitNotificationEvent('Suspended', 'Looks like you were suspended! No problem. There are other content out there.', '', 'red')

          // Relocate user
          navigate('/app')
        }
      }

      const handle_MetaData_AddElement = (key) => {
        // Update meta-data state
        setMetaData(prev => ({
          ...prev,
          member_statuses: {
            ...prev.member_statuses,
            [key]: [...new Set([...(prev.member_statuses?.[key] || []), { uuid: form.targetUUID, expiration: form.expiration }])]
          }
        }))
      }

      const handle_MetaData_RemoveElement = (key) => {
        // Update meta-data state
        setMetaData(prev => ({
          ...prev,
          member_statuses: {
            ...prev.member_statuses,
            [key]: prev.member_statuses?.[key].filter(sus => humanReadableIdConvert(sus?.uuid) !== humanReadableIdConvert(form?.targetUUID))
          }
        }))
      }

      // Handle each moderation action
      form.action === 'SUSPEND'   && handleSelfSuspension()
      // Element management
      form.action === 'SUSPEND'   && handle_MetaData_AddElement('suspended')
      form.action === 'UNSUSPEND' && handle_MetaData_RemoveElement('suspended')
      //
      form.action === 'MOD'   && handle_MetaData_AddElement('moderator')
      form.action === 'UNMOD' && handle_MetaData_RemoveElement('moderator')
      //
      form.action === 'MUTE'   && handle_MetaData_AddElement('muted')
      form.action === 'UNMUTE' && handle_MetaData_RemoveElement('muted')
    }

    CHAT_SOCKET?.on('create#message-ack', handleCreateMessage)
    CHAT_SOCKET?.on('join#content-ack', handleJoinContent)
    CHAT_SOCKET?.on('leave#content-ack', handleLeaveContent)
    CHAT_SOCKET?.on('delete#message-ack', handleDeleteMessage)
    CHAT_SOCKET?.on('moderate#user-ack', handleModerateUser)

    return () => {
      CHAT_SOCKET?.off('create#message-ack', handleCreateMessage)
      CHAT_SOCKET?.off('join#content-ack', handleJoinContent)
      CHAT_SOCKET?.off('leave#content-ack', handleLeaveContent)
      CHAT_SOCKET?.off('delete#message-ack', handleDeleteMessage)
      CHAT_SOCKET?.off('moderate#user-ack', handleModerateUser)
    }
  }, [])

  const handleWatchSecondsDepleted = useCallback(() => {
    setStreamSocketJoined(false)
    setShowMiddlePanel(false)
  }, [])

  // STREAM | presence + watch-seconds edge handling live in StreamStudioSessionProvider

  // On component unmount - disconnect and cleanup state
  useEffect(() => {
    return () => {
      handleUserDisconnect()
    }
  }, [])

  // Adjust for live mode and demo mode - leverage chat socket connection for data
  const handleMessageSending = (message) => {
    if (message === '' || message === undefined) return

    if (REACT_APP_DATA_MODE === 'LIVE') {
      if (!CHAT_SOCKET?.socket?.connected) return console.log('Not connected anywhere...')

      // if poor response received - let the user know
      CHAT_SOCKET?.emit('create#message', { message }, ({ success, message }) => {
        if (!success) { emitNotificationEvent('Automod - Message Could Not Send', message, <ShieldIcon style={{ fill: theme.textino }}/>, theme._p_purple) }
      })
    } else {
      // mock mode - just push to message set
      setMessages(prevMsgs => [...prevMsgs, {
        id: userState?.id,

        meta: {
          postedEpoch: Math.floor(Date.now()),
          region: 'us',
          language: 'en',
          poster: {
            uuid: userState?.uuid,
            suid: userState?.suid
          }
        },

        contents: {
          text: message,
          fileURLs: [''],
          emotes: [''],
          repliedMsgId: ''
        }
      }])
    }
  }

  // Gets called whenever the messages or members are rendering - performs checks
  const handleOnRowRenderer = ({ uuids }) => {
    // Iterate over returned set and perform checks for data availability
    uuids?.forEach(uuid => {
      // Checking if the uuid is available via userDoc local storage
      const isUserDocNotAvail = !userDocs?.find(doc => doc._id === uuid)

      // Check if data is already pending being pulled
      const notAlreadyPendingDataPull = !pendingDataPullSet?.current?.includes(uuid)

      // User updated their profile and new data needs pulled when the user is viewed
      const isDocUpdatePending = pendingDocUpdateSet.current.includes(uuid)

      // Is data
      const isDataPullConditionMet = (isUserDocNotAvail || isDocUpdatePending) && notAlreadyPendingDataPull

      // Preventing moot further processing
      if (!isDataPullConditionMet) { return }

      // NOTE: All pull conditions met - begin pull process

      // Push to now pending
      pendingDataPullSet?.current?.push(uuid)

      // Perform chat socket call
      CHAT_SOCKET?.emit('query#user', { query: { _id: uuid } }, (userDoc) => {
        // Depending on fetch reason - handle accordingly
        if (isUserDocNotAvail) {
          setUserDocs(prev => [...prev, userDoc]) // Initial set of non-existent doc
        } else if (isDocUpdatePending) {
          setUserDocs(prev => prev.map(doc => (doc._id === uuid) ? userDoc : doc))              // find update doc and set it
          pendingDocUpdateSet.current = pendingDocUpdateSet.current.filter(ids => ids !== uuid) // remove from pending doc update set
        }
        // remove from pending set as pull complete
        pendingDataPullSet.current = pendingDataPullSet.current.filter(ids => ids !== uuid) // remove from pending pull
      })

    })
  }

  const renderInfoPanel = () => (
    <MobilePanelVoidShell>
      <InfoPanel
        contentData={activeContentData}
        onClose={handleClose}
      />
    </MobilePanelVoidShell>
  )

  const renderStagePanel = () => (
    <MobilePanelVoidShell>
      {streamSocketJoined ?
        <ContentStages
          contentData={activeContentData}
          userDocs={userDocs}
          connectedUuids={[...connectedUUIDs]}
          streamJoined={streamSocketJoined}
        />
        :
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100%',
          width: '100%'
        }}>
          <div style={{ color: theme.ashBay, fontSize: 20 }}>Watch-Hours Needed</div>
        </div>
      }
    </MobilePanelVoidShell>
  )

  const renderChatPanel = () => (
    <MobilePanelVoidShell>
      {isStreamContent ? <LiveChatStream
        messages={messages}
        contentData={activeContentData}
        chatData={metaData}
        userDocs={userDocs}
        connectedUuids={[...connectedUUIDs]}
        sendMessage={handleMessageSending}
        onRowRenderer={handleOnRowRenderer}
        chatJoined={chatSocketJoined}
      />
        : <LiveChatGroup
          messages={messages}
          contentData={activeContentData}
          chatData={metaData}
          userDocs={userDocs}
          connectedUuids={[...connectedUUIDs]}
          sendMessage={handleMessageSending}
          onRowRenderer={handleOnRowRenderer}
          chatJoined={chatSocketJoined}
        />
      }
    </MobilePanelVoidShell>
  )

  return (<>
    <Container>
      <StreamStudioSessionProvider
        active={Boolean(isStreamContent && streamSocketJoined)}
        streamSessionContentKey={streamSessionContentKey}
        streamPresenceAck={streamPresenceAck}
        posterUuid={activeContentData?.meta?.poster?.uuid}
        onWatchSecondsDepleted={handleWatchSecondsDepleted}
      >
        <MobilePanelPager
          isMobile={isMobileViewport}
          activeIndex={mobilePanelIndex}
          onActiveIndexChange={setMobilePanelIndex}
          panels={[
            { key: 'stream-info', render: renderInfoPanel },
            { key: 'stream-stage', render: renderStagePanel },
            { key: 'stream-chat', render: renderChatPanel }
          ]}
        >
          <>
            {showLeftPanel && renderInfoPanel()}

            <SplitShell>
              <SplitPane
                showLeft={isStreamContent && showMiddlePanel}
                showRight={showRightPanel}
                left={renderStagePanel()}
                right={renderChatPanel()}
              />
            </SplitShell>
          </>
        </MobilePanelPager>
      </StreamStudioSessionProvider>
    </Container>

    <Portal node={document && document.getElementById('navbar-portal-landing')}>
      <NavBarContainer>
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {/* Left-Hand Buttons */}
          <div style={{ display: 'flex', gap: 5 }}>
            <Button
              sx={{
                '& > button': {
                  height: 40,
                  backgroundColor: theme.atmosphericBay,
                  margin: 0,
                  borderRadius: '10px',
                  borderStyle: 'none !important'
                }
              }}
              contents={<AppLogoAccessMode height={22} fill={theme.textino} labelFontSize={12}/>}
              tooltipContents={'Home Page'}
              onClick={() => { navigate('/', { replace: false }) } }
            />
          </div>

          {/* Center Options */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 5
          }}>
            {/* Show/Hide Info */}
            <Button
              margin={0}
              padding={0}
              height={'40px'}
              width={'40px'}
              backgroundColor={'rgba(0,0,0,0)'}
              borderStyle={'none'}
              onClick={_=>isMobileViewport ? setMobilePanelIndex(0) : setShowLeftPanel(p=>!p)}
              contents={<LeftPanelStyled toggled={showLeftPanel}/>}
              tooltipContents={`${showLeftPanel ? 'Hide' : 'Show'} Info Panel`}
            />
            { // only render if the content is a stream
              isStreamContent && (
                <Button
                  margin={0}
                  padding={0}
                  height={'40px'}
                  width={'40px'}
                  backgroundColor={'rgba(0,0,0,0)'}
                  borderStyle={'none'}
                  onClick={_=>isMobileViewport ? setMobilePanelIndex(1) : setShowMiddlePanel(p=>!p)}
                  contents={<MiddlePanelStyled toggled={showMiddlePanel}/>}
                  tooltipContents={`${showMiddlePanel ? 'Hide' : 'Show'} Stage`}
                />
              )
            }
            <Button
              margin={0}
              padding={0}
              height={'40px'}
              width={'40px'}
              backgroundColor={'rgba(0,0,0,0)'}
              borderStyle={'none'}
              onClick={_=>isMobileViewport ? setMobilePanelIndex(2) : setShowRightPanel(p=>!p)}
              contents={<RightPanelStyled toggled={showRightPanel}/>}
              tooltipContents={`${showRightPanel ? 'Hide' : 'Show'} Chat Panel`}
            />

            <div style={{
              height: '25px',
              width: 1,
              margin: 'auto 2px',
              backgroundColor: theme.atmosphericBay
            }}/>

            {/* Show/Hide Info */}
            <Button
              margin={0}
              padding={0}
              height={'40px'}
              width={'40px'}
              backgroundColor={'rgba(0,0,0,0)'}
              borderStyle={'none'}
              onClick={_=>{ handleUserDisconnect(); navigate('/app/streams') }}
              contents={<ExitIcon style={{ height: 15 }}/>}
              tooltipContents={'Leave Content'}
            />
          </div>

          {/* User Selections */}
          <div style={{
            display: 'flex',
            justifyContent: 'right',
            alignItems: 'center',
            gap: 5
          }}>
            <UserBox
              { ...userState }
              tooltipContents={'Profile'}
            />
          </div>
        </div>
      </NavBarContainer>
    </Portal>

  </>)
}

StreamView.displayName = 'StreamView'
StreamView.propTypes = {
}
StreamView.defaultProps = {
}
