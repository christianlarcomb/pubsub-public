// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useEffect, useState, useContext, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import { CHAT_SOCKET } from '../../state_management/managers/SocketStateManager.js'

import Form           from './form.component.jsx'
import Button         from './button.component.jsx'
import Field          from './field.component.jsx'

import ArrowLeftIcon from '../../assets/svgs/angle-left.svg?react'
import ReportSuspendModal from '../../modals/report_suspend.modal.jsx'

import PassBadgeSVG from '../../assets/svgs/pass-badge.svg?react'
import OriginalPosterSVG from '../../assets/svgs/original_poster.svg?react'
import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
import CommunityMasterSVG from '../../assets/svgs/strategy.svg?react'
import SuspendedSVG from '../../assets/svgs/alert.notify.svg?react'
import MutedSVG from '../../assets/svgs/alert.notify.svg?react'
import FlagSVG from '../../assets/svgs/flag.svg?react'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import {
  emitNotificationEvent,
  emitContextMenuEvent,
  emitModalPushEvent
} from '../event-components/index.jsx'
import { humanReadableIdConvert } from '../../scripts/global.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { MOBILE_VIEWPORT_MEDIA, MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'
import LivechatMessageRichBody, { livechatHasFencedCodeBlock } from './livechat.message-rich-body.component.jsx'

const ContentContainer = styled.div`
  height: 100%;
  width: 100%;
  min-width: 0;
  position: relative;
  background-color: ${props => props?.theme?.deepSpaceBay};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    background-color: transparent;
  }
`

const ScrollToBottomWrapper = styled.div`
  display: flex;
  position: absolute;
  right: 12px;
  bottom: 62px;
  z-index: 2;
  display: ${props => props.$hidden ? 'none' : undefined};
`

const MessageContainer = styled.div`
  display: flex;
  gap: 0;
  background-color: transparent;
  padding: 4px 0;
  transition: box-shadow 180ms ease;

  &:hover {
    box-shadow: inset 0 0 0 9999px ${props => props.theme?.liteSpaceBay}44;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    background-color: transparent;
    box-shadow: none;

    &:hover {
      box-shadow: none;
    }
  }
`

const LivechatMessageCodeShell = styled.div`
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  ${p => p.$active
    ? `
    margin-top: 4px;
    border-radius: 10px;
    background: ${p.theme.deepSpaceBay};
    border: 1px solid ${p.theme.ashBay}A0;
  `
    : ''}
`

const LivechatStreamFencedCodeBacking = styled.div`
  margin: 8px 0;
  min-width: 0;
`

const ArrowDown = styled(ArrowLeftIcon)`
  transform: rotate(-90deg);
`

/** Grid bottom row must shrink; horizontal inset is padding so Field width:100% does not overflow */
const StreamComposerRow = styled.div`
  min-width: 0;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  padding: 0 10px 11px;
`

const MessageComposer = React.memo(function MessageComposer ({
  theme,
  isHidden,
  isMuted,
  onSend
}) {
  const [draftMessage, setDraftMessage] = useState('')

  if (isMuted) {
    return (
      <div style={{ height: '51px', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: 0.3, fontSize: 12 }}>
        <div>You are muted.</div>
      </div>
    )
  }

  return (
    <StreamComposerRow style={{ display: !isHidden && 'none' }}>
      <Field
        text={draftMessage}
        setText={setDraftMessage}
        initText={'Type...'}
        inputType={'text'}
        inputMode='text'
        enterKeyHint='send'
        scrollIntoViewOnFocus={true}
        autoCapitalize='sentences'
        autoCorrect='on'
        spellCheck={true}
        sx={{
          margin: 0,
          '& > div:nth-child(1)': {
            backgroundColor: `${theme.atmosphericBay} !important`,
            borderColor: `${theme.ashBay} !important`,
            borderStyle: 'solid',
            padding: '2px 6px 2px 12px',
            borderRadius: '12px',
            lineHeight: '1.3'
          },
          [MOBILE_VIEWPORT_MEDIA]: {
            '& > div:nth-child(1)': {
              backgroundColor: `${theme.liteSpaceBay} !important`,

            }
          }
        }}
        onSubmit={() => {
          if (draftMessage === '' || draftMessage === undefined) return
          onSend?.(draftMessage)
          setDraftMessage('')
        }}
        displayCharCount={true}
        maxCharCount={250}
        submitToggle={true}
        toggledTags={['mention']}
        enterKeySubmit={true}
        clearOnSubmit={false}
      />
    </StreamComposerRow>
  )
})

export default
function LiveChatStream (props) {
  const theme = useContext(ThemeContext)

  const { preferencesState } = usePreferencesReduxState()
  const { userState } = useUserReduxState()

  const messageBoxRef = useRef(null)
  const [isAtMessagesBottom, setIsAtMessagesBottom] = useState(true)
  const isAtMessagesBottomRef = useRef(true)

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

  useEffect(() => {
    if (!props?.messages?.length) return
    scrollMessagesToBottom()
  }, [props?.messages?.length])

  useEffect(() => {
    const uuids = [...new Set(
      (props?.messages || [])
        .map(message => message?.meta?.poster?.uuid)
        .filter(Boolean)
    )]

    if (uuids.length) props?.onRowRenderer({ uuids })
  }, [props?.messages, props?.onRowRenderer])

  const Message = React.memo(({
    idx,
    messageData,
    userData
  }) => {
    const contentData = props?.contentData
    const chatData = props?.chatData
    const contentLabel = 'Stream'
    const isTargetContentOP = humanReadableIdConvert(messageData?.meta?.poster?.uuid) === humanReadableIdConvert(contentData?.meta?.poster?.uuid)
    const accessLevel = userData?.status?.access?.level

    const isSelf = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(userData?._id)
    const isSelfCommunityMaster = userState?.permissionsLevel > 0

    const isTargetAppModOrAdmin = userData?.status?.permissions?.level > 0
    const isTargetAppSuspended = userData?.status?.permissions?.level === -1
    const isTargetAppHigherPermissionLevel = userData?.status?.permissions?.level > userState?.permissionsLevel

    let isTargetContentMod
    isTargetContentMod = chatData?.member_statuses?.moderator?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
    isTargetContentMod = (isTargetContentMod?.expiration === -1) || (isTargetContentMod?.expiration - Date.now() > 0)

    let isTargetContentMuted
    isTargetContentMuted = chatData?.member_statuses?.muted?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
    isTargetContentMuted = (isTargetContentMuted?.expiration === -1) || (isTargetContentMuted?.expiration - Date.now() > 0)

    let isTargetContentSuspended
    isTargetContentSuspended = chatData?.member_statuses?.suspended?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userData?._id))
    isTargetContentSuspended = (isTargetContentSuspended?.expiration === -1) || (isTargetContentSuspended?.expiration - Date.now() > 0)

    let isTargetContentConnected
    isTargetContentConnected = props?.connectedUuids?.includes(userData?._id)

    const rawText = messageData?.contents?.text ?? ''
    const hasCodeFence = livechatHasFencedCodeBlock(rawText)

    const constructedMenu = []
    const determineContextMenu = () => {
      constructedMenu.length = 0
      const isSelfContentOP = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(contentData?.meta?.poster?.uuid)
      let isSelfContentMod = chatData?.member_statuses?.moderator?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userState?.uuid))
      isSelfContentMod = (isSelfContentMod?.expiration === -1) || (isSelfContentMod?.expiration - Date.now() > 0)
      const canRenderModerationMenu =
        (isSelfContentOP || isSelfContentMod) &&
        (isSelfContentOP || !isTargetContentMod) &&
        !isSelf &&
        !isTargetContentOP &&
        !isTargetAppHigherPermissionLevel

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
            text: `${isTargetContentSuspended ? 'Unsuspend' : 'Suspend'} User from ${contentLabel}`,
            color: theme._p_red,
            callback: () => {
              const REQ = {
                targetUUID: humanReadableIdConvert(userData?._id),
                action: isTargetContentSuspended ? 'UNSUSPEND' : 'SUSPEND'
              }
              CHAT_SOCKET?.emit('moderate#user', REQ, (res) => {
                const message = res?.success ? isTargetContentSuspended ? `User unsuspended from ${contentLabel}!` : `User suspended from ${contentLabel}!` : 'Something went wrong. Try again later.'
                emitNotificationEvent(res?.success ? 'Success' : 'Error', message, <OriginalPosterSVG/>, res?.success ? theme._p_green : theme._p_red)
              })
            }
          },
          {
            icon: <OriginalPosterSVG style={{ height: 15, width: 15 }}/>,
            text: `${isTargetContentMuted ? 'Unmute' : 'Mute'} User in ${contentLabel}`,
            color: theme._p_red,
            callback: () => {
              const REQ = {
                targetUUID: humanReadableIdConvert(userData?._id),
                action: isTargetContentMuted ? 'UNMUTE' : 'MUTE'
              }
              CHAT_SOCKET?.emit('moderate#user', REQ, (res) => {
                const message = res?.success ? isTargetContentMuted ? `User unmuted in ${contentLabel}!` : `User muted in ${contentLabel}!` : 'Something went wrong. Try again later.'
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
      isSelfContentOP && moderationOpts.items.push(
        {
          icon: <OriginalPosterSVG style={{ height: 15, width: 15 }}/>,
          text: `${isTargetContentMod ? 'Demote from' : 'Promote to'} ${contentLabel} Moderator`,
          color: theme._p_red,
          callback: () => {
            const REQ = {
              targetUUID: humanReadableIdConvert(userData?._id),
              action: isTargetContentMod ? 'UNMOD' : 'MOD'
            }
            CHAT_SOCKET?.emit('moderate#user', REQ, res => {
              const { success } = res
              let message
              if (success) {
                message = !isTargetContentMod ? `User promoted to ${contentLabel} moderator!` : `User demoted from ${contentLabel} moderator!`
              } else {
                message = 'Something went wrong. Try again later'
              }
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
                durationsMode={!isTargetAppSuspended}
              />
            )
          }
        },
      )

      !isSelf && constructedMenu.push(safetyOpts)
      canRenderModerationMenu && constructedMenu.push(moderationOpts)
      isSelfCommunityMaster && !isSelf && constructedMenu.push(communityMasterOpts)
      preferencesState?.AppConfig_Modes_DeveloperMode && constructedMenu.push(developerOpts)

      return constructedMenu
    }

    const streamIconStyle = {
      height: 12,
      width: 12,
      verticalAlign: 'middle',
      marginRight: 4
    }
    const renderStreamBadges = () => (
      <>
        {isTargetContentOP && <OriginalPosterSVG style={{ ...streamIconStyle, fill: theme._p_orange }}/>}
        {(() => {
          switch (accessLevel) {
          case -2: return null
          case -1: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme.textino }}/>
          case 0: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme._p_green }}/>
          case 1: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme._p_blue }}/>
          case 2: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme._p_red }}/>
          case 3: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme._p_yellow }}/>
          case 4: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme._p_purple }}/>
          case 5: return <PassBadgeSVG style={{ ...streamIconStyle, fill: theme.textino }}/>
          default: return null
          }
        })()}
        {(isTargetAppModOrAdmin) && <CommunityMasterSVG style={{ ...streamIconStyle, fill: theme.textino }}/>}
        {(isTargetAppSuspended) && <SuspendedSVG style={{ ...streamIconStyle, fill: theme._p_red }}/>}
        {(isTargetContentMod) && <ShieldSVG style={{ ...streamIconStyle, fill: theme._p_blue }}/>}
        {(isTargetContentMuted) && <MutedSVG style={{ ...streamIconStyle, fill: theme._p_orange }}/>}
        {(isTargetContentSuspended) && <SuspendedSVG style={{ ...streamIconStyle, fill: theme._p_red }}/>}
        {isTargetContentConnected && (
          <span style={{
            display: 'inline-block',
            width: 8,
            height: 8,
            borderRadius: '100%',
            backgroundColor: theme._p_green,
            marginRight: 4,
            verticalAlign: 'middle'
          }}/>
        )}
      </>
    )

    return (
      <MessageContainer
        theme={theme}
        preferencesState={preferencesState}
        key={`content-msg-key=${idx}`}
        onContextMenu={(e) => {
          e.preventDefault()
          if (determineContextMenu().length === 0) { return }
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
        <div style={{ width: '100%' }}>
          <div style={{ lineHeight: '20px', fontSize: 15 }}>
            <span style={{ color: userData?.media?.colors?.nameColorHex, marginRight: 4 }}>{userData?.identifier?.username?.content}</span>
            {renderStreamBadges()}
            <span style={{ opacity: 0.5, margin: '0 4px', fontSize: 12 }}>—</span>
            {!hasCodeFence && (
              <LivechatMessageRichBody
                text={rawText}
                fencedCodeBacking={LivechatStreamFencedCodeBacking}
                inlineFlow={true}
                rsTextEffectsEnabled={!!preferencesState?.AppConfig_Modes_RsMode}
              />
            )}
          </div>
          {hasCodeFence && (
            <LivechatMessageCodeShell $active={hasCodeFence}>
              <LivechatMessageRichBody
                text={rawText}
                fencedCodeBacking={LivechatStreamFencedCodeBacking}
                rsTextEffectsEnabled={!!preferencesState?.AppConfig_Modes_RsMode}
              />
            </LivechatMessageCodeShell>
          )}
        </div>
      </MessageContainer>
    )
  })
  Message.displayName = 'Message'

  const handleMessagesScroll = () => {
    if (!messageBoxRef.current) return
    const miscDelta = 6
    const { scrollTop, scrollHeight, clientHeight } = messageBoxRef.current
    const scrollFromHeight = scrollTop + clientHeight + miscDelta
    const isAtBottom = scrollHeight <= clientHeight || scrollFromHeight >= scrollHeight
    setIsAtMessagesBottom(isAtBottom)
  }

  const renderMessagesTab = ({isOpen}) => {
    let isSelfMuted
    isSelfMuted = props?.chatData?.member_statuses?.muted?.find(obj => humanReadableIdConvert(obj?.uuid) === humanReadableIdConvert(userState?.uuid))
    isSelfMuted = (isSelfMuted?.expiration === -1) || (isSelfMuted?.expiration - Date.now() > 0)

    const isMessagesAvail = props?.messages?.length > 0
    if (!isOpen) return null
    return (<div style={{ height: '100%', width: '100%', minWidth: 0, display: 'grid', gridTemplateRows: '1fr auto', position: 'relative' }}>
      {isMessagesAvail ? <>
        <div
          ref={messageBoxRef}
          onScroll={handleMessagesScroll}
          style={{
            display: !isOpen && 'none',
            position: 'relative',
            overflowY: 'auto',
            overflowX: 'hidden',
            minWidth: 0,
            width: '100%',
            padding: '0 10px'
          }}
        >
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            minHeight: '100%',
            paddingBottom: 6,
            boxSizing: 'border-box'
          }}>
            {props?.messages?.map((messageData, index) => (
              <Message
                key={messageData?._id || `content-msg-key=${index}`}
                idx={index}
                messageData={messageData}
                userData={props?.userDocs.find(member => String(member?._id) === String(messageData?.meta?.poster?.uuid))}
              />
            ))}
          </div>
        </div>
      </> : <>
        <div style={{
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

      <MessageComposer
        theme={theme}
        isHidden={true}
        isMuted={isSelfMuted}
        onSend={arg => {
          scrollMessagesToBottom({ force: true })
          props?.sendMessage(arg)
        }}
      />

      <ScrollToBottomWrapper $hidden={isAtMessagesBottom}>
        <Button
          contents={<ArrowDown style={{ fill: theme.textino, height: 16, width: 16 }}/>}
          tooltipContents={<span>Scroll To Bottom</span>}
          tooltipPlacement='left'
          height='45px'
          width='45px'
          minWidth={45}
          borderRadius='999px'
          borderStyle='solid'
          borderWidth={1}
          borderColor={theme.ashBay}
          backgroundColor={theme.deepSpaceBay}
          padding='0'
          margin='0'
          sx={{
            [MOBILE_VIEWPORT_MEDIA]: {
              '& > button': {
                height: '50px',
                minWidth: '50px',
                width: '50px'
              }
            }
          }}
          onClick={() => {
            scrollMessagesToBottom({ force: true })
          }}
        />
      </ScrollToBottomWrapper>
    </div>)
  }

  return (<>
    <Form
      sx={{
        height: '100%',
        width: '100%',
        minWidth: 0,
        backgroundColor: theme.atmosphericBay,
        padding: 0,
        borderStyle: 'none'
      }}
    >
      <ContentContainer theme={theme}>
        { renderMessagesTab({isOpen: true}) }
      </ContentContainer>
    </Form>
  </>)
}

LiveChatStream.displayName = 'Live Chat Stream'
LiveChatStream.propTypes = {
  contentData: PropTypes.object,
  chatData: PropTypes.object,
  messages: PropTypes.arrayOf(PropTypes.object),
  userDocs: PropTypes.arrayOf(PropTypes.object),
  connectedUuids: PropTypes.arrayOf(PropTypes.string),
  sendMessage: PropTypes.func,
  onRowRenderer: PropTypes.func
}
LiveChatStream.defaultProps = {
  contentData: {},
  userDocs: [],
  connectedUuids: [],
  message: '',
  setMessage: () => {},
  sendMessage: () => {},
  onRowRenderer: () => {}
}
