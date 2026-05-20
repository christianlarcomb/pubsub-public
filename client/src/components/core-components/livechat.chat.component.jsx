// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */

import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import styled, { ThemeContext, keyframes } from 'styled-components'
import Button from './button.component.jsx'
import Field from './field.component.jsx'
import ArrowLeftIcon from '../../assets/svgs/angle-left.svg?react'
import ShieldCheckSVG from '../../assets/svgs/shield-check.svg?react'
import PassBadgeSVG from '../../assets/svgs/pass-badge.svg?react'
import CommunityMasterSVG from '../../assets/svgs/strategy.svg?react'
import TrashSVG from '../../assets/svgs/trash-solid.svg?react'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { CHAT_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { emitContextMenuEvent } from '../event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA, MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'
import LivechatMessageRichBody, { livechatHasFencedCodeBlock } from './livechat.message-rich-body.component.jsx'

const ChatShell = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background-color: ${props => props.theme.deepSpaceBay};
`

const ChatContentShell = styled.div`
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
`

const ChatHeader = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 16px;
  min-height: 48px;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: ${props => `linear-gradient(
      to bottom,
      ${props.theme.deepSpaceBay}F0 0%,
      ${props.theme.deepSpaceBay}B8 48%,
      ${props.theme.deepSpaceBay}4A 78%,
      ${props.theme.deepSpaceBay}00 100%
    )`};
    backdrop-filter: blur(10px) saturate(120%);
    -webkit-backdrop-filter: blur(10px) saturate(120%);
  }

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 100%;
    pointer-events: none;
    background: ${props => `linear-gradient(
      to bottom,
      ${props.theme.deepSpaceBay}8F 0%,
      ${props.theme.deepSpaceBay}33 65%,
      ${props.theme.deepSpaceBay}00 100%
    )`};
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }

  & > * {
    position: relative;
    z-index: 1;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 44px;
  }
`

const ChatHeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
`

const LeftSlot = styled.div`
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 1 1 auto;
`

const EncryptionPill = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 999px;
  padding: 5px 8px;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  color: ${props => props.$isEncrypted ? props.theme._p_blue : `${props.theme.textino}50`};
  border: 1px solid ${props => props.$isEncrypted ? `${props.theme._p_blue}80` : `${props.theme.ashBay}80`};
  background-color: ${props => props.$isEncrypted ? `${props.theme._p_blue}30` : props.theme.ashBay};
  flex: 0 0 auto;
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

const ChatScrollRegion = styled.div`
  flex: 1 1 auto;
  overflow-y: auto;
  margin-top: 4px;
  padding: 64px 10px 10px 12px;
  scroll-padding-top: 72px;
  background: transparent;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 100px;
    scroll-padding-top: 108px;
  }
`

const MessageDayDivider = styled.div`
  margin: 0 auto 18px auto;
  padding: 5px 12px;
  width: fit-content;
  border-radius: 999px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: ${props => props.theme.textino + 'B0'};
  background: ${props => props.theme.deepSpaceBay};
  border: 1px solid ${props => props.theme.textino + '18'};
`

const MessageRow = styled.div`
  display: flex;
  justify-content: ${props => props.$isSelf ? 'flex-end' : 'flex-start'};
`

const MessageCluster = styled.div`
  max-width: min(72%, 720px);
  display: flex;
  gap: 10px;
  align-items: flex-start;
  flex-direction: ${props => props.$isSelf ? 'row-reverse' : 'row'};
`

const MessageBubble = styled.div`
  min-width: 1px;
  max-width: 100%;
  width: fit-content;
  padding: ${props => props.$hasCodeFence ? '0' : '8px'};
  border-radius: 14px;
  background: ${props => props.$hasCodeFence
    ? props.theme.deepSpaceBay
    : props.$isSelf
      ? `linear-gradient(to top, ${props.theme._p_blue}33 0%, ${props.theme._p_blue}12 48%, transparent 100%)`
      : `linear-gradient(to top, ${props.theme.textino}14 0%, ${props.theme.textino}08 48%, transparent 100%)`};
  border: 1px solid ${props => props.$hasCodeFence
    ? props.theme.ashBay + 'A0'
    : props.$isSelf ? props.theme._p_blue + '7A' : props.theme.textino + '24'};
  box-shadow: ${props => props.$isHighlighted
    ? `0 0 0 2px ${props.theme._p_yellow}88, 0 10px 24px rgba(0, 0, 0, 0.14)`
    : 'none'};
  transition: box-shadow 320ms ease;
`

const ChatFencedCodeBacking = styled.div`
  margin: 8px 0;
  min-width: 0;
`

const MessageMeta = styled.div`
  display: flex;
  align-items: center;
  margin-bottom: 4px;
  gap: 8px;
  max-width: 100%;
  box-sizing: border-box;
  align-self: flex-start;
  width: max-content;
`

const MessageMetaName = styled.span`
  font-size: 12px;
`

const MessageBubbleTimeReveal = styled.div`
  display: grid;
  grid-template-rows: ${props => props.$isRevealed ? '1fr' : '0fr'};
  width: 100%;
  transition: grid-template-rows 220ms ease;
`

const MessageBubbleTime = styled.div`
  overflow: hidden;
  min-height: 0;
  font-size: 10px;
  opacity: 0.5;
  padding: 4px 6px 0 6px;
  text-align: ${props => props.$isSelf ? 'right' : 'left'};
`

/** Must match placeholders used when resolving DM ciphertext in chat.view.jsx */
const ENCRYPTED_OWN_MESSAGE_FALLBACK = '[Encrypted message sent]'
const ENCRYPTED_UNAVAILABLE_FALLBACK = '[Encrypted message unavailable]'

const isLivechatEncryptedPlaceholderMessage = (text) =>
  text === ENCRYPTED_OWN_MESSAGE_FALLBACK || text === ENCRYPTED_UNAVAILABLE_FALLBACK

const EncryptedPlaceholderShell = styled.div`
  min-width: 1px;
  max-width: 100%;
  width: fit-content;
`

const EncryptedPlaceholderText = styled.div`
  font-size: 12px;
  opacity: 0.1;
  font-style: italic;
`

const MessageContentStack = styled.div`
  min-width: 0;
  max-width: 100%;
  width: fit-content;
  display: flex;
  flex-direction: column;
  align-items: ${props => props.$isSelf ? 'flex-end' : 'flex-start'};
`

const MessageAvatarSlot = styled.div`
  width: 34px;
  min-width: 34px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
`

const ComposerShell = styled.div`
  position: relative;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
`

const ChatComposerInset = styled.div`
  min-width: 0;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  padding: 0 10px 11px;
`

const ScrollToBottomWrapper = styled.div`
  display: flex;
  position: absolute;
  right: 12px;
  bottom: calc(100% + 10px);
  z-index: 2;
  display: ${props => props.$hidden ? 'none' : undefined};
`

const ArrowDown = styled(ArrowLeftIcon)`
  transform: rotate(-90deg);
`

const typingDotPulse = keyframes`
  0%, 60%, 100% { opacity: 0.22; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-2px); }
`

const TypingStripRow = styled.div`
  min-height: 22px;
  padding: 0 14px 6px;
  font-size: 12px;
  color: ${p => p.theme.textino}80;
  user-select: none;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0 2px;
  align-content: center;
`

const TypingDots = styled.span`
  display: inline-flex;
  & > span {
    display: inline-block;
    width: 0.35em;
    text-align: center;
    animation: ${typingDotPulse} 1.05s ease-in-out infinite;
  }
  & > span:nth-child(1) { animation-delay: 0s; }
  & > span:nth-child(2) { animation-delay: 0.18s; }
  & > span:nth-child(3) { animation-delay: 0.36s; }
`

function formatTypingPhrase (uuidToName) {
  const names = Object.keys(uuidToName)
    .sort((a, b) => a.localeCompare(b))
    .map(id => uuidToName[id])
    .filter(Boolean)
  const n = names.length
  if (n === 0) return ''
  if (n === 1) return `${names[0]} is typing`
  if (n === 2) return `${names[0]} and ${names[1]} is typing`
  if (n === 3) return `${names[0]}, ${names[1]}, and ${names[2]} is typing`
  return 'Multiple people are typing'
}

const DEBUG_KEEP_REMOTE_TYPING_VISIBLE = false
const REMOTE_TYPING_HIDE_MS = DEBUG_KEEP_REMOTE_TYPING_VISIBLE ? 60_000 : 3_000

const EmptyState = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
  color: ${props => props.theme.textino + '80'};
  padding: 24px;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 68px;
  }
`

const getInitials = (value = '') =>
  value
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('') || '?'

const META_EPOCH = Number(process.env.REACT_APP_META_EPOCH) || 0
const getDateFromCustomEpoch = (epoch) => new Date(epoch ? Number(epoch) + META_EPOCH : Date.now())

const formatClockTime = (epoch) =>
  getDateFromCustomEpoch(epoch).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit'
  })

const formatMessageDay = (epoch) =>
  getDateFromCustomEpoch(epoch).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })

function Avatar ({
  avatarSrc,
  name,
  colors,
  size = 42
}) {
  return (
    <AvatarBadge
      $size={size}
      $primary={colors?.primary}
      $secondary={colors?.secondary}
      title={name}
    >
      {avatarSrc ? <img src={avatarSrc} alt={name}/> : getInitials(name)}
    </AvatarBadge>
  )
}

export function LiveChatChatHeader ({
  leftContents,
  isEncrypted
}) {
  return (
    <ChatHeaderRow>
      <LeftSlot>{leftContents}</LeftSlot>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <EncryptionPill $isEncrypted={isEncrypted}>
          {isEncrypted && <ShieldCheckSVG style={{ height: 12, width: 12, fill: 'currentColor' }}/>}
          <span>{isEncrypted ? 'Encrypted' : 'Unencrypted'}</span>
        </EncryptionPill>
      </div>
    </ChatHeaderRow>
  )
}

const LiveChatChatComposer = React.memo(function LiveChatChatComposer ({
  conversationId,
  isHidden,
  isMuted,
  initText,
  onSend,
  onDraftChange
}) {
  const theme = useContext(ThemeContext)
  const [draftMessage, setDraftMessage] = useState('')

  const setDraftAndNotify = (next) => {
    setDraftMessage(next)
    onDraftChange?.(next)
  }

  useEffect(() => {
    setDraftMessage('')
  }, [conversationId])

  if (isMuted) {
    return (
      <div style={{ height: '100%', width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: 0.3 }}>
        <div>uh oh... why did you get muted?</div>
      </div>
    )
  }

  if (!isHidden) return null

  return (
    <ChatComposerInset>
      <Field
        text={draftMessage}
        setText={setDraftAndNotify}
        initText={initText}
        inputType={'textArea'}
        inputMode='text'
        enterKeyHint='enter'
        mobileReturnKey={true}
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
        maxCharCount={2500}
        submitToggle={true}
        toggledTags={['mention']}
        enterKeySubmit={true}
        clearOnSubmit={false}
      />
    </ChatComposerInset>
  )
})

export default function LiveChatChat ({
  conversationId,
  member,
  memberName,
  memberColors,
  memberAvatarSrc,
  selfMemberId,
  messages = [],
  isEncrypted,
  onSendMessage,
  onDeleteMessage,
  mentionJumpRequest
}) {
  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()
  const messageScrollRef = useRef(null)
  const isAtMessagesBottomRef = useRef(true)
  const highlightedMessageTimeoutRef = useRef(null)
  const revealedMessageTimeTimeoutRef = useRef(null)
  const dmTypingEmitAtRef = useRef(0)
  const [isAtMessagesBottom, setIsAtMessagesBottom] = useState(true)
  const [highlightedMessageId, setHighlightedMessageId] = useState('')
  const [revealedMessageTimeId, setRevealedMessageTimeId] = useState('')
  const [typingNamesByUuid, setTypingNamesByUuid] = useState({})
  const typingHideTimeoutsRef = useRef({})

  useEffect(() => {
    return () => {
      if (highlightedMessageTimeoutRef.current) clearTimeout(highlightedMessageTimeoutRef.current)
      if (revealedMessageTimeTimeoutRef.current) clearTimeout(revealedMessageTimeTimeoutRef.current)
    }
  }, [])

  const handleMessageBubbleClick = (messageId) => {
    if (!messageId) return
    setRevealedMessageTimeId(messageId)
    if (revealedMessageTimeTimeoutRef.current) clearTimeout(revealedMessageTimeTimeoutRef.current)
    revealedMessageTimeTimeoutRef.current = setTimeout(() => {
      setRevealedMessageTimeId('')
      revealedMessageTimeTimeoutRef.current = null
    }, 5000)
  }

  useEffect(() => {
    isAtMessagesBottomRef.current = isAtMessagesBottom
  }, [isAtMessagesBottom])

  const scrollMessagesToBottom = ({ force = false } = {}) => {
    if (!messageScrollRef.current) return
    if (!force && !isAtMessagesBottomRef.current) return

    const performScroll = () => {
      if (!messageScrollRef.current) return
      messageScrollRef.current.scrollTop = messageScrollRef.current.scrollHeight
      setIsAtMessagesBottom(true)
    }

    requestAnimationFrame(() => {
      performScroll()
      requestAnimationFrame(performScroll)
    })
  }

  useEffect(() => {
    if (!messageScrollRef.current) return
    scrollMessagesToBottom({ force: true })
  }, [conversationId])

  useEffect(() => {
    if (!messages.length || !messageScrollRef.current) return
    scrollMessagesToBottom()
  }, [conversationId, messages.length])

  useEffect(() => {
    const messageId = mentionJumpRequest?.messageId
    if (!messageId || !messageScrollRef.current) return

    const targetMessageNode = messageScrollRef.current.querySelector(`[data-message-id="${messageId}"]`)
    if (!targetMessageNode) return

    targetMessageNode.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedMessageId(messageId)

    if (highlightedMessageTimeoutRef.current) clearTimeout(highlightedMessageTimeoutRef.current)
    highlightedMessageTimeoutRef.current = setTimeout(() => {
      setHighlightedMessageId('')
      highlightedMessageTimeoutRef.current = null
    }, 1200)
  }, [mentionJumpRequest?.token, conversationId])

  const clearAllTypingHideTimers = () => {
    Object.values(typingHideTimeoutsRef.current).forEach(t => clearTimeout(t))
    typingHideTimeoutsRef.current = {}
  }

  useEffect(() => {
    clearAllTypingHideTimers()
    setTypingNamesByUuid({})
  }, [conversationId])

  const noteRemoteDmTyping = useCallback((threadId, posterUuid, username) => {
    if (!conversationId || String(threadId) !== String(conversationId)) return
    const id = humanReadableIdConvert(posterUuid)
    if (!id || !username) return
    if (id === humanReadableIdConvert(selfMemberId)) return
    const prior = typingHideTimeoutsRef.current[id]
    if (prior) clearTimeout(prior)
    setTypingNamesByUuid(prev => ({ ...prev, [id]: username }))
    typingHideTimeoutsRef.current[id] = setTimeout(() => {
      delete typingHideTimeoutsRef.current[id]
      setTypingNamesByUuid(prev => {
        if (!prev[id]) return prev
        const next = { ...prev }
        delete next[id]
        return next
      })
    }, REMOTE_TYPING_HIDE_MS)
  }, [conversationId, selfMemberId])

  useEffect(() => {
    const handler = (payload) => {
      const { threadId, posterUuid, username } = payload?.data || {}
      noteRemoteDmTyping(threadId, posterUuid, username)
    }
    CHAT_SOCKET?.on('pulse#dm-typing', handler)
    return () => {
      CHAT_SOCKET?.off('pulse#dm-typing', handler)
    }
  }, [noteRemoteDmTyping])

  useEffect(() => () => {
    clearAllTypingHideTimers()
  }, [])

  const clearTypingForPoster = useCallback((posterUuid) => {
    const id = humanReadableIdConvert(posterUuid)
    if (!id) return
    const prior = typingHideTimeoutsRef.current[id]
    if (prior) clearTimeout(prior)
    delete typingHideTimeoutsRef.current[id]
    setTypingNamesByUuid(prev => {
      if (!prev[id]) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  const lastDmMessageId = messages?.at(-1)?._id
  useEffect(() => {
    if (!lastDmMessageId) return
    const last = messages?.at(-1)
    if (!last || String(last?._id) !== String(lastDmMessageId)) return
    clearTypingForPoster(last?.meta?.poster?.uuid)
  }, [lastDmMessageId, clearTypingForPoster, messages])

  const handleMessagesScroll = () => {
    if (!messageScrollRef.current) return
    const miscDelta = 6
    const { scrollTop, scrollHeight, clientHeight } = messageScrollRef.current
    const scrollFromHeight = scrollTop + clientHeight + miscDelta
    const nextIsAtBottom = scrollHeight <= clientHeight || scrollFromHeight >= scrollHeight
    setIsAtMessagesBottom(nextIsAtBottom)
  }

  const handleDmComposerDraftChange = useCallback((next) => {
    if (!conversationId || !member?._id) return
    if (!String(next || '').trim()) return
    if (!CHAT_SOCKET?.socket?.connected) return
    const now = Date.now()
    if (now - dmTypingEmitAtRef.current < 750) return
    dmTypingEmitAtRef.current = now
    CHAT_SOCKET?.emit?.('pulse#dm-typing', { targetUserId: member._id }, () => {})
  }, [conversationId, member?._id])

  const handleMessageContextMenu = (event, message) => {
    if (!onDeleteMessage || !message?._id) return
    if (humanReadableIdConvert(message?.meta?.poster?.uuid) !== humanReadableIdConvert(selfMemberId)) return

    event.preventDefault()
    emitContextMenuEvent({
      clientPos: {
        clientX: event.clientX,
        clientY: event.clientY
      },
      boundaryRef: undefined,
      list: [{
        title: 'Message',
        items: [{
          icon: <TrashSVG style={{ height: 15, width: 15 }}/>,
          text: 'Delete Message',
          color: theme._p_red,
          callback: () => onDeleteMessage(message)
        }]
      }],
      show: true
    })
  }

  const targetPermissionsLevel = member?.status?.permissions?.level ?? 0
  const targetAccessLevel = member?.status?.access?.level ?? 0
  const isModOrAdmin = targetPermissionsLevel > 0
  const iconSx = {
    height: 17,
    width: 17
  }

  const renderAccessBadge = () => {
    switch (targetAccessLevel) {
    case -2: return <div/>
    case -1: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme.textino }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Guest'}/>
    case 0: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme._p_green }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Standard Pass'}/>
    case 1: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme._p_blue }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Premium Pass'}/>
    case 2: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme._p_red }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Pro Pass'}/>
    case 3: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme._p_yellow }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Pro Pass High'}/>
    case 4: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme._p_purple }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Pro Pass Max'}/>
    case 5: return <Button tooltipPlacement='bottom' contents={<PassBadgeSVG style={{ ...iconSx, fill: theme.textino }}/>} height={'17px'} width={'17px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Pro Pass Beyond'}/>
    default: return <div/>
    }
  }

  if (!member) {
    return (
      <EmptyState>
        <div>
          <div style={{ fontSize: 22 }}>Select a conversation</div>
          <div style={{ marginTop: 10, fontSize: 14, opacity: 0.7 }}>
            Your active chat will appear here.
          </div>
        </div>
      </EmptyState>
    )
  }

  let previousDayLabel = ''

  return (
    <ChatShell>
      <ChatContentShell>
        <ChatHeader>
          <LiveChatChatHeader
            isEncrypted={isEncrypted}
            leftContents={
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Avatar
                  avatarSrc={memberAvatarSrc}
                  name={memberName}
                  colors={memberColors}
                  size={34}
                />
                <div style={{
                  fontSize: 18,
                  lineHeight: 1.1,
                  color: memberColors?.name,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {memberName}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {isModOrAdmin && (
                    <Button tooltipPlacement='bottom' contents={<CommunityMasterSVG style={{ ...iconSx, fill: theme.textino }}/>} height={'15px'} width={'15px'} borderStyle={'none'} backgroundColor={'#00000000'} padding={0} margin={0} tooltipContents={'Community Master'}/>
                  )}
                  {renderAccessBadge()}
                </div>
              </div>
            }
          />
        </ChatHeader>

        <ChatScrollRegion ref={messageScrollRef} onScroll={handleMessagesScroll}>
          <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
            {messages.map((message, messageIndex, messageList) => {
              const isSelf = humanReadableIdConvert(message?.meta?.poster?.uuid) === humanReadableIdConvert(selfMemberId)
              const dayLabel = formatMessageDay(message?.meta?.postedEpoch)
              const showDayDivider = dayLabel !== previousDayLabel
              const prevMessage = messageList[messageIndex - 1]
              const nextMessage = messageList[messageIndex + 1]
              const isPrevMessageSameSender = (
                prevMessage &&
                humanReadableIdConvert(prevMessage?.meta?.poster?.uuid) === humanReadableIdConvert(message?.meta?.poster?.uuid)
              )
              const isNextMessageSameSender = (
                nextMessage &&
                humanReadableIdConvert(nextMessage?.meta?.poster?.uuid) === humanReadableIdConvert(message?.meta?.poster?.uuid)
              )
              const shouldRenderAvatar = !isSelf && !isNextMessageSameSender
              const shouldShowMessageSenderName = !isSelf && !isPrevMessageSameSender
              previousDayLabel = dayLabel
              const rawText = message?.contents?.text ?? ''
              const hasCodeFence = livechatHasFencedCodeBlock(rawText)
              const isEncryptedPlaceholder = isLivechatEncryptedPlaceholderMessage(rawText)

              return (
                <React.Fragment key={message._id}>
                  {showDayDivider && <MessageDayDivider>{dayLabel}</MessageDayDivider>}

                  <MessageRow $isSelf={isSelf}>
                    <MessageCluster $isSelf={isSelf}>
                      {!isSelf && (
                        <MessageAvatarSlot>
                          {shouldRenderAvatar && (
                            <Avatar
                              avatarSrc={memberAvatarSrc}
                              name={memberName}
                              colors={memberColors}
                              size={34}
                            />
                          )}
                        </MessageAvatarSlot>
                      )}

                      <MessageContentStack $isSelf={isSelf}>
                        {shouldShowMessageSenderName && (
                          <MessageMeta>
                            <MessageMetaName style={{ color: memberColors?.name }}>
                              {memberName}
                            </MessageMetaName>
                          </MessageMeta>
                        )}
                        {isEncryptedPlaceholder ? (
                          <EncryptedPlaceholderShell
                            data-message-id={message._id}
                            onClick={() => handleMessageBubbleClick(message._id)}
                            onContextMenu={event => handleMessageContextMenu(event, message)}
                          >
                            <EncryptedPlaceholderText>{rawText}</EncryptedPlaceholderText>
                          </EncryptedPlaceholderShell>
                        ) : (
                          <MessageBubble
                            data-message-id={message._id}
                            $isSelf={isSelf}
                            $hasCodeFence={hasCodeFence}
                            $isHighlighted={highlightedMessageId === message._id}
                            onClick={() => handleMessageBubbleClick(message._id)}
                            onContextMenu={event => handleMessageContextMenu(event, message)}
                          >
                            <LivechatMessageRichBody
                              text={rawText}
                              fencedCodeBacking={ChatFencedCodeBacking}
                              rsTextEffectsEnabled={!!preferencesState?.AppConfig_Modes_RsMode}
                            />

                          </MessageBubble>
                        )}

                        <MessageBubbleTimeReveal $isRevealed={revealedMessageTimeId === message._id}>
                          <MessageBubbleTime $isSelf={isSelf}>
                            {formatClockTime(message?.meta?.postedEpoch)}
                          </MessageBubbleTime>
                        </MessageBubbleTimeReveal>
                      </MessageContentStack>
                    </MessageCluster>
                  </MessageRow>
                </React.Fragment>
              )
            })}
          </div>
        </ChatScrollRegion>
      </ChatContentShell>

      <ComposerShell>
        {Object.keys(typingNamesByUuid).length > 0 && (
          <TypingStripRow>
            <span>{formatTypingPhrase(typingNamesByUuid)}</span>
            <TypingDots aria-hidden>
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </TypingDots>
          </TypingStripRow>
        )}

        <LiveChatChatComposer
          conversationId={conversationId}
          isHidden={true}
          isMuted={false}
          initText={`Message ${memberName}`}
          onDraftChange={handleDmComposerDraftChange}
          onSend={message => {
            scrollMessagesToBottom({ force: true })
            onSendMessage?.(message)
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
      </ComposerShell>
    </ChatShell>
  )
}
