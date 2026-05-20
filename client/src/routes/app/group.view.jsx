// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */

/**
 * @name GroupView
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

// imports
import React, { useEffect, useState, useRef, useContext, useCallback, useMemo } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate, useParams } from 'react-router-dom'
import { useNavigator } from '../../state_management/contexts/NavigatorContext.js'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { Portal } from 'react-portal'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'

/* Core-Components */
import Button from '../../components/core-components/button.component.jsx'
import DetailPanel from '../../components/core-components/detail-panel.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'
import AppLogoAccessMode from '../../components/core-components/app-logo-access-mode.component.jsx'

/* Content Navbar */
// components
import InfoPanel       from '../../components/core-components/info-panel.component.jsx'
import LiveChatGroup from '../../components/core-components/livechat.group.component.jsx'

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

const PaneRow = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  gap: 10px;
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

const DetailPanelFrame = styled.div`
  width: ${props => props.$fill ? '100%' : '320px'};
  min-width: ${props => props.$fill ? '0' : '320px'};
  flex: ${props => props.$fill ? '1 1 auto' : '0 0 auto'};
  height: 100%;

  ${props => mobilePanelVoidShellBackground(props)}
`

const PanelShell = styled.div`
  height: 100%;
  background-color: ${props => props.theme.deepSpaceBay};
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 2px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  box-sizing: border-box;

  ${props => mobilePanelVoidShellBackground(props)}
`

const FlexiblePanelShell = styled(PanelShell)`
  flex: 1 1 auto;
  min-width: 0;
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

const AvatarBadge = styled.div`
  flex: 0 0 auto;
  height: ${props => props.$size || 42}px;
  width: ${props => props.$size || 42}px;
  border-radius: 999px;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: center;
  font-weight: 700;
  font-size: ${props => props.$size ? Math.max(11, Math.floor(props.$size / 2.4)) : 16}px;
  color: ${props => props.theme.textino};
  background: linear-gradient(135deg, ${props => props.$primary}, ${props => props.$secondary});

  img {
    height: 100%;
    width: 100%;
    object-fit: cover;
  }
`

const getMemberKey = member => String(member?._id ?? member?.uuid ?? member?.suid ?? '')

const getMemberName = (member) => {
  const username = member?.identifier?.username?.content
    || member?.meta?.poster?.username?.content
    || member?.meta?.poster?.username
    || member?.username?.content
    || member?.username

  return username || 'Unknown member'
}

const getMemberColors = (member, theme) => ({
  primary: member?.media?.colors?.primaryColorHex || theme._p_blue || theme.atmosphericBay,
  secondary: member?.media?.colors?.secondaryColorHex || theme._p_purple || theme.liteSpaceBay,
  name: member?.media?.colors?.nameColorHex || member?.meta?.poster?.nameColorHex || theme.textino
})

const getMemberAvatarSrc = (member) => {
  const avatarPath = member?.media?.avatar?.cdnPath
  return avatarPath ? `${buildApiOrigin('cdn')}${avatarPath}` : undefined
}

const getInitials = (value = '') =>
  String(value)
    .trim()
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('') || '?'

const formatRelativeTime = (epoch) => {
  if (!epoch) return 'Just now'

  const seconds = Math.max(0, Math.floor((Date.now() - epoch) / 1000))

  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`

  return `${Math.floor(seconds / 86400)}d ago`
}

function Avatar ({ member, size = 42 }) {
  const theme = useContext(ThemeContext)
  const colors = getMemberColors(member, theme)
  const avatarSrc = getMemberAvatarSrc(member)
  const name = getMemberName(member)

  return (
    <AvatarBadge
      $size={size}
      $primary={colors.primary}
      $secondary={colors.secondary}
      title={name}
    >
      {avatarSrc ? <img src={avatarSrc} alt={name}/> : getInitials(name)}
    </AvatarBadge>
  )
}

export default
function GroupView () {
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
  const [_streamViewerUuids, setStreamViewerUuids] = useState([])
  const [_streamIsLive, setStreamIsLive] = useState(false) // exposed client-side live indicator for parent render decisions
  const [chatSocketJoined, setChatSocketJoined] = useState(false)

  const [showLeftPanel, setShowLeftPanel] = useState(true)
  const [showMiddlePanel, setShowMiddlePanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(false)
  const [mobilePanelIndex, setMobilePanelIndex] = useState(1)
  const [mentionJumpRequest, setMentionJumpRequest] = useState(null)

  // useParams Hook
  const { contentId } = useParams()
  const { content, contentData, setContentOpenedData } = useNavigator()
  const navigate = useNavigate()
  // useRef Hooks
  const messagesRef = useRef([])
  const userDocsRef = useRef([])
  const pendingDataPullSet = useRef([])
  const pendingDocUpdateSet = useRef([])

  const activeContentData = useMemo(() => {
    if (REACT_APP_DATA_MODE !== 'MOCK') return contentData

    const requestedContentId = humanReadableIdConvert(contentId)
    if (!requestedContentId) return contentData

    const matchedContextContent = (content || []).find(content => humanReadableIdConvert(content?._id) === requestedContentId)
    const matchedDemoContent = DemoContent.find(content => humanReadableIdConvert(content?._id) === requestedContentId)

    return matchedContextContent || matchedDemoContent || contentData
  }, [REACT_APP_DATA_MODE, contentData, contentId, content])

  // Monitoring message stage for useRef hook
  useEffect(() => { messagesRef.current = messages }, [messages])
  useEffect(() => { userDocsRef.current = userDocs }, [userDocs])

  const syncStreamViewerPresence = useCallback((payload = {}) => {
    const nextViewerUuids = payload?.data?.connected_uuids || []
    setStreamViewerUuids(nextViewerUuids)
  }, [])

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
        syncStreamViewerPresence(streamAck)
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
    setStreamViewerUuids([])
    setStreamIsLive(false)
    setImpressionCount(0)
  }

  const handleUserDisconnect = () => {
    if (REACT_APP_DATA_MODE !== 'LIVE') return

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
    // Redirect the application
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

  // STREAM | Listen:
  // - Watch-Seconds Depletion
  useEffect(() => {
    const handleStreamJoin = payload => { syncStreamViewerPresence(payload) }
    const handleStreamLeave = payload => { syncStreamViewerPresence(payload) }
    const handleWatchSecondsDepleted = _ => {
      setStreamViewerUuids([])
      setStreamIsLive(false)
      setStreamSocketJoined(false)
      setShowMiddlePanel(false)
    }

    STREAM_SOCKET?.on('join#stream-ack', handleStreamJoin)
    STREAM_SOCKET?.on('leave#stream-ack', handleStreamLeave)
    STREAM_SOCKET?.on('watch-seconds-depleted', handleWatchSecondsDepleted)

    return () => {
      STREAM_SOCKET?.off('join#stream-ack', handleStreamJoin)
      STREAM_SOCKET?.off('leave#stream-ack', handleStreamLeave)
      STREAM_SOCKET?.off('watch-seconds-depleted', handleWatchSecondsDepleted)
    }
  }, [syncStreamViewerPresence])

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

  const groupMembers = useMemo(() => {
    const membersById = new Map()

    userDocs.forEach(member => {
      const key = getMemberKey(member)
      if (key) membersById.set(key, member)
    })

    messages.forEach(message => {
      const poster = message?.meta?.poster
      const key = getMemberKey(poster)
      if (!key || membersById.has(key)) return

      membersById.set(key, {
        _id: poster?.uuid ?? poster?.suid,
        identifier: {
          username: {
            content: poster?.username?.content || poster?.username || `member-${key}`
          }
        },
        media: {
          colors: {
            nameColorHex: poster?.nameColorHex
          }
        }
      })
    })

    return Array.from(membersById.values())
  }, [messages, userDocs])

  const connectedMemberIds = useMemo(
    () => new Set([...connectedUUIDs].map(uuid => String(uuid))),
    [connectedUUIDs]
  )

  const selfName = getMemberName({
    identifier: {
      username: { content: userState?.username || '' }
    }
  })

  const groupMentions = useMemo(() =>
    messages.filter(message =>
      String(message?.contents?.text || '').toLowerCase().includes(`@${selfName.toLowerCase()}`)
    ),
  [messages, selfName])

  const detailMembers = useMemo(() =>
    groupMembers.map(member => {
      const key = getMemberKey(member)
      const isHost = humanReadableIdConvert(member?._id) === humanReadableIdConvert(activeContentData?.meta?.poster?.uuid)
      const isOnline = connectedMemberIds.has(key)

      return {
        key,
        avatar: <Avatar member={member}/>,
        color: getMemberColors(member, theme).name,
        name: getMemberName(member),
        meta: [isHost ? 'Host' : 'Member', isOnline ? 'Online' : 'Offline'].join(' • ')
      }
    }),
  [activeContentData?.meta?.poster?.uuid, connectedMemberIds, groupMembers, theme])

  const detailMentions = useMemo(() =>
    groupMentions.slice(-3).reverse().map(message => {
      const messageAuthor = groupMembers.find(member =>
        humanReadableIdConvert(member?._id) === humanReadableIdConvert(message?.meta?.poster?.uuid)
      )

      return {
        key: message?._id,
        authorColor: getMemberColors(messageAuthor || message?.meta?.poster, theme).name,
        authorName: getMemberName(messageAuthor || message?.meta?.poster),
        onClick: () => setMentionJumpRequest({ messageId: message?._id, token: Date.now() }),
        text: message?.contents?.text,
        timestamp: formatRelativeTime(message?.meta?.postedEpoch)
      }
    }),
  [groupMembers, groupMentions, theme])

  const renderInfoPanel = () => (
    <MobilePanelVoidShell>
      <InfoPanel
        contentData={activeContentData}
        onClose={handleClose}
        liveViewerCount={connectedUUIDs.size}
      />
    </MobilePanelVoidShell>
  )

  const renderGroupChatPanel = () => (
    <FlexiblePanelShell>
      <LiveChatGroup
        messages={messages}
        contentData={activeContentData}
        chatData={metaData}
        userDocs={userDocs}
        connectedUuids={[...connectedUUIDs]}
        sendMessage={handleMessageSending}
        onRowRenderer={handleOnRowRenderer}
        chatJoined={chatSocketJoined}
        mentionJumpRequest={mentionJumpRequest}
      />
    </FlexiblePanelShell>
  )

  const renderGroupInfoPanel = ({ fill = false } = {}) => {
    return (
      <DetailPanelFrame $fill={fill}>
        <DetailPanel
          members={detailMembers}
          mentions={detailMentions}
          online={connectedMemberIds.size}
          messageCount={messages.length}
        />
      </DetailPanelFrame>
    )
  }

  return (<>
    <Container>
      <MobilePanelPager
        isMobile={isMobileViewport}
        activeIndex={mobilePanelIndex}
        onActiveIndexChange={setMobilePanelIndex}
        panels={[
          { key: 'group-info', render: renderInfoPanel },
          { key: 'group-chat', render: renderGroupChatPanel },
          { key: 'group-detail', render: () => renderGroupInfoPanel({ fill: true }) }
        ]}
      >
        <>
          {showLeftPanel && renderInfoPanel()}

          <PaneRow>
            {showMiddlePanel && renderGroupChatPanel()}

            {showRightPanel && renderGroupInfoPanel({ fill: !showMiddlePanel })}
          </PaneRow>
        </>
      </MobilePanelPager>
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
            <Button
              margin={0}
              padding={0}
              height={'40px'}
              width={'40px'}
              backgroundColor={'rgba(0,0,0,0)'}
              borderStyle={'none'}
              onClick={_=>isMobileViewport ? setMobilePanelIndex(1) : setShowMiddlePanel(p=>!p)}
              contents={<MiddlePanelStyled toggled={showMiddlePanel}/>}
              tooltipContents={`${showMiddlePanel ? 'Hide' : 'Show'} Group Chat`}
            />
            <Button
              margin={0}
              padding={0}
              height={'40px'}
              width={'40px'}
              backgroundColor={'rgba(0,0,0,0)'}
              borderStyle={'none'}
              onClick={_=>isMobileViewport ? setMobilePanelIndex(2) : setShowRightPanel(p=>!p)}
              contents={<RightPanelStyled toggled={showRightPanel}/>}
              tooltipContents={`${showRightPanel ? 'Hide' : 'Show'} Group Info`}
            />

            <div style={{
              height: '25px',
              width: 1,
              margin: 'auto 2px',
              backgroundColor: theme.atmosphericBay
            }}/>

            <Button
              margin={0}
              padding={0}
              height={'40px'}
              width={'40px'}
              backgroundColor={'rgba(0,0,0,0)'}
              borderStyle={'none'}
              onClick={_=>{ navigate('/app/groups') }}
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

GroupView.displayName = 'GroupView'
GroupView.propTypes = {
}
GroupView.defaultProps = {
}
