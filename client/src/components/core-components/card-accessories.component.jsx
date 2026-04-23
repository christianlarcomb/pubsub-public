// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useEffect, useState, useContext, useRef } from 'react'
import { AutoSizer, List, CellMeasurer, CellMeasurerCache, InfiniteLoader } from 'react-virtualized'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import 'react-virtualized/styles.css'
import { CHAT_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'

import Form           from './form.component.jsx'
import Button         from './button.component.jsx'
import Field          from './field.component.jsx'
import ProfileCard    from './profile-card.component.jsx'

import ArrowLeftIcon from '../../assets/svgs/angle-left.svg?react'
// Modals
import ReportSuspendModal from '../../modals/report_suspend.modal.jsx'

// Levels
import Tier0SVG from '../../assets/svgs/access/t0.svg?react'
import Tier1SVG from '../../assets/svgs/access/t1.svg?react'
import Tier2SVG from '../../assets/svgs/access/t2.svg?react'
import Tier3SVG from '../../assets/svgs/access/t3.svg?react'
import Tier4SVG from '../../assets/svgs/access/t4.svg?react'
import Tier5SVG from '../../assets/svgs/access/t5.svg?react'
import Tier6SVG from '../../assets/svgs/access/t6.svg?react'
// Attributes
import OriginalPosterSVG from '../../assets/svgs/original_poster.svg?react'
import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
import CommunityMasterSVG from '../../assets/svgs/strategy.svg?react'
import SuspendedSVG from '../../assets/svgs/alert.notify.svg?react'
import MutedSVG from '../../assets/svgs/alert.notify.svg?react'
/* Context Menu SVGs */
import FlagSVG from '../../assets/svgs/flag.svg?react'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
// event emitter events
import {
  emitNotificationEvent,
  emitContextMenuEvent,
  emitModalPushEvent
} from '../event-components/index.jsx'
import { humanReadableIdConvert } from '../../scripts/global.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'

const ContentContainer = styled.div`
  height: 100%;
  position: relative;
  background-color: ${props => props?.theme?.deepSpaceBay};
`

const ScollToBottomBar = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: ${props => props.backgroundColor};
  width: 200px;
  font-size: 12px;
  margin: auto;
  height: 25px;

  &:hover {
    cursor: pointer;
    filter: brightness(110%);
  }

  &:active {
    filter: brightness(80%);
  }
`

const MessageContainer = styled.div`
  display: flex;
  gap: 7px;

  background-color: ${props => props.backgroundColor};

  padding: 6px;

  &:hover { background-color: ${props => props.theme?.liteSpaceBay} }

  // Image Section
  & > div:nth-child(1) {
    width: 32px;

    // Icon
    & > img:nth-child(1) {
      height: 32px;
      width: 100%;
      background-color: #212121;
      object-fit: cover;
    }
    // Indicators
    & > div:nth-child(2) {
      height: 100%;
      width: 32px;
    }
  }
  // Username
  & > div:nth-child(2) {
    & > div:nth-child(1) {
      font-size: 15px;
    }
    & > div:nth-child(2) {
      font-size: 15px;
    }
    & > div:nth-child(3) {
      font-size: 13px;
    }
  }
`

const ReportLink = styled.span`
  opacity: 0.5;
  font-size: 12px;
  color: ${props => props.color};

  &:hover {
    cursor: pointer;
    text-shadow: 0 0 10px #ff18189c, 0 0 20px #ff6363;
    text-decoration: underline;
  }
`

const MessageText = styled.div`
  user-select: text;
  -webkit-user-select: text;
  -moz-user-select: text;
  -ms-user-select: text;
`

const ArrowDown = styled(ArrowLeftIcon)`
  transform: rotate(-90deg);
`

// ---

const membersMeasureCache = new CellMeasurerCache({
  fixedWidth: true,
  defaultHeight: 150,
  minHeight: 150
})

const displayCurrentDateFromEpoch = (epoch) => {
  const date = new Date(epoch)

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const day = days[date.getDay()]

  let hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12
  hours = hours || 12 // the hour '0' should be '12'
  const formattedTime = `${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`

  const formattedDate = `${day} ${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${String(date.getFullYear()).slice(-2)} @ ${formattedTime}`

  return formattedDate
}

const MessageComposer = React.memo(function MessageComposer ({
  isHidden,
  isMuted,
  onSend
}) {
  const [draftMessage, setDraftMessage] = useState('')

  if (isMuted) {
    return (
      <div style={{ height: '100%', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: 0.3 }}>
        <div>uh oh... why did you get muted?</div>
      </div>
    )
  }

  return (
    <div style={{ height: 45, display: !isHidden && 'none' }}>
      <Field
        text={draftMessage}
        setText={setDraftMessage}
        initText={'Send Message'}
        sx={{
          margin: 0,
          height: '100% !important',
          width: 'calc(100%) !important',
          '& > div': {
            borderStyle: 'none'
          }
        }}
        onSubmit={() => {
          if (draftMessage === '' || draftMessage === undefined) return
          onSend?.(draftMessage)
          setDraftMessage('')
        }}
        displayCharCount={false}
        maxCharCount={255}
        submitToggle={true}
        toggledTags={['mention']}
        enterKeySubmit={true}
        clearOnSubmit={false}
      />
    </div>
  )
})

export default
function CardAccessories (props) {
  const theme = useContext(ThemeContext)

  const { preferencesState } = usePreferencesReduxState()
  const { userState } = useUserReduxState()

  const messageBoxRef         = useRef(null)
  const memberListRef         = useRef(null)
  const [isAtMessagesBottom, setIsAtMessagesBottom] = useState(true)
  const isAtMessagesBottomRef = useRef(true)
  const wasChatOpenRef        = useRef(false)

  // Keep ref in sync for use inside stale-closure callbacks
  useEffect(() => { isAtMessagesBottomRef.current = isAtMessagesBottom }, [isAtMessagesBottom])

  const scrollMessagesToBottom = ({ force = false } = {}) => {
    if (!messageBoxRef.current) return
    if (!force && !isAtMessagesBottomRef.current) return

    const performScroll = () => {
      messageBoxRef.current.scrollTop = messageBoxRef.current.scrollHeight
      setIsAtMessagesBottom(true)
    }

    requestAnimationFrame(() => {
      performScroll()
      requestAnimationFrame(performScroll)
    })
  }

  // Auto-scroll to the latest message when the chat opens or when new messages
  // arrive while the viewer is already pinned to the bottom.
  useEffect(() => {
    const isChatOpen = props?.tab === 'chat'
    const didOpenChat = isChatOpen && !wasChatOpenRef.current

    wasChatOpenRef.current = isChatOpen

    if (!isChatOpen || !props?.messages?.length) return
    scrollMessagesToBottom({ force: didOpenChat })
  }, [props?.tab, props?.messages?.length])

  // Hydrate user docs for all message posters in the current chat buffer.
  useEffect(() => {
    const uuids = [...new Set(
      (props?.messages || [])
        .map(message => message?.meta?.poster?.uuid)
        .filter(Boolean)
    )]

    if (uuids.length) props?.onRowRenderer({ uuids })
  }, [props?.messages, props?.onRowRenderer])

  // Message Sub-Component
  const Message = React.memo(({
    idx,         // Message index
    messageData, // Chat: Posted message data
    userData     // Doc: User Doc
  }) => {
    // Useful variables
    const cardData = props?.cardData
    const chatData = props?.chatData
    const isTargetCardOP = humanReadableIdConvert(messageData?.meta?.poster?.uuid) === humanReadableIdConvert(cardData?.meta?.poster?.uuid)
    const accessLevel = userData?.status?.access?.level
    
    // Mod purposes
    const isSelf = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(userData?._id)
    const isSelfCommunityMaster = userState?.permissionsLevel > 0

    // Application level indicators
    const isTargetAppModOrAdmin = userData?.status?.permissions?.level > 0
    const isTargetAppSuspended = userData?.status?.permissions?.level === -1
    const isTargetAppHigherPermissionLevel = userData?.status?.permissions?.level > userState?.permissionsLevel // this prevents people from applying moderation on application moderators or admins

    // Chat status indicators
    let isTargetCardMod
    isTargetCardMod = chatData?.member_statuses?.moderator?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
    isTargetCardMod = (isTargetCardMod?.expiration === -1) || (isTargetCardMod?.expiration - Date.now() > 0)

    let isTargetCardMuted
    isTargetCardMuted = chatData?.member_statuses?.muted?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
    isTargetCardMuted = (isTargetCardMuted?.expiration === -1) || (isTargetCardMuted?.expiration - Date.now() > 0)

    let isTargetCardSuspended
    isTargetCardSuspended = chatData?.member_statuses?.suspended?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
    isTargetCardSuspended = (isTargetCardSuspended?.expiration === -1) || (isTargetCardSuspended?.expiration - Date.now() > 0)

    let isTargetCardConnected
    isTargetCardConnected = props?.connectedUuids?.includes(userData?._id)

    const primaryImagePath = userData?.media?.avatar?.cdnPath

    const constructedMenu = []
    const determineContextMenu = () => {
      // Clearing state
      constructedMenu.length = 0
      // Checking if self is OP or MOD for context menu options
      const isSelfCardOP = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(cardData?.meta?.poster?.uuid)
      let isSelfCardMod = chatData?.member_statuses?.moderator?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userState?.uuid))
      isSelfCardMod = (isSelfCardMod?.expiration === -1) || (isSelfCardMod?.expiration - Date.now() > 0)
      const canRenderModerationMenu =
        (isSelfCardOP || isSelfCardMod) && // does self even have permission to moderate?
        (isSelfCardOP || !isTargetCardMod) && // preventing mods from modding mods - only op can mod mods
        !isSelf && // obv cannot moderate self
        !isTargetCardOP && // obv cannot moderate OP
        !isTargetAppHigherPermissionLevel // doesn't matter if op or mod - you cannot mod app moderators or admins

      // Object definitions
      const safetyOpts = {
        title: 'Safety',
        items: [
          {
            icon: <FlagSVG style={{ height: 15, width: 15 }}/>,
            text: 'Report Message',
            color: theme._p_red,
            callback: () => { emitModalPushEvent(<ReportSuspendModal id={messageData?._id} title={'Report Message'} type={'report'} context={'message'}/>) }
          }
        ]
      }
      const developerOpts = {
        title: 'Developer',
        items: [
          {
            icon: <CopySVG style={{ height: 15, width: 15 }}/>,
            text: 'Copy Message ID',
            callback: async () => {
              await navigator.clipboard.writeText(messageData?._id)
              emitNotificationEvent('Copied', 'Message ID Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            }
          },
          {
            icon: <CopySVG style={{ height: 15, width: 15 }}/>,
            text: 'Copy User ID',
            callback: async () => {
              await navigator.clipboard.writeText(`{uuid:${messageData?.meta?.poster?.uuid},suid:${messageData?.meta?.poster?.suid}}`)
              emitNotificationEvent('Copied', 'User ID Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            }
          }
        ]
      }
      const moderationOpts = {
        title: 'Moderation',
        items: [
          {
            icon: <OriginalPosterSVG style={{ height: 15, width: 15 }}/>,
            text: `${isTargetCardSuspended ? 'Unsuspend' : 'Suspend'} User`,
            color: theme._p_red,
            callback: () => {
              const REQ = {
                targetUUID: humanReadableIdConvert(userData?._id),
                action: isTargetCardSuspended ? 'UNSUSPEND' : 'SUSPEND'
              }
              CHAT_SOCKET?.emit('moderate#user', REQ, (res) => {
                const message = res?.success ? isTargetCardSuspended ? 'User unsuspended from Card!' : 'User suspended from Card!' : 'Something went wrong. Try again later.'
                emitNotificationEvent(res?.success ? 'Success' : 'Error', message, <OriginalPosterSVG/>, res?.success ? theme._p_green : theme._p_red)
              })
            }
          },
          {
            icon: <OriginalPosterSVG style={{ height: 15, width: 15 }}/>,
            text: `${isTargetCardMuted ? 'Unmute' : 'Mute'} User`,
            color: theme._p_red,
            callback: () => {
              const REQ = {
                targetUUID: humanReadableIdConvert(userData?._id),
                action: isTargetCardMuted ? 'UNMUTE' : 'MUTE'
              }
              CHAT_SOCKET?.emit('moderate#user', REQ, (res) => {
                const message = res?.success ? isTargetCardMuted ? 'User unmuted in Card!' : 'User muted in Card!' : 'Something went wrong. Try again later.'
                emitNotificationEvent(res?.success ? 'Success' : 'Error', message, <OriginalPosterSVG/>, res?.success ? theme._p_green : theme._p_red)
              })
            }
          },
          {
            icon: <OriginalPosterSVG style={{ height: 15, width: 15 }}/>,
            text: 'Delete Message',
            color: theme._p_red,
            callback: () => {
              const REQ = { messageId: messageData._id }
              CHAT_SOCKET?.emit('delete#message', REQ, (res) => {
                const message = res?.success ? 'Message deleted!' : 'Something went wrong. Try again later.'
                emitNotificationEvent(res?.success ? 'Success' : 'Error', message, <OriginalPosterSVG/>, res?.success ? theme._p_green : theme._p_red)
              })
            }
          }
        ]
      }
      // Adding promotion logic
      isSelfCardOP && moderationOpts.items.push(
        {
          icon: <OriginalPosterSVG style={{ height: 15, width: 15 }}/>,
          text: `${isTargetCardMod ? 'Demote' : 'Promote'} ${isTargetCardMod ? 'from' : 'to'} Mod`,
          color: theme._p_red,
          callback: () => {
            const REQ = {
              targetUUID: humanReadableIdConvert(userData?._id),
              action: isTargetCardMod ? 'UNMOD' : 'MOD'
            }
            CHAT_SOCKET?.emit('moderate#user', REQ, res => {
              // Parse response
              const { success } = res
              // Create message
              let message
              if (success) {
                message = !isTargetCardMod ? 'User promoted to Card moderator!' : 'User demoted from Card moderator!'
              } else {
                message = 'Something went wrong. Try again later'
              }
              // Report out status
              emitNotificationEvent(success ? 'Success' : 'Error', message, <OriginalPosterSVG/>, success ? theme._p_green : theme._p_red)
            })
          }
        }
      )

      const communityMasterOpts = {
        title: 'Community Master',
        items: [
          {
            icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
            text: 'Delete Message',
            color: theme._p_red,
            callback: () => {
              const REQ = { messageId: messageData._id }
              CHAT_SOCKET?.emit('delete#message', REQ, (res) => {
                const { success } = res
                emitNotificationEvent(success ? 'Success' : 'Error', success ? 'Message deleted.' : 'Failed to delete message.', <ShieldSVG style={{ height: 15, width: 15 }}/> , success ? theme._p_green : theme._p_red)
              })
            }
          }
        ]
      }
      // Cannot suspend community masters UNLESS admin
      !isSelfCommunityMaster || userState?.permissionsLevel == 2 && communityMasterOpts.items.push(
        {
          icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
          text: `${isTargetAppSuspended ? 'Unsuspend' : 'Suspend'} User`,
          color: theme._p_red,
          callback: () => {
            emitModalPushEvent(
              <ReportSuspendModal
                id={humanReadableIdConvert(userData._id)}
                title={`${isTargetAppSuspended ? 'Unsuspend': 'Suspend'} User`}
                type={isTargetAppSuspended ? 'unsuspend': 'suspend'}
                context={'user'}
                sx={{
                  outline: `2px solid red`,
                  outlineOffset: '0px'
                }}
                durationsMode={!isTargetAppSuspended} // duration not needed for unsuspensions
              />
            )
          }
        },
      )

      // Object pushing
      // --------------------------------------------------------------
      // Enforcing safety can only happen on:
      // - Not self
      !isSelf && constructedMenu.push(safetyOpts)
      // Enforcing moderation cannot happen on:
      // - The original poster
      // - Application moderators or admins
      // - Self
      // Enforcer must be:
      // - The original poster
      // - A card moderator
      canRenderModerationMenu && constructedMenu.push(moderationOpts)
      // Enforcing community master can only happen on:
      // - Not self
      // - The selected user is an APPLICATION admin or mod
      isSelfCommunityMaster && !isSelf && constructedMenu.push(communityMasterOpts)
      // Enforcing developer mode can only happen when:
      // - User opts into developer mode
      preferencesState?.AppConfig_Modes_DeveloperMode && constructedMenu.push(developerOpts)

      // Return
      return constructedMenu
    }

    const CDN_URI = buildApiOrigin('cdn')

    // Render
    return (
      <MessageContainer
        theme={theme}
        preferencesState={preferencesState}
        backgroundColor={theme.deepSpaceBay}
        key={`card-msg-key=${idx}`}
        onContextMenu={(e) => {
          e.preventDefault()

          if (determineContextMenu().length === 0) { return } // nothing avail? don't continue rendering ctx menu
          
          emitContextMenuEvent({
            clientPos: {
              clientX: e.clientX,
              clientY: e.clientY
            },
            boundaryRef: undefined,
            list: determineContextMenu(),
            show: true
          })
        }}
      >
        {/* Requires CDN endpoint which fetches latest image from user ID */}
        <div>
          {/* Image Section */}
          <img src={`${CDN_URI}/${primaryImagePath}`}/>
          {/* Empty Section for Future Ideas */}
          <div>
          </div>
        </div>
        {/* Text Section */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <span style={{ color: userData?.media?.colors?.nameColorHex }}>{userData?.identifier?.username?.content}</span>
            <span style={{ opacity: 0.5, margin: '0 4px', fontSize: 12 }}>—</span>

            {/* Render Original Poster (OP) Badge */}
            { isTargetCardOP && (
              <Button contents={<OriginalPosterSVG style={{ maxHeight: 11, maxWidth: 11, fill: theme._p_orange }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Original Poster'}/>
            )}

            {/* Render Application Tier Indicator */}
            {(() => {
              switch (accessLevel) {
              case -2: return <div/>
              case -1: return <Button contents={<Tier0SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'GUEST'}/>
              case 0: return <Button contents={<Tier1SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'TIER 1'}/>
              case 1: return <Button contents={<Tier2SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'TIER 2'}/>
              case 2: return <Button contents={<Tier3SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'TIER 3'}/>
              case 3: return <Button contents={<Tier4SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'TIER 4'}/>
              case 4: return <Button contents={<Tier5SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'TIER 5'}/>
              case 5: return <Button contents={<Tier6SVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'TIER 6'}/>
              }
            })()}

            {/* Render Community Master Indicator */}
            { (isTargetAppModOrAdmin) && (
              <Button contents={<CommunityMasterSVG style={{ maxHeight: 13, maxWidth: 13, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Community Master'}/>
            )}

            {/* User Suspended From App Indicator */}
            { (isTargetAppSuspended) && (
              <Button contents={<SuspendedSVG style={{ maxHeight: 13, maxWidth: 13, fill: theme._p_red }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Account Suspended'}/>
            )}

            {/* CHAT SPECIFIC RENDERING */}

            {/* User Moderator Indicator */}
            { (isTargetCardMod) && (
              <Button contents={<ShieldSVG style={{ maxHeight: 13, maxWidth: 13, fill: theme._p_blue }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Card Moderator'}/>
            )}

            {/* User Muted Indicator */}
            { (isTargetCardMuted) && (
              <Button contents={<MutedSVG style={{ maxHeight: 13, maxWidth: 13, fill: theme._p_orange }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Muted in Card'}/>
            )}

            {/* User Suspended From Card Indicator */}
            { (isTargetCardSuspended) && (
              <Button contents={<SuspendedSVG style={{ maxHeight: 13, maxWidth: 13, fill: theme._p_red }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Suspended from Card'}/>
            )}

            {isTargetCardConnected && <Button contents={<div style={{ height: 10, width: 10, backgroundColor: theme._p_green }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Connected in Card'}/>}
          </div>

          <MessageText>{messageData?.contents?.text}</MessageText>

          <div>
            <span style={{ opacity: 0.5, fontSize: 11 }}>{displayCurrentDateFromEpoch(messageData?.meta?.postedEpoch)}</span>
            
            { !isSelf && (<>
              <span style={{ opacity: 0.5, margin: '0 4px', fontSize: 12, color: theme.ashBay }}>—</span>
              <ReportLink
                theme={theme}
                color={theme._p_red}
                onClick={() => {emitModalPushEvent(<ReportSuspendModal id={messageData?._id} title={'Report Message'} type={'report'} context={'message'}/>)}}
              >
                Report
              </ReportLink>
            </>)}
          </div>
        </div>
      </MessageContainer>
    )
  })
  Message.displayName = 'Message'

  const handleIsMembersRowLoaded = ({ index }) => index < props?.connectedUuids.length

  const handleMessagesScroll = () => {
    if (!messageBoxRef.current) return

    const miscDelta = 6
    const { scrollTop, scrollHeight, clientHeight } = messageBoxRef.current
    const scrollFromHeight = scrollTop + clientHeight + miscDelta
    const isAtBottom = scrollHeight <= clientHeight || scrollFromHeight >= scrollHeight
    setIsAtMessagesBottom(isAtBottom)
  }

  const handleLoadMoreRows = () => {/* TODO: for infinite load? */}

  const handleMembersRowCount = () => props?.connectedUuids.length

  const handleMembersRowRender = ({ index, key, parent, style, connectedUuids }) => (<>
    <CellMeasurer
      key={key}
      cache={membersMeasureCache}
      parent={parent}
      columnIndex={0}
      rowIndex={index}
    >
      {() => (
        <div style={{
          ...style, display: 'flex', gap: '6px', justifyContent: 'center' }}>
          {connectedUuids?.map(uuid => [...props?.userDocs]?.find(doc => doc?._id === uuid)).map((member, i) => {
            // Useful variables
            const chatData = props?.chatData
            const cardData = props?.cardData
            const userData = member

            // Application/Chat status checks
            const isOriginalPoster = humanReadableIdConvert(userData?._id) === humanReadableIdConvert(cardData?.meta?.poster?.uuid)
            //
            let isCardModerator
            isCardModerator = chatData?.member_statuses?.moderator?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
            isCardModerator = (isCardModerator?.expiration === -1) || (isCardModerator?.expiration - Date.now() > 0)
            //
            let isMuted
            isMuted = chatData?.member_statuses?.muted?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
            isMuted = (isMuted?.expiration === -1) || (isMuted?.expiration - Date.now() > 0)
            //
            let isSuspended
            isSuspended = chatData?.member_statuses?.suspended?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
            isSuspended = (isSuspended?.expiration === -1) || (isSuspended?.expiration - Date.now() > 0)

            return <ProfileCard
              key={`usr-card=${i}`}
              toggleContextMenu={true}

              uuid={userData?._id}
              username={userData?.identifier?.username?.content}
              accessLevel={userData?.status?.access?.level}
              permissionsLevel={userData?.status?.permissions?.level}
              primaryImagePath={userData?.media?.avatar?.cdnPath}
              secondaryImagePath={userData?.media?.banner?.cdnPath}
              primaryColor={userData?.media?.colors?.primaryColorHex}
              secondaryColor={userData?.media?.colors?.secondaryColorHex}
              nameColor={userData?.media?.colors?.nameColorHex}
              attributes={{
                isOriginalPoster,
                isCardModerator,
                isSuspended,
                isMuted
              }}
              sx={{
                height: 180,
                width: 180,
                marginBottom: '6px'
              }}
            />
          })}       
        </div>
      )}
    </CellMeasurer>
  </>)

  const renderMessagesTab = ({isOpen}) => {
    let isSelfMuted
    isSelfMuted = props?.chatData?.member_statuses?.muted?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userState?.uuid))
    isSelfMuted = (isSelfMuted?.expiration === -1) || (isSelfMuted?.expiration - Date.now() > 0)

    const isMessagesAvail = props?.messages?.length > 0
    
    if (!isOpen) return null
    return (<>
      {/* Message Viewer */}
      {isMessagesAvail ? <>
        <div
          ref={messageBoxRef}
          onScroll={handleMessagesScroll}
          style={{
            height: 'calc(100% - 45px)',
            display: !isOpen && 'none',
            position: 'relative',
            overflowY: 'auto'
          }}
        >
          <div style={{
            minHeight: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            paddingBottom: 6,
            boxSizing: 'border-box'
          }}>
            {props?.messages?.map((messageData, index) => (
              <Message
                key={messageData?._id || `card-msg-key=${index}`}
                idx={index}
                messageData={messageData}
                userData={props?.userDocs.find(member => String(member?._id) === String(messageData?.meta?.poster?.uuid))}
              />
            ))}
          </div>
        </div>
      </> : <>
        <div style={{
          height: 'calc(100% - 45px)',
          width: '100%',
          justifyContent: 'center',
          alignItems: 'center',
          display: 'flex',
          fontSize: 20,
          color: theme.ashBay
        }}>
          <div>Be the first to send a message!</div>
        </div>
      </>}

      {/* Message Box */}
      <MessageComposer
        isHidden={isOpen}
        isMuted={isSelfMuted}
        onSend={props?.sendMessage}
      />

      {/* Scroll to bottom bar */}
      <div style={{
        position: 'absolute',
        bottom: '45px',
        left: 0,
        width: 'calc(100% - 5px)',
        height: '25px',
        display: (!isOpen && 'none') || (isAtMessagesBottom && 'none') }}
      >
        <ScollToBottomBar
          backgroundColor={theme?.ashBay}
          onClick={() => {
            scrollMessagesToBottom({ force: true })
          }}
        >
          <div>Scroll To Bottom</div>
          <ArrowDown style={{ fill: theme.textino, height: 10, marginLeft: 10 }}/>
        </ScollToBottomBar>
      </div>
    </>)
  }

  const renderMembersTab = ({isOpen}) => {
    const onResize = () => {
      membersMeasureCache.clearAll()
      if (memberListRef.current) {
        memberListRef.current.recomputeRowHeights()
      }
    }

    const calculatedNumberOfCols = ({width, total=undefined}) => {
      const calc = Math.floor(width/200)
      return total < calc ? total : calc
    }

    const calculatedNumberOfRows = ({numAvailCol, numRemToRender}) => {
      const calc = Math.ceil(numRemToRender/numAvailCol)
      return calc
    }

    if (!isOpen) return null
    return (<>
      <div style={{
        backgroundColor: theme.deepSpaceBay,
        height: '100%',
        overflowY: 'scroll',
        padding: '10px'
      }}>
        {
          props?.connectedUuids?.length !== 0 ? 
            <AutoSizer onResize={onResize}>
              {({ height, width }) => (
                <InfiniteLoader
                  isRowLoaded={handleIsMembersRowLoaded}
                  loadMoreRows={handleLoadMoreRows}
                  rowCount={handleMembersRowCount}
                >
                  {({ onRowsRendered, registerChild }) => (
                    <List
                      ref={ref => {
                        memberListRef.current = ref
                        registerChild(ref)
                      }}
                      height={height}
                      width={width}
                      rowCount={calculatedNumberOfRows({ // calculate the number of rows to render
                        numAvailCol: calculatedNumberOfCols({width}),
                        numRemToRender: props?.connectedUuids?.length
                      })}
                      deferredMeasurementCache={membersMeasureCache}
                      rowHeight={membersMeasureCache.rowHeight}
                      rowRenderer={({ index, key, parent, style }) => {
                        // Determine the remaining
                        const overallAvail = index * calculatedNumberOfCols({width})
                        const calculateRemaining = props?.connectedUuids?.length - overallAvail

                        // Determined uuids to render
                        const uuidsToRender = Array
                          .from({length: calculatedNumberOfCols({ width, total: calculateRemaining })})
                          .map((_, i) => props?.connectedUuids[i + index])

                        // Dynamically fetch user doc data on scroll
                        props.onRowRenderer({ uuids: uuidsToRender })

                        // Message Rendering
                        return handleMembersRowRender({ index, key, parent, style, connectedUuids: uuidsToRender})
                      }}
                      onRowsRendered={onRowsRendered}
                      style={{ overflowY: 'auto' }}
                    />
                  )}
                </InfiniteLoader>
              )}
            </AutoSizer>
            :
            <div style={{
              height: '100%',
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              opacity: 0.2
            }}>
              <div>No Members Connected</div>
            </div>
        }

      </div>
    </>)
  }

  return (<>
    <Form
      sx={{
        height: '100%',
        width: '100%',
        backgroundColor: theme.atmosphericBay,
        padding: 0,
        borderStyle: 'none'
      }}
    >
      <ContentContainer theme={theme}>
        { renderMessagesTab({isOpen: props?.tab === 'chat'}) }
        { renderMembersTab({isOpen: props?.tab === 'members'}) }
      </ContentContainer>
    </Form>
  </>)
}

CardAccessories.displayName = 'Card Accessories'
CardAccessories.propTypes = {
  // Card State
  cardData: PropTypes.object,
  chatData: PropTypes.object,
  messages: PropTypes.arrayOf(PropTypes.object),
  
  userDocs: PropTypes.arrayOf(PropTypes.object),
  connectedUuids: PropTypes.arrayOf(PropTypes.string),

  // Message Processing
  sendMessage: PropTypes.func,

  // Misc. additional process on scroll event
  onRowRenderer: PropTypes.func
}
CardAccessories.defaultProps = {
  cardData: {},

  userDocs: [],
  connectedUuids: [],

  message: '',
  setMessage: () => {},
  sendMessage: () => {},

  onRowRenderer: () => {},
}
