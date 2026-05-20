// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */

import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Portal } from 'react-portal'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import AccessSelector from '../../components/core-components/access_selector.component.jsx'
import Button from '../../components/core-components/button.component.jsx'
import Checkbox from '../../components/core-components/checkbox.component.jsx'
import DetailPanel from '../../components/core-components/detail-panel.component.jsx'
import Field from '../../components/core-components/field.component.jsx'
import LiveChatChat from '../../components/core-components/livechat.chat.component.jsx'
import Toggle from '../../components/core-components/toggle.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'
import SearchSVG from '../../assets/svgs/search.svg?react'
import LeftPanelIcon from '../../assets/svgs/left-panel-toggle.svg?react'
import XIcon from '../../assets/svgs/x.svg?react'
import ChatAddIcon from '../../assets/svgs/chat-add.svg?react'
import ChatIcon from '../../assets/svgs/chat.svg?react'
import SignalStreamIcon from '../../assets/svgs/signal-stream.svg?react'
import UsersIcon from '../../assets/svgs/users.svg?react'
import MiddlePanelIcon from '../../assets/svgs/middle-panel-toggle.svg?react'
import RightPanelIcon from '../../assets/svgs/right-panel-toggle.svg?react'
import AppLogoAccessMode from '../../components/core-components/app-logo-access-mode.component.jsx'
import AngleLeftSVG from '../../assets/svgs/angle-left.svg?react'
import { DemoMembers, DemoMessages } from '../../misc/demo_data/data.js'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'
import { CHAT_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { initializeSignalDmClient, isEncryptedDmMessage } from '../../scripts/signalDmClient.js'
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'
import MobilePanelPager from '../../components/core-components/mobile-panel-pager.component.jsx'
import { useMobileRouteFrame } from '../../components/core-components/mobile-route-frame.component.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

const XIconStyled = styled(XIcon)`
  height: 12px;
  width: 12px;
  fill: ${props => props.color};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 15px;
    width: 15px;
  }
`

const ChatAddIconStyled = styled(ChatAddIcon)`
  height: 15px;
  width: 15px;
  color: ${props => props.color};
`

const ChatIconStyled = styled(ChatIcon)`
  height: 20px;
  width: 20px;
  fill: ${props => props.color};
`

const FEED_MODE_ICON = {
  stream: SignalStreamIcon,
  group: UsersIcon,
  message: ChatIcon,
}

const DESKTOP_CONVERSATION_ACTION_HEIGHT = '30px'
const MOBILE_CONVERSATION_ACTION_HEIGHT = '42px'

const FeedModeIconStyled = styled.svg`
  height: 14px;
  width: 14px;
  fill: ${props => props.color};
  flex: 0 0 auto;
`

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
  position: relative;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 100%;
    width: 100%;
    padding: 0;
    gap: 0;
  }
`

const NavBarContainer = styled.div`
  display: flex;
  height: 100%;
  width: calc(100% - 20px);
  justify-content: space-between;
  align-items: center;
  padding: 0 10px;

  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
`

const PanelShell = styled.div`
  height: 100%;
  background-color: ${props => props.theme.deepSpaceBay};
  display: flex;
  flex-direction: column;
  overflow: hidden;
`

const mobileContainerStyling = props => `
  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    background-color: ${props.theme.void};
    border-radius: 0;
    & > div {
      background-color: ${props.theme.void};
    }
  }
`

const SidebarShell = styled(PanelShell)`
  width: 100%;
  min-width: 0;
  flex: 1 1 auto;
  position: relative;
  box-sizing: border-box;
  border: 2px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;

  ${mobileContainerStyling}
`

const PanelHeader = styled.div`
  padding: 18px 18px 14px 18px;
`

const PanelTitle = styled.div`
  font-size: 22px;
  line-height: 1.1;
`

const SidebarOverlayHeader = styled(PanelHeader)`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 3;
  box-sizing: border-box;
  padding: 14px 18px 0 18px;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: ${props => `linear-gradient(
      to bottom,
      ${props.theme.deepSpaceBay}F0 0%,
      ${props.theme.deepSpaceBay}C0 52%,
      ${props.theme.deepSpaceBay}45 82%,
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
      ${props.theme.deepSpaceBay}82 0%,
      ${props.theme.deepSpaceBay}2A 70%,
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
    padding: 44px 18px 0 18px;
  }
`

const SidebarTitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  position: relative;
  z-index: 2;
`

const SidebarTitleGroup = styled.div`
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: ${props => props.$hideMobile ? 'none' : 'flex'};
  }
`

const SidebarActionGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: ${props => props.$hideMobile ? 'none' : 'flex'};
  }
`

const SearchActionGroup = styled.div`
  display: none;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: ${props => props.$showMobile ? 'flex' : 'none'};
    align-items: center;
    gap: 4px;
    flex: 0 0 auto;
  }
`

const FilterMenuShell = styled.div`
  position: absolute;
  ${props => props.$placement === 'top'
    ? 'bottom: calc(100% + 8px);'
    : 'top: calc(100% + 8px);'}
  ${props => props.$align === 'left'
    ? 'left: 0;'
    : 'right: 0;'}
  z-index: 20;
  width: ${props => props.$width || 210}px;
  padding: 8px;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  background: ${props => `${props.theme.deepSpaceBay}F4`};
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.24);
`

const FilterMenuButton = styled.button`
  width: 100%;
  min-height: 38px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  border: none;
  border-radius: 10px;
  background: ${props => props.$selected ? props.theme.atmosphericBay : 'transparent'};
  color: ${props => props.theme.textino};
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${props => props.theme.liteSpaceBay};
  }
`

const SearchShell = styled.div`
  margin: 8px 0;
  display: flex;
  align-items: center;
  gap: 0;
  padding: 0;
  min-height: ${MOBILE_CONVERSATION_ACTION_HEIGHT};
  border-radius: 999px;
  background-color: ${props => props.theme.atmosphericBay};
  position: relative;
  z-index: 1;
`

const SearchRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0;

  & > ${SearchShell} {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
  }
`

const ConversationList = styled.div`
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 110px 6px 6px 6px;
  scroll-padding-top: 106px;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 100px;
    scroll-padding-top: 136px;
  }
`

const ConversationRow = styled.button`
  width: 100%;
  max-width: 100%;
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 8px;
  margin: 0 0 8px 0;
  box-sizing: border-box;
  border-radius: 10px;
  border: 1px solid ${props => props.$selected ? props.theme.textino + '20' : 'transparent'};
  background: ${props => props.$selected ? props.theme.atmosphericBay : 'transparent'};
  color: ${props => props.theme.textino};
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${props => props.theme.liteSpaceBay};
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

const ConversationTitleRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
`

const ConversationPreviewRow = styled.div`
  margin-top: 4px;
  min-width: 0;
`

const ConversationPreviewText = styled.div`
  font-size: 13px;
  line-height: 1.2;
  opacity: 0.68;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const SectionLabel = styled.div`
  padding: 8px 10px 10px 10px;
  font-size: 11px;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  opacity: 0.58;
`

const RequestActionsRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
`

const RequestActionButton = styled.button`
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: 999px;
  cursor: pointer;
  color: ${props => props.theme.textino};
  background: ${props => props.$variant === 'accept' ? `${props.theme._p_green}33` : props.theme.atmosphericBay};

  &:hover {
    background: ${props => props.$variant === 'accept' ? `${props.theme._p_green}55` : props.theme.liteSpaceBay};
  }
`

const SettingsList = styled.div`
  padding: 98px 12px 18px 12px;
  overflow-y: auto;
  overflow-x: hidden;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 128px;
  }
`

const SettingsSection = styled.div`
  padding: 0 0 14px 0;
  margin: 0 0 14px 0;
  border-bottom: 1px solid ${props => props.theme.textino + '18'};
`

const SettingsSectionTitle = styled.div`
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 6px;
`

const SettingsDescription = styled.div`
  font-size: 12px;
  line-height: 1.35;
  color: ${props => props.theme.textino + '8C'};
  margin-bottom: 12px;
`

const SettingsOptionRow = styled.div`
  min-height: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
`

const SplitShell = styled.div`
  flex: 1 1 auto;
  min-width: 0;
`

const WorkspaceShell = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  gap: 10px;
  min-width: 0;
`

const DetailPanelFrame = styled.div`
  width: ${props => props.$fill ? '100%' : '320px'};
  min-width: ${props => props.$fill ? '0' : '320px'};
  flex: ${props => props.$fill ? '1 1 auto' : '0 0 auto'};
  height: 100%;

  ${mobileContainerStyling}
`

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
`

const VaultPromptCard = styled.div`
  width: min(420px, 100%);
  padding: 22px;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  background: ${props => props.theme.deepSpaceBay};
  box-shadow: 0 14px 64px rgba(0, 0, 0, 0.4);
  box-sizing: border-box;
  text-align: left;
`

const VaultPromptTitle = styled.div`
  font-size: 20px;
  font-weight: 700;
  color: ${props => props.theme.textino};
`

const VaultPromptDescription = styled.div`
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.4;
  opacity: 0.3;
  color: ${props => props.theme.textino};
`

const PinInputRow = styled.div`
  display: flex;
  justify-content: center;
  gap: 14px;
  margin-top: 18px;
`

const PinInputLabel = styled.div`
  margin-top: 18px;
  font-size: 13px;
  opacity: 0.3;
  color: ${props => props.theme.textino};
  text-align: left;
`

const PinDigitInput = styled.input`
  box-sizing: border-box;
  flex: 0 0 62px;
  height: 62px;
  width: 62px;
  min-width: 62px;
  max-width: 62px;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 999px;
  background: ${props => props.theme.atmosphericBay};
  color: ${props => props.theme.textino};
  font-size: 30px;
  font-weight: 700;
  text-align: center;
  outline: none;
  caret-color: transparent;
  -webkit-text-security: disc;
  appearance: none;
  -webkit-appearance: none;

  &:focus {
    border-color: ${props => props.theme.textino + '66'};
    box-shadow: 0 0 0 4px ${props => props.theme.textino + '12'};
  }
`

const VaultPromptActions = styled.div`
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 14px;
`

const FlexiblePanelShell = styled(PanelShell)`
  flex: 1 1 auto;
  min-width: 0;
  border: 2px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  box-sizing: border-box;

  ${mobileContainerStyling}
`

const FEED_CONTENT_MODES = [
  { key: 'stream', label: 'Live' },
  { key: 'group', label: 'Groups' },
  { key: 'message', label: 'Chat' }
]

const FEED_MODE_ROUTE_BY_KEY = {
  stream: '/app/streams',
  group: '/app/groups',
  message: '/app/chat'
}

const SIDEBAR_MODES = {
  CONVERSATIONS: 'conversations',
  DRAFT: 'draft',
  SETTINGS: 'settings'
}

const CONVERSATION_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'requests', label: 'Requests' }
]

const ACCESS_PASS_RESTRICTION_LABELS = [
  'Standard and above',
  'Premium and above',
  'Pro and above',
  'Pro High and above',
  'Pro Max and above',
  'Pro Beyond only'
]

const ChevronDownIcon = ({ color }) => (
  <svg
    aria-hidden='true'
    focusable='false'
    viewBox='0 0 24 24'
    style={{ height: 10, width: 10, display: 'block', color, fill: 'currentColor' }}
  >
    <path d='M12 16.25a.75.75 0 0 1-.53-.22l-6.25-6.25a.75.75 0 1 1 1.06-1.06L12 14.44l5.72-5.72a.75.75 0 1 1 1.06 1.06l-6.25 6.25a.75.75 0 0 1-.53.22Z'/>
  </svg>
)

const ACK_TIMEOUT_MS = 10_000

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    if (!socket?.isConnected) {
      reject(new Error('Not connected to service...'))
      return
    }

    const timer = setTimeout(() => reject(new Error('Ack timeout...')), ACK_TIMEOUT_MS)
    socket?.emit(event, payload, (ack) => {
      clearTimeout(timer)
      resolve(ack)
    })
  })
}

const buildSelfMember = (userState, theme) => ({
  _id: humanReadableIdConvert(userState?.uuid) || 'self',
  identifier: {
    username: { content: userState?.username || 'you' }
  },
  media: {
    avatar: { cdnPath: userState?.primaryImagePath || '' },
    colors: {
      primaryColorHex: userState?.primaryColor || theme._p_purple || '#8B5CF6',
      secondaryColorHex: userState?.secondaryColor || theme.atmosphericBay || '#475569',
      nameColorHex: userState?.nameColor || theme.textino
    }
  },
  status: {
    access: { level: userState?.accessLevel ?? 0 },
    permissions: { level: userState?.permissionsLevel ?? 0 }
  },
  preferences: {
    language: 'en',
    region: 'us'
  }
})

const getMemberName = (member) =>
  member?.identifier?.username?.content ||
  member?.identifier?.username?.at?.(-1)?.content ||
  member?.meta?.poster?.username?.content ||
  member?.username ||
  'unknown'

const getMemberColors = (member, theme) => ({
  primary: member?.media?.colors?.primaryColorHex || member?.media?.colors?.at?.(-1)?.primaryColorHex || member?.primaryColor || theme._p_purple || '#8B5CF6',
  secondary: member?.media?.colors?.secondaryColorHex || member?.media?.colors?.at?.(-1)?.secondaryColorHex || member?.secondaryColor || theme.atmosphericBay || '#334155',
  name: member?.media?.colors?.nameColorHex || member?.media?.colors?.at?.(-1)?.nameColorHex || member?.nameColor || theme.textino
})

const getMemberAvatarSrc = (member) => {
  const cdnPath = member?.media?.avatar?.cdnPath || member?.media?.avatar?.at?.(-1)?.cdnPath || member?.primaryImagePath
  return cdnPath ? `${buildApiOrigin('cdn')}${cdnPath}` : ''
}

const decryptedDmMessageTextCache = {}
const pendingEncryptedTextByClientMessageId = {}
const ENCRYPTED_OWN_MESSAGE_FALLBACK = '[Encrypted message sent]'
const ENCRYPTED_UNAVAILABLE_FALLBACK = '[Encrypted message unavailable]'

const createClientMessageId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `cmid-${Date.now()}-${Math.random().toString(16).slice(2)}`

const getInitials = (value = '') =>
  value
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase())
    .join('') || '?'

const CHAT_VIEW_META_EPOCH = Number(process.env.REACT_APP_META_EPOCH) || 0

const formatRelativeTime = (epoch) => {
  if (epoch == null || epoch === '') return 'just now'
  const n = Number(epoch)
  if (!Number.isFinite(n)) return 'just now'

  const absMs = n + CHAT_VIEW_META_EPOCH
  const deltaMs = Math.max(0, Date.now() - absMs)
  const deltaMinutes = Math.floor(deltaMs / 60000)

  if (deltaMinutes < 1) return 'just now'
  if (deltaMinutes < 60) return `${deltaMinutes}m`

  const deltaHours = Math.floor(deltaMinutes / 60)
  if (deltaHours < 24) return `${deltaHours}h`

  const deltaDays = Math.floor(deltaHours / 24)
  if (deltaDays < 7) return `${deltaDays}d`

  return new Date(absMs).toLocaleDateString()
}

const formatClockTime = (epoch) => {
  const n = Number(epoch)
  const absMs = Number.isFinite(n) ? n + CHAT_VIEW_META_EPOCH : Date.now()
  return new Date(absMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit'
  })
}

function PinEntry ({ value, setValue, label, onComplete, onSubmit }) {
  const inputRefs = useRef([])
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4).split('')

  const commitDigits = useCallback((nextDigits, focusIndex) => {
    const nextValue = nextDigits.join('').slice(0, 4)
    setValue(nextValue)

    requestAnimationFrame(() => {
      const nextFocusIndex = Math.max(0, Math.min(3, focusIndex))
      inputRefs.current[nextFocusIndex]?.focus()
      if (nextValue.length === 4) onComplete?.(nextValue)
    })
  }, [onComplete, setValue])

  const handleChange = useCallback((index, event) => {
    const nextDigit = String(event.target.value || '').replace(/\D/g, '').at(-1)
    if (!nextDigit) return

    const nextDigits = [...digits]
    nextDigits[index] = nextDigit
    commitDigits(nextDigits, Math.min(index + 1, 3))
  }, [commitDigits, digits])

  const handleKeyDown = useCallback((index, event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      onSubmit?.()
      return
    }

    if (event.key !== 'Backspace') return

    event.preventDefault()
    const nextDigits = [...digits]

    if (nextDigits[index]) {
      nextDigits[index] = ''
      commitDigits(nextDigits, index)
      return
    }

    if (index > 0) {
      nextDigits[index - 1] = ''
      commitDigits(nextDigits, index - 1)
    }
  }, [commitDigits, digits, onSubmit])

  const handlePaste = useCallback((event) => {
    const pastedDigits = event.clipboardData?.getData('text/plain')?.replace(/\D/g, '').slice(0, 4)
    if (!pastedDigits) return

    event.preventDefault()
    commitDigits(pastedDigits.split(''), Math.min(pastedDigits.length, 3))
  }, [commitDigits])

  return (
    <div aria-label={label}>
      <PinInputRow>
        {Array.from({ length: 4 }, (_, index) => (
          <PinDigitInput
            key={index}
            ref={element => { inputRefs.current[index] = element }}
            value={digits[index] || ''}
            inputMode='numeric'
            autoComplete='one-time-code'
            maxLength={1}
            aria-label={`${label} digit ${index + 1}`}
            onChange={event => handleChange(index, event)}
            onKeyDown={event => handleKeyDown(index, event)}
            onPaste={handlePaste}
          />
        ))}
      </PinInputRow>
    </div>
  )
}

const buildConversationPreview = (message) => {
  if (!message) return 'No messages yet.'
  return message?.contents?.text || 'No messages yet.'
}

const getMemberSubtitle = (member) =>
  member?.identifier?.title?.content ||
  member?.identifier?.title?.at?.(-1)?.content ||
  `@${getMemberName(member)}`

const sortConversationsByActivity = (conversations = []) =>
  [...conversations].sort((a, b) => (b?.lastActive || 0) - (a?.lastActive || 0))

const buildLocalMessage = ({ conversationId, selfMember, selfName, theme, text }) => ({
  _id: `local-${conversationId}-${Date.now()}`,
  meta: {
    postedEpoch: Date.now(),
    poster: {
      uuid: selfMember?._id,
      suid: selfMember?._id,
      username: { content: selfName },
      nameColorHex: getMemberColors(selfMember, theme).name
    }
  },
  contents: {
    text,
    emotes: [],
    repliedMsgId: ''
  }
})

const buildDraftConversation = (member) => {
  const routeChatId = humanReadableIdConvert(member?._id)

  return {
    id: `draft-${routeChatId}`,
    routeChatId,
    member,
    messages: [],
    unreadCount: 0,
    status: 'draft',
    isPinned: false,
    isDraft: true,
    isEncrypted: true,
    isBeta: true,
    lastActive: Date.now()
  }
}

const uniqueMembersById = (members = []) => {
  const seen = new Set()

  return members.filter(member => {
    const memberId = humanReadableIdConvert(member?._id)
    if (!memberId || seen.has(memberId)) return false
    seen.add(memberId)
    return true
  })
}

const upsertConversationWithIncomingMessage = (conversations = [], payload = {}) => {
  const threadId = payload?.threadId
  const nextMessage = payload?.message
  const nextMember = payload?.member
  const lastActive = payload?.lastActive || nextMessage?.meta?.postedEpoch || Date.now()

  if (!threadId || !nextMessage || !nextMember?._id) return conversations

  const normalizedThreadId = String(threadId)
  const normalizedMemberId = humanReadableIdConvert(nextMember._id)
  const existingConversationIndex = conversations.findIndex(conversation =>
    String(conversation?.id || conversation?.threadId || '') === normalizedThreadId ||
    humanReadableIdConvert(conversation?.member?._id) === normalizedMemberId
  )
  if (existingConversationIndex === -1) {
    return sortConversationsByActivity([{
      id: normalizedThreadId,
      member: nextMember,
      messages: [nextMessage],
      unreadCount: 0,
      isPinned: false,
      lastActive,
      isEncrypted: Boolean(payload?.isEncrypted),
      isBeta: payload?.isBeta !== false
    }, ...conversations])
  }

  const nextConversations = [...conversations]
  const existingConversation = nextConversations[existingConversationIndex]
  const hasMessageAlready = existingConversation?.messages?.some(message => String(message?._id) === String(nextMessage?._id))

  nextConversations[existingConversationIndex] = {
    ...existingConversation,
    id: normalizedThreadId,
    threadId: normalizedThreadId,
    member: nextMember,
    messages: hasMessageAlready ? existingConversation.messages : [...(existingConversation.messages || []), nextMessage],
    lastActive,
    isDraft: false,
    isRequestPending: false,
    isEncrypted: Boolean(payload?.isEncrypted),
    isBeta: payload?.isBeta !== false
  }

  return sortConversationsByActivity(nextConversations)
}

const upsertLiveConversation = (conversations = [], nextConversation = {}) => {
  const nextThreadId = String(nextConversation?.id || nextConversation?.threadId || '')
  const nextMemberId = humanReadableIdConvert(nextConversation?.member?._id)
  if (!nextThreadId || !nextMemberId) return conversations

  const existingConversationIndex = conversations.findIndex(conversation =>
    String(conversation?.id || conversation?.threadId || '') === nextThreadId ||
    humanReadableIdConvert(conversation?.member?._id) === nextMemberId
  )

  const normalizedConversation = {
    ...nextConversation,
    id: nextThreadId,
    threadId: nextThreadId,
    isDraft: false,
    isRequestPending: false
  }

  if (existingConversationIndex === -1) {
    return sortConversationsByActivity([normalizedConversation, ...conversations])
  }

  const nextConversations = [...conversations]
  nextConversations[existingConversationIndex] = {
    ...nextConversations[existingConversationIndex],
    ...normalizedConversation
  }
  return sortConversationsByActivity(nextConversations)
}

const upsertRequest = (requests = [], nextRequest) => {
  if (!nextRequest?.requestId) return requests

  const nextRequests = [...requests]
  const requestIndex = nextRequests.findIndex(request => request?.requestId === nextRequest.requestId)

  if (requestIndex === -1) return [nextRequest, ...nextRequests]
  nextRequests[requestIndex] = nextRequest
  return nextRequests
}

const removeRequestById = (requests = [], requestId) =>
  requests.filter(request => request?.requestId !== requestId)

const createDemoConversations = (selfMember, theme) => {
  const selfUsername = getMemberName(selfMember)
  const selfComparableId = humanReadableIdConvert(selfMember?._id)
  const BASE_DEMO_RECIPIENT_COUNT = 12
  const EXTRA_DEMO_RECIPIENT_COUNT = 20
  const DEMO_RECIPIENT_COUNT = BASE_DEMO_RECIPIENT_COUNT + EXTRA_DEMO_RECIPIENT_COUNT
  const DEMO_MESSAGES_PER_CONVERSATION = 64
  const DEMO_MESSAGES_OFFSET_PER_CONVERSATION = 11

  const baseMembers = DemoMembers
    .filter(member => humanReadableIdConvert(member?._id) !== selfComparableId)

  const syntheticMembers = Array.from({ length: Math.max(0, DEMO_RECIPIENT_COUNT - baseMembers.length) }, (_, index) => {
    const seedMember = baseMembers[index % baseMembers.length]
    const syntheticIndex = baseMembers.length + index + 1
    return {
      ...seedMember,
      _id: `demo-synthetic-member-${syntheticIndex}`,
      identifier: {
        ...seedMember?.identifier,
        username: { content: `username_${syntheticIndex}` }
      }
    }
  })

  return [...baseMembers, ...syntheticMembers]
    .slice(0, DEMO_RECIPIENT_COUNT)
    .map((member, memberIndex) => {
      const baseMessages = Array.from({ length: DEMO_MESSAGES_PER_CONVERSATION }, (_, messageIndex) => {
        const sourceMessage = DemoMessages[(memberIndex * DEMO_MESSAGES_OFFSET_PER_CONVERSATION + messageIndex) % DemoMessages.length]
        const recencyOffset = (DEMO_MESSAGES_PER_CONVERSATION - messageIndex) * (55_000 + ((messageIndex % 4) * 22_000))
        const postedEpoch = Date.now() - recencyOffset - (memberIndex * 75_000)
        const message = {
          ...sourceMessage,
          meta: {
            ...sourceMessage?.meta,
            postedEpoch
          }
        }

        const poster = messageIndex % 2 === 0 ? member : selfMember
        const baseText = message?.contents?.text || ''
        const mentionPrefix = messageIndex % 5 === 0 ? `@${selfUsername} ` : ''

        return {
          ...message,
          _id: `dm-${member?._id}-${message?._id}-${messageIndex}`,
          meta: {
            ...message?.meta,
            poster: {
              uuid: poster?._id,
              suid: poster?._id,
              username: { content: getMemberName(poster) },
              nameColorHex: getMemberColors(poster, theme).name
            }
          },
          contents: {
            ...message?.contents,
            text: `${mentionPrefix}${baseText}`.trim()
          }
        }
      })
        .sort((a, b) => (a?.meta?.postedEpoch || 0) - (b?.meta?.postedEpoch || 0))

      const latestMessage = baseMessages[baseMessages.length - 1]

      return {
        id: `thread-${member?._id}`,
        member,
        messages: baseMessages,
        unreadCount: memberIndex === 0 ? 0 : ((memberIndex % 3) + (memberIndex % 2)),
        status: ['online', 'away', 'busy', 'offline'][memberIndex % 4],
        isPinned: memberIndex === 0,
        lastActive: latestMessage?.meta?.postedEpoch || Date.now()
      }
    })
    .sort((a, b) => (b?.lastActive || 0) - (a?.lastActive || 0))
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

function ResizablePaneGroup ({
  leftMin = 280,
  leftMax = 460,
  rightMin = 640,
  initial = 320,
  handleW = 4,
  showLeft = true,
  showRight = true,
  left,
  right
}) {
  const theme = useContext(ThemeContext)
  const ref = useRef(null)
  const [leftSize, setLeftSize] = useState(initial)

  const effectiveHandleW = (showLeft && showRight) ? handleW : 0

  const clampLeft = useCallback((proposed) => {
    const total = ref.current?.clientWidth ?? proposed
    if (!showLeft) return 0

    if (!showRight) {
      const nextLeftMax = total
      const nextLeftMin = Math.min(leftMin, nextLeftMax)
      return Math.max(nextLeftMin, Math.min(nextLeftMax, proposed))
    }

    const nextLeftMax = Math.max(0, Math.min(
      isFinite(leftMax) ? leftMax : Number.POSITIVE_INFINITY,
      total - rightMin - effectiveHandleW
    ))
    const nextLeftMin = Math.min(leftMin, nextLeftMax)

    return Math.max(nextLeftMin, Math.min(nextLeftMax, proposed))
  }, [showLeft, showRight, leftMin, leftMax, rightMin, effectiveHandleW])

  const enforceBounds = useCallback(() => {
    if (!ref.current || !showLeft) return
    setLeftSize(size => clampLeft(size))
  }, [clampLeft, showLeft])

  useLayoutEffect(() => {
    const total = ref.current?.clientWidth ?? 0

    if (!showLeft) setLeftSize(0)
    else setLeftSize(clampLeft(Math.max(initial, Math.min(total, initial))))

    const observer = new ResizeObserver(() => {
      setLeftSize(size => clampLeft(size))
      requestAnimationFrame(enforceBounds)
    })

    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [showLeft, showRight, initial, clampLeft, enforceBounds])

  useLayoutEffect(() => {
    enforceBounds()
  }, [enforceBounds])

  const startDrag = useCallback((event) => {
    if (!(showLeft && showRight)) return

    const startX = event.clientX ?? event.touches?.[0]?.clientX
    const startSize = leftSize

    const onMove = (moveEvent) => {
      const pointerX = moveEvent.clientX ?? moveEvent.touches?.[0]?.clientX
      if (typeof pointerX !== 'number') return

      const deltaX = pointerX - startX
      setLeftSize(clampLeft(startSize + deltaX))
    }

    const stop = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', stop)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', stop)
      enforceBounds()
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', stop)
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', stop)
  }, [leftSize, clampLeft, enforceBounds, showLeft, showRight])

  const reset = () => {
    if (!showLeft) return setLeftSize(0)
    setLeftSize(clampLeft(initial))
    requestAnimationFrame(enforceBounds)
  }

  return (
    <div
      ref={ref}
      style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden', userSelect: 'none', minWidth: 0 }}
    >
      <div
        style={{
          flex: showLeft ? '0 0 auto' : '0 0 auto',
          width: showLeft ? leftSize : 0,
          minWidth: showLeft ? leftMin : 0,
          maxWidth: showLeft && isFinite(leftMax) ? leftMax : undefined,
          visibility: showLeft ? 'visible' : 'hidden',
          pointerEvents: showLeft ? 'auto' : 'none',
          overflow: 'hidden'
        }}
      >
        {left}
      </div>

      {showLeft && showRight && (
        <div
          role='separator'
          aria-orientation='vertical'
          tabIndex={0}
          title='drag to resize • double-click to reset'
          onDoubleClick={reset}
          onMouseDown={startDrag}
          onTouchStart={startDrag}
          onKeyDown={event => {
            if (event.key === 'ArrowLeft') setLeftSize(size => clampLeft(size - 16))
            if (event.key === 'ArrowRight') setLeftSize(size => clampLeft(size + 16))
            requestAnimationFrame(enforceBounds)
          }}
          style={{
            borderRadius: '18px',
            flex: '0 0 auto',
            width: handleW,
            cursor: 'col-resize',
            touchAction: 'none',
            backgroundColor: theme.atmosphericBay,
            margin: 'auto 5px',
            height: '50%'
          }}
        />
      )}

      <div
        style={{
          flex: showRight ? '1 1 auto' : '0 0 auto',
          width: showRight ? undefined : 0,
          minWidth: showRight ? 0 : 0,
          visibility: showRight ? 'visible' : 'hidden',
          pointerEvents: showRight ? 'auto' : 'none',
          overflow: 'hidden'
        }}
      >
        {right}
      </div>
    </div>
  )
}

export default function ChatView ({ routeChatId } = {}) {
  const theme = useContext(ThemeContext)
  const isMobileViewport = useMobileViewport()
  const { activeRouteKey, handleRouteEdgeDrag, setRouteLabelOverride } = useMobileRouteFrame()
  const navigate = useNavigate()
  const location = useLocation()
  const { chatId = '' } = useParams()
  const { userState } = useUserReduxState()
  const feedModeMenuRef = useRef(null)
  const conversationFilterMenuRef = useRef(null)
  const isLiveMode = process.env.REACT_APP_DATA_MODE === 'LIVE'

  /** Demo-only: always show encrypted-history PIN UI for layout QA. Set false for normal demo chat. */
  const DEBUG_MESSAGE_VAULT_PROMPT_IN_DEMO = false

  const [search, setSearch] = useState('')
  const [isFeedModeMenuOpen, setIsFeedModeMenuOpen] = useState(false)
  const [isConversationFilterMenuOpen, setIsConversationFilterMenuOpen] = useState(false)
  const [sidebarMode, setSidebarMode] = useState(SIDEBAR_MODES.CONVERSATIONS)
  const [conversationFilter, setConversationFilter] = useState('all')
  const [messageRequestAccess, setMessageRequestAccess] = useState(0)
  const [showLeftPanel, setShowLeftPanel] = useState(true)
  const [showMiddlePanel, setShowMiddlePanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(false)
  const [mobilePanelIndex, setMobilePanelIndex] = useState(0)
  const [selectedConversationId, setSelectedConversationId] = useState('')
  const [promotedConversationId, setPromotedConversationId] = useState('')
  const [draftConversations, setDraftConversations] = useState([])
  const [draftUserSearchResults, setDraftUserSearchResults] = useState([])
  const [isSearchingDraftUsers, setIsSearchingDraftUsers] = useState(false)
  const [readConversationIds, setReadConversationIds] = useState([])
  const [localMessagesByConversation, setLocalMessagesByConversation] = useState({})
  const [liveConversations, setLiveConversations] = useState([])
  const [liveRequests, setLiveRequests] = useState([])
  const [isLoadingLiveConversations, setIsLoadingLiveConversations] = useState(false)
  const [isLoadingLiveRequests, setIsLoadingLiveRequests] = useState(false)
  const [signalDmClient, setSignalDmClient] = useState(null)
  const [isSignalDmInitializing, setIsSignalDmInitializing] = useState(false)
  const [messageVaultState, setMessageVaultState] = useState({ exists: false, unlocked: false })
  const [messageVaultPassphrase, setMessageVaultPassphrase] = useState('')
  const [messageVaultConfirmPassphrase, setMessageVaultConfirmPassphrase] = useState('')
  const [isMessageVaultUnlocking, setIsMessageVaultUnlocking] = useState(false)
  const [mentionJumpRequest, setMentionJumpRequest] = useState(null)
  const didHydrateRouteSelectionRef = useRef(false)
  const dmRouteDraftHandledKeyRef = useRef(null)
  const pendingEncryptedTextsRef = useRef(pendingEncryptedTextByClientMessageId)
  const decryptedMessageTextRef = useRef(decryptedDmMessageTextCache)

  useEffect(() => {
    if (activeRouteKey !== 'chat') {
      setRouteLabelOverride('chat')
      return undefined
    }

    const label = mobilePanelIndex === 0
      ? 'Chat List'
      : mobilePanelIndex === 2
        ? 'Chat Meta'
        : 'Chat DM'

    setRouteLabelOverride('chat', label)
    return () => setRouteLabelOverride('chat')
  }, [activeRouteKey, mobilePanelIndex, setRouteLabelOverride])

  const selfMember = useMemo(() => buildSelfMember(userState, theme), [userState, theme])
  const demoConversations = useMemo(() => createDemoConversations(selfMember, theme), [selfMember, theme])
  const conversationsSource = isLiveMode ? liveConversations : demoConversations
  const isDraftMode = sidebarMode === SIDEBAR_MODES.DRAFT
  const isSettingsMode = sidebarMode === SIDEBAR_MODES.SETTINGS
  const conversations = useMemo(() => {
    const normalizeConversation = conversation => {
      const conversationId = conversation?.id || conversation?.threadId
      const localMessages = isLiveMode ? [] : (localMessagesByConversation[conversationId] || [])
      const mergedMessages = [...(conversation?.messages || []), ...localMessages]
        .sort((a, b) => (a?.meta?.postedEpoch || 0) - (b?.meta?.postedEpoch || 0))

      return {
        ...conversation,
        id: conversationId,
        routeChatId: humanReadableIdConvert(conversation?.member?._id),
        messages: mergedMessages,
        unreadCount: readConversationIds.includes(conversationId) ? 0 : (conversation?.unreadCount || 0),
        lastActive: mergedMessages[mergedMessages.length - 1]?.meta?.postedEpoch || conversation?.lastActive || 0,
        isEncrypted: Boolean(conversation?.isEncrypted),
        isBeta: conversation?.isBeta !== false
      }
    }

    const draftOnlyConversations = draftConversations.filter(draftConversation =>
      !conversationsSource.some(conversation =>
        humanReadableIdConvert(conversation?.member?._id) === humanReadableIdConvert(draftConversation?.member?._id)
      )
    )

    const sortedConversations = sortConversationsByActivity([
      ...conversationsSource.map(normalizeConversation),
      ...draftOnlyConversations.map(normalizeConversation)
    ])

    if (!promotedConversationId) return sortedConversations

    const promotedConversation = sortedConversations.find(conversation => conversation.id === promotedConversationId)
    if (!promotedConversation) return sortedConversations

    return [
      promotedConversation,
      ...sortedConversations.filter(conversation => conversation.id !== promotedConversationId)
    ]
  }, [conversationsSource, draftConversations, isLiveMode, localMessagesByConversation, promotedConversationId, readConversationIds])

  const filteredConversations = useMemo(() => {
    const normalizedSearch = (isDraftMode || isSettingsMode) ? '' : search.trim().toLowerCase()
    const searchedConversations = normalizedSearch
      ? conversations.filter(conversation => {
        const memberName = getMemberName(conversation.member).toLowerCase()
        const lastMessage = buildConversationPreview(conversation.messages[conversation.messages.length - 1]).toLowerCase()
        return memberName.includes(normalizedSearch) || lastMessage.includes(normalizedSearch)
      })
      : conversations

    if (conversationFilter === 'unread') return searchedConversations.filter(conversation => (conversation?.unreadCount || 0) > 0)
    if (conversationFilter === 'requests') return searchedConversations.filter(conversation => conversation?.isDraft || conversation?.isRequestPending)

    return searchedConversations
  }, [conversationFilter, conversations, isDraftMode, isSettingsMode, search])

  const draftAvailableMembers = useMemo(() => {
    const selfComparableId = humanReadableIdConvert(selfMember?._id)
    const normalizedSearch = search.trim().toLowerCase()
    const members = isLiveMode ? draftUserSearchResults : demoConversations.map(conversation => conversation.member)

    return uniqueMembersById(members)
      .filter(member => humanReadableIdConvert(member?._id) !== selfComparableId)
      .filter(member => {
        if (isLiveMode || !normalizedSearch) return true
        return getMemberName(member).toLowerCase().includes(normalizedSearch) ||
          getMemberSubtitle(member).toLowerCase().includes(normalizedSearch)
      })
  }, [demoConversations, draftUserSearchResults, isLiveMode, search, selfMember?._id])

  const requestedChatId = String(routeChatId || chatId || '').trim()

  const incomingRequests = useMemo(() =>
    liveRequests.filter(request => request?.direction === 'incoming'),
  [liveRequests])

  const visibleIncomingRequests = useMemo(() => {
    if (conversationFilter === 'requests') return incomingRequests
    if (conversationFilter === 'all') return incomingRequests
    return []
  }, [conversationFilter, incomingRequests])

  const setPendingEncryptedText = useCallback((clientMessageId, text) => {
    if (!clientMessageId) return

    pendingEncryptedTextsRef.current[clientMessageId] = text
  }, [])

  const popPendingEncryptedText = useCallback((clientMessageId) => {
    if (!clientMessageId) return undefined

    const nextText = pendingEncryptedTextsRef.current[clientMessageId]
    delete pendingEncryptedTextsRef.current[clientMessageId]

    return nextText
  }, [])

  const peekPendingEncryptedText = useCallback((clientMessageId) => {
    if (!clientMessageId) return undefined
    return pendingEncryptedTextsRef.current[clientMessageId]
  }, [])

  const handleMessageVaultSubmit = useCallback(async () => {
    if (!signalDmClient) return

    try {
      setIsMessageVaultUnlocking(true)

      const passphrase = String(messageVaultPassphrase || '')
      if (!/^\d{4}$/.test(passphrase)) {
        throw new Error('Enter a 4-digit PIN.')
      }
      if (!messageVaultState.exists && passphrase !== messageVaultConfirmPassphrase) {
        throw new Error('PINs do not match.')
      }

      const nextState = messageVaultState.exists
        ? await signalDmClient.unlockMessageVault(passphrase)
        : await signalDmClient.setupMessageVault(passphrase)

      setMessageVaultState(nextState)
      setMessageVaultPassphrase('')
      setMessageVaultConfirmPassphrase('')
    } catch (err) {
      const errorMessage = err?.message || 'Unable to unlock encrypted message history.'
      emitNotificationEvent('Error', errorMessage, '', theme._p_red)
    } finally {
      setIsMessageVaultUnlocking(false)
    }
  }, [
    messageVaultConfirmPassphrase,
    messageVaultPassphrase,
    messageVaultState.exists,
    signalDmClient,
    theme._p_red
  ])

  const decryptLiveMessage = useCallback(async (message, counterpartyId, options = {}) => {
    if (!isEncryptedDmMessage(message)) return message

    const clientMessageId = message?.contents?.encrypted?.clientMessageId

    if (!messageVaultState.unlocked && !options?.allowSignalWhenVaultLocked) {
      throw new Error('Encrypted history is locked.')
    }

    const cachedMemoryText = message?._id ? decryptedMessageTextRef.current[message._id] : undefined
    if (cachedMemoryText &&
      cachedMemoryText !== ENCRYPTED_OWN_MESSAGE_FALLBACK &&
      cachedMemoryText !== ENCRYPTED_UNAVAILABLE_FALLBACK) {
      return {
        ...message,
        contents: {
          ...message.contents,
          text: cachedMemoryText
        }
      }
    }

    const cachedText = await signalDmClient?.loadEncryptedMessageCache?.({
      clientMessageId,
      messageId: message?._id
    })
    if (cachedText) {
      if (message?._id) decryptedMessageTextRef.current[message._id] = cachedText

      return {
        ...message,
        contents: {
          ...message.contents,
          text: cachedText
        }
      }
    }

    const isOwnMessage = humanReadableIdConvert(message?.meta?.poster?.uuid) === humanReadableIdConvert(selfMember?._id)
    if (isOwnMessage) {
      let ownText = options?.retainOwnPending
        ? peekPendingEncryptedText(clientMessageId)
        : popPendingEncryptedText(clientMessageId)
      const resolvedText = ownText || ENCRYPTED_OWN_MESSAGE_FALLBACK
      if (ownText && message?._id) decryptedMessageTextRef.current[message._id] = ownText
      if (ownText && signalDmClient?.saveEncryptedMessageCache) {
        await signalDmClient.saveEncryptedMessageCache({
          clientMessageId,
          messageId: message?._id,
          text: ownText,
          counterpartyId
        })
      }

      return {
        ...message,
        contents: {
          ...message.contents,
          text: resolvedText
        }
      }
    }

    if (!signalDmClient) throw new Error('Encrypted DMs are not ready yet.')
    const decryptedMessage = await signalDmClient.decryptDmMessage(message)
    const decryptedText = decryptedMessage?.contents?.text || ''
    if (message?._id) decryptedMessageTextRef.current[message._id] = decryptedText
    if (decryptedText && signalDmClient?.saveEncryptedMessageCache) {
      await signalDmClient.saveEncryptedMessageCache({
        clientMessageId,
        messageId: message?._id,
        text: decryptedText,
        counterpartyId
      })
    }
    return decryptedMessage
  }, [messageVaultState.unlocked, peekPendingEncryptedText, popPendingEncryptedText, selfMember?._id, signalDmClient])

  const safelyDecryptLiveMessage = useCallback(async (message, counterpartyId, options = {}) => {
    try {
      return await decryptLiveMessage(message, counterpartyId, options)
    } catch (_) {
      return {
        ...message,
        contents: {
          ...message?.contents,
          text: message?.contents?.text || ENCRYPTED_UNAVAILABLE_FALLBACK
        }
      }
    }
  }, [decryptLiveMessage])

  const decryptLiveConversation = useCallback(async (conversation) => {
    const messages = await Promise.all((conversation?.messages || [])
      .map(message => safelyDecryptLiveMessage(message, conversation?.member?._id)))

    return {
      ...conversation,
      messages,
      lastMessage: messages.at(-1) || conversation?.lastMessage
    }
  }, [safelyDecryptLiveMessage])

  const decryptLiveRequest = useCallback(async (request) => {
    if (!request?.message) return request

    return {
      ...request,
      message: await safelyDecryptLiveMessage(request.message, request?.member?._id, { retainOwnPending: request?.direction === 'outgoing' })
    }
  }, [safelyDecryptLiveMessage])

  useEffect(() => {
    if (!isLiveMode || !userState?.uuid) return undefined

    let isActive = true

    const initializeEncryptedDms = async () => {
      try {
        setIsSignalDmInitializing(true)
        const clientRef = await initializeSignalDmClient({ userId: userState.uuid })
        if (!CHAT_SOCKET?.socket?.connected) {
          const didConnect = await CHAT_SOCKET?.connect()
          if (!didConnect) throw new Error('Failed to connect to chat service.')
        }

        const bundle = await clientRef.getBundle()
        const ack = await emitAck(CHAT_SOCKET, 'dm#crypto:bundle:publish', { bundle })
        if (!ack?.success) throw new Error(ack?.message || 'Failed to publish encrypted DM keys.')

        const vaultState = await clientRef.getMessageVaultState()
        if (isActive) {
          setSignalDmClient(clientRef)
          setMessageVaultState(vaultState)
        }
      } catch (err) {
        if (isActive) {
          setSignalDmClient(null)
        }
        emitNotificationEvent('Encrypted chat unavailable', err?.message || 'Signal encrypted DMs failed to initialize.', '', theme._p_red)
      } finally {
        if (isActive) setIsSignalDmInitializing(false)
      }
    }

    initializeEncryptedDms()

    return () => {
      isActive = false
    }
  }, [isLiveMode, theme._p_red, userState?.uuid])

  const handleLoadLiveConversations = useCallback(async () => {
    if (!isLiveMode || !userState?.uuid || !signalDmClient) return

    try {
      setIsLoadingLiveConversations(true)
      if (!CHAT_SOCKET?.socket?.connected) {
        const didConnect = await CHAT_SOCKET?.connect()
        if (!didConnect) throw new Error('Failed to connect to chat service.')
      }

      const ack = await emitAck(CHAT_SOCKET, 'dm#thread:list')
      if (!ack?.success) throw new Error(ack?.message || 'Failed to load conversations.')

      const decryptedThreads = await Promise.all((ack?.data?.threads || []).map(decryptLiveConversation))

      didHydrateRouteSelectionRef.current = false
      setLiveConversations(decryptedThreads)
    } catch (err) {
      emitNotificationEvent('Chat unavailable', err?.message || 'Failed to load conversations.', '', theme._p_red)
    } finally {
      setIsLoadingLiveConversations(false)
    }
  }, [decryptLiveConversation, isLiveMode, signalDmClient, theme._p_red, userState?.uuid])

  const handleLoadLiveRequests = useCallback(async () => {
    if (!isLiveMode || !userState?.uuid || !signalDmClient) return

    try {
      setIsLoadingLiveRequests(true)
      if (!CHAT_SOCKET?.socket?.connected) {
        const didConnect = await CHAT_SOCKET?.connect()
        if (!didConnect) throw new Error('Failed to connect to chat service.')
      }

      const ack = await emitAck(CHAT_SOCKET, 'dm#request:list')
      if (!ack?.success) throw new Error(ack?.message || 'Failed to load message requests.')

      const decryptedRequests = await Promise.all((ack?.data?.requests || []).map(decryptLiveRequest))
      setLiveRequests(decryptedRequests)
    } catch (err) {
      emitNotificationEvent('Requests unavailable', err?.message || 'Failed to load message requests.', '', theme._p_red)
    } finally {
      setIsLoadingLiveRequests(false)
    }
  }, [decryptLiveRequest, isLiveMode, signalDmClient, theme._p_red, userState?.uuid])

  useEffect(() => {
    if (!isLiveMode || !userState?.uuid || !signalDmClient) return
    handleLoadLiveConversations()
    handleLoadLiveRequests()
  }, [handleLoadLiveConversations, handleLoadLiveRequests, isLiveMode, messageVaultState.unlocked, signalDmClient, userState?.uuid])

  useEffect(() => {
    if (!isLiveMode || !signalDmClient?.saveEncryptedMessageCache || !messageVaultState.unlocked) return

    const cacheWrites = liveConversations.flatMap(conversation =>
      (conversation.messages || [])
        .filter(message => {
          const messageText = String(message?.contents?.text || '')
          return isEncryptedDmMessage(message) &&
            messageText &&
            messageText !== ENCRYPTED_OWN_MESSAGE_FALLBACK &&
            messageText !== ENCRYPTED_UNAVAILABLE_FALLBACK
        })
        .map(message => signalDmClient.saveEncryptedMessageCache({
          clientMessageId: message?.contents?.encrypted?.clientMessageId,
          messageId: message?._id,
          text: message?.contents?.text,
          counterpartyId: conversation?.member?._id
        }))
    )

    if (cacheWrites.length) Promise.all(cacheWrites).catch(() => {})
  }, [isLiveMode, liveConversations, messageVaultState.unlocked, signalDmClient])

  useEffect(() => {
    if (!isLiveMode || !isDraftMode || !userState?.uuid) return undefined

    const trimmedSearch = String(search || '').trim()
    if (!trimmedSearch) {
      setDraftUserSearchResults([])
      setIsSearchingDraftUsers(false)
      return undefined
    }

    let isActive = true
    const timer = setTimeout(async () => {
      try {
        setIsSearchingDraftUsers(true)
        if (!CHAT_SOCKET?.socket?.connected) {
          const didConnect = await CHAT_SOCKET?.connect()
          if (!didConnect) throw new Error('Failed to connect to chat service.')
        }

        const ack = await emitAck(CHAT_SOCKET, 'dm#user:search', { query: trimmedSearch, limit: 25 })
        if (!ack?.success) throw new Error(ack?.message || 'Search unavailable.')
        if (isActive) setDraftUserSearchResults(ack?.data?.members || [])
      } catch (err) {
        if (isActive) setDraftUserSearchResults([])
        emitNotificationEvent('Search unavailable', err?.message || 'Unable to search users right now.', '', theme._p_red)
      } finally {
        if (isActive) setIsSearchingDraftUsers(false)
      }
    }, 180)

    return () => {
      isActive = false
      clearTimeout(timer)
    }
  }, [isDraftMode, isLiveMode, search, theme._p_red, userState?.uuid])

  useEffect(() => {
    if (!isLiveMode || !signalDmClient) return

    const handleIncomingDmMessage = async ({ data }) => {
      try {
        const decryptedMessage = await decryptLiveMessage(data?.message, data?.member?._id, { allowSignalWhenVaultLocked: true })
        setLiveConversations(previous => upsertConversationWithIncomingMessage(previous, {
          ...data,
          message: decryptedMessage
        }))
      } catch (err) {
        emitNotificationEvent('Decrypt failed', err?.message || 'Unable to decrypt incoming message.', '', theme._p_red)
      }
    }
    const handleDmRequestUpdate = async ({ data }) => {
      const action = data?.action
      const request = data?.request
      if (!request?.requestId) return

      let nextRequest = request
      try {
        nextRequest = {
          ...request,
          message: await safelyDecryptLiveMessage(request.message, request?.member?._id, {
            retainOwnPending: request?.direction === 'outgoing',
            allowSignalWhenVaultLocked: true
          })
        }
      } catch (err) {
        emitNotificationEvent('Decrypt failed', err?.message || 'Unable to decrypt message request.', '', theme._p_red)
      }

      setLiveRequests(previous => {
        if (['accepted', 'dismissed'].includes(action)) return removeRequestById(previous, nextRequest.requestId)
        return upsertRequest(previous, nextRequest)
      })
    }
    const handleDmMessageDelete = ({ data }) => {
      const threadId = data?.threadId
      const messageId = data?.messageId
      if (!threadId || !messageId) return

      delete decryptedMessageTextRef.current[messageId]
      setLiveConversations(previous => previous.map(conversation =>
        conversation.id === threadId || conversation.threadId === threadId
          ? {
            ...conversation,
            messages: (conversation.messages || []).filter(message => String(message?._id) !== String(messageId))
          }
          : conversation
      ))
    }
    const handleReconnect = () => {
      handleLoadLiveConversations()
      handleLoadLiveRequests()
    }

    CHAT_SOCKET?.on('dm#message:ack', handleIncomingDmMessage)
    CHAT_SOCKET?.on('dm#message:delete', handleDmMessageDelete)
    CHAT_SOCKET?.on('dm#request:ack', handleDmRequestUpdate)
    CHAT_SOCKET?.on('connect', handleReconnect)

    return () => {
      CHAT_SOCKET?.off('dm#message:ack', handleIncomingDmMessage)
      CHAT_SOCKET?.off('dm#message:delete', handleDmMessageDelete)
      CHAT_SOCKET?.off('dm#request:ack', handleDmRequestUpdate)
      CHAT_SOCKET?.off('connect', handleReconnect)
    }
  }, [decryptLiveMessage, handleLoadLiveConversations, handleLoadLiveRequests, isLiveMode, safelyDecryptLiveMessage, signalDmClient, theme._p_red])

  useEffect(() => {
    if (activeRouteKey !== 'chat') return
    if (didHydrateRouteSelectionRef.current) return
    if (!conversations.length) return

    const requestedConversation = requestedChatId
      ? conversations.find(conversation => conversation.routeChatId === requestedChatId)
      : null

    if (requestedConversation) {
      setSelectedConversationId(requestedConversation.id)
    } else if (!selectedConversationId) {
      setSelectedConversationId(conversations[0]?.id || '')
    }

    didHydrateRouteSelectionRef.current = true
  }, [activeRouteKey, conversations, requestedChatId, selectedConversationId])

  useEffect(() => {
    if (isDraftMode || isSettingsMode) return
    if (!didHydrateRouteSelectionRef.current) return

    if (!filteredConversations.length) {
      setSelectedConversationId('')
      return
    }

    if (!selectedConversationId) return

    if (!filteredConversations.some(conversation => conversation.id === selectedConversationId)) {
      setSelectedConversationId(filteredConversations[0].id)
    }
  }, [filteredConversations, isDraftMode, isSettingsMode, selectedConversationId])

  const selectedConversation = useMemo(() =>
    filteredConversations.find(conversation => conversation.id === selectedConversationId) ||
    conversations.find(conversation => conversation.id === selectedConversationId) ||
    filteredConversations[0] ||
    conversations[0] ||
    null,
  [filteredConversations, conversations, selectedConversationId])

  useEffect(() => {
    if (!isFeedModeMenuOpen) return

    const handleMouseDown = (event) => {
      if (!feedModeMenuRef.current?.contains(event.target)) {
        setIsFeedModeMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [isFeedModeMenuOpen])

  useEffect(() => {
    if (!isConversationFilterMenuOpen) return

    const handleMouseDown = (event) => {
      if (!conversationFilterMenuRef.current?.contains(event.target)) {
        setIsConversationFilterMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [isConversationFilterMenuOpen])

  const selfName = getMemberName(selfMember)

  const selectedConversationMentions = useMemo(() =>
    (selectedConversation?.messages || []).filter(message =>
      String(message?.contents?.text || '').toLowerCase().includes(`@${selfName.toLowerCase()}`)
    ),
  [selectedConversation, selfName])

  const handleSendMessage = useCallback(async (draftText = '') => {
    const trimmedDraft = String(draftText).trim()
    if (!trimmedDraft || !selectedConversation) return

    let clientMessageId = ''
    let targetUserId = ''
    let contents
    let recoveredExistingThread = false
    const localMessage = buildLocalMessage({
      conversationId: selectedConversation.id,
      selfMember,
      selfName,
      theme,
      text: trimmedDraft
    })

    if (isLiveMode) {
      try {
        if (!signalDmClient) throw new Error('Encrypted DMs are still initializing.')
        if (!CHAT_SOCKET?.socket?.connected) {
          const didConnect = await CHAT_SOCKET?.connect()
          if (!didConnect) throw new Error('Failed to connect to chat service.')
        }

        targetUserId = selectedConversation?.member?._id
        const bundleAck = await emitAck(CHAT_SOCKET, 'dm#crypto:bundle:fetch', { targetUserId })
        if (!bundleAck?.success) throw new Error(bundleAck?.message || 'Unable to load recipient encryption keys.')

        clientMessageId = createClientMessageId()
        contents = await signalDmClient.encryptDmMessage({
          recipientId: targetUserId,
          bundle: bundleAck?.data?.bundle,
          plaintext: trimmedDraft,
          clientMessageId
        })
        setPendingEncryptedText(clientMessageId, trimmedDraft)
        await signalDmClient.saveEncryptedMessageCache?.({
          clientMessageId,
          text: trimmedDraft,
          counterpartyId: targetUserId
        })

        let ack = selectedConversation?.isDraft
          ? await emitAck(CHAT_SOCKET, 'dm#request:create', {
            targetUserId,
            contents
          })
          : await emitAck(CHAT_SOCKET, 'dm#message:send', {
            targetUserId,
            contents
          })

        if (!ack?.success && selectedConversation?.isDraft && /direct-message thread already exists/i.test(ack?.message || '')) {
          recoveredExistingThread = true
          ack = await emitAck(CHAT_SOCKET, 'dm#message:send', {
            targetUserId,
            contents
          })
        }

        if (!ack?.success) throw new Error(ack?.message || 'Message failed to send.')
        await signalDmClient.saveEncryptedMessageCache?.({
          clientMessageId,
          messageId: ack?.data?.message?._id || ack?.data?.request?.message?._id,
          text: trimmedDraft,
          counterpartyId: targetUserId
        })

        if (selectedConversation?.isDraft) {
          if (recoveredExistingThread && ack?.data?.threadId) {
            const sentMessage = {
              ...ack.data.message,
              contents: {
                ...ack.data.message?.contents,
                text: trimmedDraft
              }
            }
            setLiveConversations(previous => upsertConversationWithIncomingMessage(previous, {
              ...ack.data,
              message: sentMessage
            }))
            setDraftConversations(previous => previous.filter(conversation => conversation.id !== selectedConversation.id))
            setSelectedConversationId(String(ack.data.threadId))
            setPromotedConversationId(String(ack.data.threadId))
            setSidebarMode(SIDEBAR_MODES.CONVERSATIONS)
            navigate(`/app/chat/${humanReadableIdConvert(targetUserId)}`)
            emitNotificationEvent('Conversation restored', `Opened your existing conversation with @${getMemberName(selectedConversation.member)}.`, '', theme._p_green)
          } else {
            setDraftConversations(previous => previous.map(conversation =>
              conversation.id === selectedConversation.id
                ? {
                  ...conversation,
                  messages: [...(conversation.messages || []), localMessage],
                  isRequestPending: true,
                  isEncrypted: true,
                  lastActive: localMessage.meta.postedEpoch
                }
                : conversation
            ))
            emitNotificationEvent('Request sent', `Your message request was sent to @${getMemberName(selectedConversation.member)}.`, '', theme._p_green)
          }
        } else {
          setDraftConversations(previous => previous.filter(conversation =>
            humanReadableIdConvert(conversation?.member?._id) !== humanReadableIdConvert(targetUserId)
          ))
          if (ack?.data?.threadId) setSelectedConversationId(String(ack.data.threadId))
        }
      } catch (err) {
        popPendingEncryptedText(clientMessageId)
        emitNotificationEvent('Message failed', err?.message || 'Message failed to send.', '', theme._p_red)
      }

      return
    }

    setLocalMessagesByConversation(previous => ({
      ...previous,
      [selectedConversation.id]: [...(previous[selectedConversation.id] || []), localMessage]
    }))
  }, [isLiveMode, navigate, popPendingEncryptedText, selectedConversation, selfMember, selfName, setPendingEncryptedText, signalDmClient, theme])

  const handleDeleteMessage = useCallback(async (message) => {
    if (!message?._id || !selectedConversation?.id) return

    if (!isLiveMode) {
      delete decryptedMessageTextRef.current[message._id]
      setLocalMessagesByConversation(previous => ({
        ...previous,
        [selectedConversation.id]: (previous[selectedConversation.id] || [])
          .filter(localMessage => String(localMessage?._id) !== String(message._id))
      }))
      return
    }

    try {
      if (!CHAT_SOCKET?.socket?.connected) {
        const didConnect = await CHAT_SOCKET?.connect()
        if (!didConnect) throw new Error('Failed to connect to chat service.')
      }

      const ack = await emitAck(CHAT_SOCKET, 'dm#message:delete', {
        threadId: selectedConversation.id,
        messageId: message._id
      })
      if (!ack?.success) throw new Error(ack?.message || 'Unable to delete message.')

      delete decryptedMessageTextRef.current[message._id]
      setLiveConversations(previous => previous.map(conversation =>
        conversation.id === selectedConversation.id || conversation.threadId === selectedConversation.id
          ? {
            ...conversation,
            messages: (conversation.messages || []).filter(messageRef => String(messageRef?._id) !== String(message._id))
          }
          : conversation
      ))
      emitNotificationEvent('Deleted', 'Message deleted.', '', theme._p_green)
    } catch (err) {
      emitNotificationEvent('Delete failed', err?.message || 'Unable to delete message.', '', theme._p_red)
    }
  }, [isLiveMode, selectedConversation?.id, theme._p_green, theme._p_red])

  const handleAcceptRequest = useCallback(async (requestId) => {
    try {
      if (!CHAT_SOCKET?.socket?.connected) {
        const didConnect = await CHAT_SOCKET?.connect()
        if (!didConnect) throw new Error('Failed to connect to chat service.')
      }

      const ack = await emitAck(CHAT_SOCKET, 'dm#request:accept', { requestId })
      if (!ack?.success) throw new Error(ack?.message || 'Unable to accept request.')

      const acceptedThread = ack?.data?.thread
      if (acceptedThread?.member?._id) {
        setSelectedConversationId(acceptedThread.threadId)
        navigate(`/app/chat/${humanReadableIdConvert(acceptedThread.member._id)}`)
      }
    } catch (err) {
      emitNotificationEvent('Accept failed', err?.message || 'Unable to accept request.', '', theme._p_red)
    }
  }, [navigate, theme._p_red])

  const handleDismissRequest = useCallback(async (requestId) => {
    try {
      if (!CHAT_SOCKET?.socket?.connected) {
        const didConnect = await CHAT_SOCKET?.connect()
        if (!didConnect) throw new Error('Failed to connect to chat service.')
      }

      const ack = await emitAck(CHAT_SOCKET, 'dm#request:dismiss', { requestId })
      if (!ack?.success) throw new Error(ack?.message || 'Unable to dismiss request.')
    } catch (err) {
      emitNotificationEvent('Dismiss failed', err?.message || 'Unable to dismiss request.', '', theme._p_red)
    }
  }, [theme._p_red])

  const handleDraftConversation = useCallback(() => {
    setSidebarMode(currentMode => currentMode === SIDEBAR_MODES.DRAFT
      ? SIDEBAR_MODES.CONVERSATIONS
      : SIDEBAR_MODES.DRAFT)
    setSearch('')
    setIsConversationFilterMenuOpen(false)
  }, [])

  const handleBackToConversations = useCallback(() => {
    setSidebarMode(SIDEBAR_MODES.CONVERSATIONS)
    setSearch('')
    setIsConversationFilterMenuOpen(false)
  }, [])

  const handleOpenSettings = useCallback(() => {
    setSidebarMode(SIDEBAR_MODES.SETTINGS)
    setSearch('')
    setIsConversationFilterMenuOpen(false)
  }, [])

  const handleSelectDraftMember = useCallback(async (member) => {
    const memberRouteId = humanReadableIdConvert(member?._id)
    const existingConversation = conversations.find(conversation => conversation.routeChatId === memberRouteId)

    if (existingConversation) {
      setSelectedConversationId(existingConversation.id)
      setPromotedConversationId(existingConversation.id)
      setSidebarMode(SIDEBAR_MODES.CONVERSATIONS)
      setConversationFilter('all')
      setSearch('')
      navigate(`/app/chat/${existingConversation.routeChatId}`)
      return
    }

    if (isLiveMode && signalDmClient) {
      try {
        if (!CHAT_SOCKET?.socket?.connected) {
          const didConnect = await CHAT_SOCKET?.connect()
          if (!didConnect) throw new Error('Failed to connect to chat service.')
        }

        const ack = await emitAck(CHAT_SOCKET, 'dm#thread:open', { targetUserId: member?._id })
        if (ack?.success && ack?.data?.thread) {
          const restoredConversation = await decryptLiveConversation(ack.data.thread)
          setLiveConversations(previous => upsertLiveConversation(previous, restoredConversation))
          setSelectedConversationId(restoredConversation.threadId)
          setPromotedConversationId(restoredConversation.threadId)
          setSidebarMode(SIDEBAR_MODES.CONVERSATIONS)
          setConversationFilter('all')
          setSearch('')
          navigate(`/app/chat/${restoredConversation.routeChatId || memberRouteId}`)
          return
        }
      } catch (_) {}
    }

    const nextConversation = buildDraftConversation(member)
    setDraftConversations(previous => [
      nextConversation,
      ...previous.filter(conversation => conversation.routeChatId !== memberRouteId)
    ])
    setSelectedConversationId(nextConversation.id)
    setPromotedConversationId(nextConversation.id)
    setSidebarMode(SIDEBAR_MODES.CONVERSATIONS)
    setConversationFilter('all')
    setSearch('')
    navigate(`/app/chat/${nextConversation.routeChatId}`)
  }, [conversations, decryptLiveConversation, isLiveMode, navigate, signalDmClient])

  useEffect(() => {
    if (activeRouteKey !== 'chat') return
    const member = location.state?.dmDraftMember
    if (!member) return
    const memberRouteId = humanReadableIdConvert(member._id || member.uuid)
    if (!memberRouteId || memberRouteId !== requestedChatId) return

    const dedupeKey = `${location.key}:${memberRouteId}`
    if (dmRouteDraftHandledKeyRef.current === dedupeKey) return
    dmRouteDraftHandledKeyRef.current = dedupeKey

    void (async () => {
      await handleSelectDraftMember(member)
      navigate(`${location.pathname}${location.search || ''}`, { replace: true, state: {} })
    })()
  }, [
    activeRouteKey,
    handleSelectDraftMember,
    location.key,
    location.pathname,
    location.search,
    location.state,
    navigate,
    requestedChatId
  ])

  const handleConversationFilterSelect = useCallback((filterKey) => {
    setConversationFilter(filterKey)
    setIsConversationFilterMenuOpen(false)
  }, [])

  const handleMarkAllAsRead = useCallback(() => {
    setReadConversationIds(previous => Array.from(new Set([
      ...previous,
      ...filteredConversations.map(conversation => conversation.id)
    ])))
    setConversationFilter('all')
    setIsConversationFilterMenuOpen(false)
    emitNotificationEvent('Marked as read', 'All visible conversations have been marked as read.', '', theme._p_green)
  }, [filteredConversations, theme._p_green])

  const handleFeedModeSelect = (modeKey) => {
    setIsFeedModeMenuOpen(false)
    if (modeKey === 'message') return
    navigate(FEED_MODE_ROUTE_BY_KEY[modeKey] || '/app/streams')
  }

  useEffect(() => {
    if (activeRouteKey !== 'chat') return

    const selectedConversation = conversations.find(conversation => conversation.id === selectedConversationId)
    const nextChatId = String(selectedConversation?.routeChatId || '').trim()

    if (!nextChatId) return
    if (requestedChatId === nextChatId) return

    navigate(`/app/chat/${nextChatId}`, { replace: true })
  }, [activeRouteKey, conversations, navigate, requestedChatId, selectedConversationId])

  const detailMembers = useMemo(() => {
    if (!selectedConversation) return []

    return [selfMember, selectedConversation.member].map(member => ({
      key: String(member?._id),
      avatar: <Avatar member={member}/>,
      color: getMemberColors(member, theme).name,
      name: getMemberName(member),
      meta: humanReadableIdConvert(member?._id) === humanReadableIdConvert(selfMember?._id)
        ? 'You'
        : (selectedConversation?.isBeta ? 'DM beta' : 'Direct message')
    }))
  }, [selectedConversation, selfMember, theme])

  const handleMentionJump = useCallback((messageId) => {
    if (!messageId) return

    const jumpToMention = () => setMentionJumpRequest({ messageId, token: Date.now() })

    if (isMobileViewport) {
      setMobilePanelIndex(1)
      requestAnimationFrame(jumpToMention)
      return
    }

    jumpToMention()
  }, [isMobileViewport])

  const detailMentions = useMemo(() =>
    selectedConversationMentions.slice(-3).reverse().map(message => ({
      key: message._id,
      text: message?.contents?.text,
      timestamp: formatClockTime(message?.meta?.postedEpoch),
      onClick: () => handleMentionJump(message._id)
    })),
  [handleMentionJump, selectedConversationMentions])

  const renderSettingsList = () => (
    <SettingsList>
      <SettingsSection>
        <SettingsSectionTitle>Allow message requests from:</SettingsSectionTitle>
        <SettingsDescription>
          Choose who can start a direct-message request.
        </SettingsDescription>

        <SettingsOptionRow>
          <span>No One</span>
          <Checkbox
            isToggled={messageRequestAccess === 'none'}
            onClick={() => setMessageRequestAccess(current => current === 'none' ? 0 : 'none')}
          />
        </SettingsOptionRow>

        <SettingsOptionRow style={{
          alignItems: 'flex-start',
          flexDirection: 'column',
          gap: 4,
          opacity: typeof messageRequestAccess === 'number' ? 1 : 0.68
        }}>
          <span>
            Access Pass Restriction
            <span style={{ opacity: 0.62, marginLeft: 6 }}>
              {typeof messageRequestAccess === 'number'
                ? ACCESS_PASS_RESTRICTION_LABELS[messageRequestAccess]
                : 'Standard and above'}
            </span>
          </span>
          <AccessSelector
            accessLevel={typeof messageRequestAccess === 'number' ? messageRequestAccess : 0}
            restrictedLevel={userState?.accessLevel || 0}
            displayIcons={true}
            stateMirror={setMessageRequestAccess}
            sx={{ margin: '12px 0' }}
          />
        </SettingsOptionRow>

      </SettingsSection>

      <SettingsSection>
        <SettingsOptionRow>
          <span>Enable audio and video calling</span>
          <div style={{ opacity: 0.45, pointerEvents: 'none' }}>
            <Toggle
              initState={false}
            />
          </div>
        </SettingsOptionRow>
        <SettingsDescription style={{ marginTop: 8, marginBottom: 0 }}>
          Video/audio is not available in PubSub beta.
        </SettingsDescription>
      </SettingsSection>

      <SettingsSection>
        <SettingsOptionRow>
          <span>Allow messages from my subscribers</span>
          <Checkbox isToggled={false} isDisabled={true}/>
        </SettingsOptionRow>
        <SettingsDescription style={{ marginTop: 8, marginBottom: 0 }}>
          Subscriber messaging is not available in PubSub beta.
        </SettingsDescription>
      </SettingsSection>
    </SettingsList>
  )

  const renderConversationList = () => (
    <SidebarShell>
      <SidebarOverlayHeader>
        <SidebarTitleRow>
          <SidebarTitleGroup $hideMobile={!isSettingsMode}>
            <ChatIconStyled color={theme.textino}/>
            <PanelTitle>{isSettingsMode ? 'Settings' : (isDraftMode ? 'Start Chat' : 'Chat')}</PanelTitle>
          </SidebarTitleGroup>

          {(!isMobileViewport || isSettingsMode || isDraftMode) && (
            <SidebarActionGroup $hideMobile={!isSettingsMode}>
              {isSettingsMode && (
                <Button
                  contents={<XIconStyled color={theme.textino}/>}
                  width={MOBILE_CONVERSATION_ACTION_HEIGHT}
                  height={MOBILE_CONVERSATION_ACTION_HEIGHT}
                  margin={'0'}
                  padding={'0'}
                  backgroundColor={theme.atmosphericBay}
                  borderStyle={'none'}
                  borderRadius={'999px'}
                  hoverColor={theme.liteSpaceBay}
                  onClick={handleBackToConversations}
                  tooltipContents={'Close'}
                  tooltipPlacement={'bottom'}
                />
              )}
              {!isDraftMode && !isSettingsMode && (
                <div ref={conversationFilterMenuRef} style={{ position: 'relative', zIndex: 10 }}>
                  <Button
                    contents={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: theme.textino }}>
                        <span>All</span>
                        <ChevronDownIcon color={theme.textino}/>
                      </div>
                    }
                    width={'62px'}
                    height={DESKTOP_CONVERSATION_ACTION_HEIGHT}
                    margin={'0'}
                    padding={'0 10px'}
                    backgroundColor={theme.atmosphericBay}
                    borderStyle={'none'}
                    borderRadius={'999px'}
                    hoverColor={theme.liteSpaceBay}
                    onClick={() => setIsConversationFilterMenuOpen(open => !open)}
                    tooltipContents={'Filter conversations'}
                    tooltipPlacement={'bottom'}
                  />

                  {isConversationFilterMenuOpen && (
                    <FilterMenuShell>
                      {CONVERSATION_FILTERS.map(filter => (
                        <FilterMenuButton
                          key={filter.key}
                          $selected={conversationFilter === filter.key}
                          onClick={() => handleConversationFilterSelect(filter.key)}
                        >
                          <span>{filter.label}</span>
                        </FilterMenuButton>
                      ))}

                      <div style={{ height: 1, margin: '8px 6px', backgroundColor: theme.textino + '10' }}/>

                      <FilterMenuButton onClick={handleOpenSettings}>
                        <span>Settings</span>
                      </FilterMenuButton>
                      <FilterMenuButton onClick={handleMarkAllAsRead}>
                        <span>Mark all as read</span>
                      </FilterMenuButton>
                    </FilterMenuShell>
                  )}
                </div>
              )}
              {!isSettingsMode && (
                <Button
                  contents={isDraftMode ? <XIconStyled color={theme.textino}/> : <ChatAddIconStyled color={theme.textino}/>}
                  width={DESKTOP_CONVERSATION_ACTION_HEIGHT}
                  height={DESKTOP_CONVERSATION_ACTION_HEIGHT}
                  margin={'0'}
                  padding={'0'}
                  backgroundColor={theme.atmosphericBay}
                  borderStyle={'none'}
                  borderRadius={'999px'}
                  hoverColor={theme.liteSpaceBay}
                  onClick={handleDraftConversation}
                  tooltipContents={isDraftMode ? 'Close' : 'Add chat'}
                  tooltipPlacement={'bottom'}
                />
              )}
            </SidebarActionGroup>
          )}
        </SidebarTitleRow>

        {!isSettingsMode && <SearchRow>
          <SearchShell>
            <div style={{
              height: 38,
              width: 25,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              position: 'relative'
            }}>
              <SearchSVG style={{
                marginLeft: 10,
                height: 14,
                width: 14,
                fill: theme.textino + '80'
              }}/>
            </div>

            <Field
              text={search}
              setText={setSearch}
              displayCharCount={false}
              initText={isDraftMode ? 'Search users' : 'Search chat'}
              sx={{
                fontWeight: '300',
                margin: 0,
                width: '100%',
                '& > div': {
                  minHeight: '35px',
                  borderStyle: 'none',
                  backgroundColor: 'transparent',
                  '& > div': {
                    width: '100%'
                  }
                }
              }}
              onSubmit={setSearch}
              enterKeySubmit={true}
              clearOnSubmit={false}
            />
          </SearchShell>

          {isMobileViewport && <SearchActionGroup $showMobile>
            {!isDraftMode && (
              <>
                <div ref={conversationFilterMenuRef} style={{ position: 'relative', zIndex: 10 }}>
                  <Button
                    contents={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: theme.textino }}>
                        <span>All</span>
                        <ChevronDownIcon color={theme.textino}/>
                      </div>
                    }
                    width={'62px'}
                    height={MOBILE_CONVERSATION_ACTION_HEIGHT}
                    margin={'0'}
                    padding={'0 10px'}
                    backgroundColor={theme.atmosphericBay}
                    borderStyle={'none'}
                    borderRadius={'999px'}
                    hoverColor={theme.liteSpaceBay}
                    onClick={() => setIsConversationFilterMenuOpen(open => !open)}
                    tooltipContents={'Filter conversations'}
                    tooltipPlacement={'bottom'}
                  />

                  {isConversationFilterMenuOpen && (
                    <FilterMenuShell>
                      {CONVERSATION_FILTERS.map(filter => (
                        <FilterMenuButton
                          key={filter.key}
                          $selected={conversationFilter === filter.key}
                          onClick={() => handleConversationFilterSelect(filter.key)}
                        >
                          <span>{filter.label}</span>
                        </FilterMenuButton>
                      ))}

                      <div style={{ height: 1, margin: '8px 6px', backgroundColor: theme.textino + '10' }}/>

                      <FilterMenuButton onClick={handleOpenSettings}>
                        <span>Settings</span>
                      </FilterMenuButton>
                      <FilterMenuButton onClick={handleMarkAllAsRead}>
                        <span>Mark all as read</span>
                      </FilterMenuButton>
                    </FilterMenuShell>
                  )}
                </div>
                <Button
                  contents={<ChatAddIconStyled color={theme.textino}/>}
                  width={MOBILE_CONVERSATION_ACTION_HEIGHT}
                  height={MOBILE_CONVERSATION_ACTION_HEIGHT}
                  margin={'0'}
                  padding={'0'}
                  backgroundColor={theme.atmosphericBay}
                  borderStyle={'none'}
                  borderRadius={'999px'}
                  hoverColor={theme.liteSpaceBay}
                  onClick={handleDraftConversation}
                  tooltipContents={'Add chat'}
                  tooltipPlacement={'bottom'}
                />
              </>
            )}
            {isDraftMode && (
              <Button
                contents={<XIconStyled color={theme.textino}/>}
                width={MOBILE_CONVERSATION_ACTION_HEIGHT}
                height={MOBILE_CONVERSATION_ACTION_HEIGHT}
                margin={'0'}
                padding={'0'}
                backgroundColor={theme.atmosphericBay}
                borderStyle={'none'}
                borderRadius={'999px'}
                hoverColor={theme.liteSpaceBay}
                onClick={handleDraftConversation}
                tooltipContents={'Close'}
                tooltipPlacement={'bottom'}
              />
            )}
          </SearchActionGroup>}
        </SearchRow>}
      </SidebarOverlayHeader>

      {isSettingsMode ? renderSettingsList() : <ConversationList>
        {isDraftMode && isLiveMode && !search.trim() && (
          <EmptyState>
            <div>
              <div style={{ fontSize: 20 }}>Search for a user</div>
              <div style={{ marginTop: 8, fontSize: 13, opacity: 0.65 }}>
                Start typing to find someone available to message.
              </div>
            </div>
          </EmptyState>
        )}

        {isDraftMode && isSearchingDraftUsers && !draftAvailableMembers.length && (
          <EmptyState>
            <div>
              <div style={{ fontSize: 20 }}>Searching users</div>
              <div style={{ marginTop: 8, fontSize: 13, opacity: 0.65 }}>
                Looking for available people.
              </div>
            </div>
          </EmptyState>
        )}

        {isDraftMode && draftAvailableMembers.length > 0 && (
          <>
            <SectionLabel>Available Users</SectionLabel>
            {draftAvailableMembers.map(member => {
              const memberName = getMemberName(member)

              return (
                <ConversationRow
                  key={member._id}
                  $selected={false}
                  style={{ padding: '4px 8px', alignItems: 'center' }}
                  onClick={() => handleSelectDraftMember(member)}
                >
                  <Avatar member={member} size={32}/>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <ConversationTitleRow>
                      <div style={{
                        fontSize: 15,
                        color: getMemberColors(member, theme).name,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        flex: '1 1 auto'
                      }}>
                        {memberName}
                      </div>
                    </ConversationTitleRow>
                  </div>
                </ConversationRow>
              )
            })}
          </>
        )}

        {isDraftMode && !draftAvailableMembers.length && search.trim() && !isSearchingDraftUsers && (
          <EmptyState>
            <div>
              <div style={{ fontSize: 20 }}>No users found</div>
              <div style={{ marginTop: 8, fontSize: 13, opacity: 0.65 }}>
                Try another username.
              </div>
            </div>
          </EmptyState>
        )}

        {!isDraftMode && isLiveMode && isLoadingLiveRequests && !incomingRequests.length && (
          <EmptyState>
            <div>
              <div style={{ fontSize: 20 }}>Loading requests</div>
              <div style={{ marginTop: 8, fontSize: 13, opacity: 0.65 }}>
                Pulling pending message requests.
              </div>
            </div>
          </EmptyState>
        )}

        {!isDraftMode && visibleIncomingRequests.length > 0 && (
          <>
            <SectionLabel>Message Requests</SectionLabel>
            {visibleIncomingRequests.map(request => (
              <ConversationRow
                key={request.requestId}
                as='div'
                $selected={false}
                style={{ cursor: 'default' }}
              >
                <Avatar member={request.member}/>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <ConversationTitleRow>
                    <div style={{
                      fontSize: 15,
                      color: getMemberColors(request.member, theme).name,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      flex: '1 1 auto'
                    }}>
                      {getMemberName(request.member)}
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.5, flex: '0 0 auto' }}>{formatRelativeTime(request.createdEpoch)}</div>
                  </ConversationTitleRow>

                  <ConversationPreviewRow>
                    <ConversationPreviewText style={{ whiteSpace: 'normal' }}>
                      {request?.message?.contents?.text || 'Message request'}
                    </ConversationPreviewText>
                  </ConversationPreviewRow>

                  <RequestActionsRow>
                    <RequestActionButton $variant='accept' onClick={() => handleAcceptRequest(request.requestId)}>
                      Accept
                    </RequestActionButton>
                    <RequestActionButton onClick={() => handleDismissRequest(request.requestId)}>
                      Dismiss
                    </RequestActionButton>
                  </RequestActionsRow>
                </div>
              </ConversationRow>
            ))}
          </>
        )}

        {!isDraftMode && isLiveMode && (isSignalDmInitializing || isLoadingLiveConversations) && !filteredConversations.length && (
          <EmptyState>
            <div>
              <div style={{ fontSize: 20 }}>{isSignalDmInitializing ? 'Preparing encrypted chat' : 'Loading conversations'}</div>
              <div style={{ marginTop: 8, fontSize: 13, opacity: 0.65 }}>
                {isSignalDmInitializing ? 'Restoring local Signal keys and publishing your prekey bundle.' : 'Pulling live direct-message threads.'}
              </div>
            </div>
          </EmptyState>
        )}

        {!isDraftMode && filteredConversations.map(conversation => {
          const lastMessage = conversation.messages[conversation.messages.length - 1]
          const isLastMessageBySelf = humanReadableIdConvert(lastMessage?.meta?.poster?.uuid) === humanReadableIdConvert(selfMember?._id)
          const pendingPrefix = conversation?.isRequestPending ? 'Request sent: ' : ''
          const previewText = conversation?.isDraft && !lastMessage
            ? 'Write the first message request.'
            : `${pendingPrefix}${isLastMessageBySelf ? 'You: ' : ''}${buildConversationPreview(lastMessage)}`

          return (
            <React.Fragment key={conversation.id}>
              {conversation === filteredConversations[0] && <SectionLabel>Conversations</SectionLabel>}
              <ConversationRow
                $selected={conversation.id === selectedConversationId}
                onClick={() => {
                  setSelectedConversationId(conversation.id)
                  if (isMobileViewport) setMobilePanelIndex(1)
                  navigate(`/app/chat/${conversation.routeChatId}`)
                }}
              >
                <Avatar member={conversation.member}/>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <ConversationTitleRow>
                    <div style={{
                      fontSize: 15,
                      color: getMemberColors(conversation.member, theme).name,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      flex: '1 1 auto'
                    }}>
                      {getMemberName(conversation.member)}
                    </div>

                    <div style={{ fontSize: 11, opacity: 0.5, flex: '0 0 auto' }}>{formatRelativeTime(conversation.lastActive)}</div>
                  </ConversationTitleRow>

                  <ConversationPreviewRow>
                    <ConversationPreviewText>
                      {previewText}
                    </ConversationPreviewText>
                  </ConversationPreviewRow>
                </div>
              </ConversationRow>
            </React.Fragment>
          )
        })}

        {!isDraftMode && !filteredConversations.length && !isLoadingLiveConversations && !visibleIncomingRequests.length && (
          <EmptyState>
            <div>
              <div style={{ fontSize: 20 }}>{isLiveMode ? 'No conversations yet' : 'No conversations found'}</div>
              <div style={{ marginTop: 8, fontSize: 13, opacity: 0.65 }}>
                {conversationFilter === 'requests' ? 'No message requests right now.' : (isLiveMode ? 'Use Draft to send a request, or accept one above.' : 'Try another search term.')}
              </div>
            </div>
          </EmptyState>
        )}
      </ConversationList>}
    </SidebarShell>
  )

  const renderMessageVaultPrompt = () => {
    const isSetupMode = !messageVaultState.exists

    return (
      <FlexiblePanelShell>
        <EmptyState>
          <VaultPromptCard>
            <VaultPromptTitle>
              {isSetupMode ? 'Secure encrypted history' : 'Unlock encrypted history'}
            </VaultPromptTitle>

            <VaultPromptDescription>
              {isSetupMode
                ? 'Create a local 4-digit PIN for this browser. PubSub will use it to encrypt recovered DM display history before anything is written to IndexedDB.'
                : 'Enter your local 4-digit PIN to decrypt message history stored on this browser. The PIN is not sent to PubSub.'}
            </VaultPromptDescription>

            <PinEntry
              label={isSetupMode ? 'Create PIN' : 'PIN'}
              value={messageVaultPassphrase}
              setValue={setMessageVaultPassphrase}
              onSubmit={handleMessageVaultSubmit}
            />

            {isSetupMode && (
              <>
                <PinInputLabel>Confirm PIN</PinInputLabel>
                <PinEntry
                  label='Confirm PIN'
                  value={messageVaultConfirmPassphrase}
                  setValue={setMessageVaultConfirmPassphrase}
                  onSubmit={handleMessageVaultSubmit}
                />
              </>
            )}

            <VaultPromptActions>
              <Button
                text={isSetupMode ? 'Create PIN' : 'Unlock'}
                height='34px'
                width='auto'
                padding='0 14px'
                margin='0'
                borderStyle='none'
                borderRadius='999px'
                backgroundColor={theme.atmosphericBay}
                hoverColor={theme.liteSpaceBay}
                disabled={isMessageVaultUnlocking}
                onClick={handleMessageVaultSubmit}
              />
            </VaultPromptActions>
          </VaultPromptCard>
        </EmptyState>
      </FlexiblePanelShell>
    )
  }

  const renderChatPanel = () => {
    const showVaultPromptLive = isLiveMode && signalDmClient && !messageVaultState.unlocked
    const showVaultPromptDemoDebug = !isLiveMode && DEBUG_MESSAGE_VAULT_PROMPT_IN_DEMO

    if (showVaultPromptDemoDebug || showVaultPromptLive) {
      return renderMessageVaultPrompt()
    }

    return (
      <FlexiblePanelShell>
        <LiveChatChat
          conversationId={selectedConversation?.id || ''}
          member={selectedConversation?.member || null}
          memberName={getMemberName(selectedConversation?.member)}
          memberColors={getMemberColors(selectedConversation?.member, theme)}
          memberAvatarSrc={getMemberAvatarSrc(selectedConversation?.member)}
          selfMemberId={selfMember?._id}
          messages={selectedConversation?.messages || []}
          isEncrypted={selectedConversation?.isEncrypted}
          onSendMessage={handleSendMessage}
          onDeleteMessage={handleDeleteMessage}
          mentionJumpRequest={mentionJumpRequest}
        />
      </FlexiblePanelShell>
    )
  }

  const renderDetailPanel = ({ fill = false } = {}) => {
    return (
      <DetailPanelFrame $fill={fill}>
        <DetailPanel
          members={detailMembers}
          mentions={detailMentions}
          online={selectedConversation ? 1 : 0}
          messageCount={selectedConversation?.messages?.length || 0}
          mobileTopInset={true}
        />
      </DetailPanelFrame>
    )
  }

  const renderChatWorkspace = () => (
    <WorkspaceShell>
      {showMiddlePanel && renderChatPanel()}
      {showRightPanel && renderDetailPanel({ fill: !showMiddlePanel })}
    </WorkspaceShell>
  )

  return (
    <>
      <Container>
        <MobilePanelPager
          isMobile={isMobileViewport}
          activeIndex={mobilePanelIndex}
          onActiveIndexChange={setMobilePanelIndex}
          onEdgeSwipe={({ direction }) => {
            if (direction < 0 && mobilePanelIndex === 0) navigate('/app/groups')
          }}
          onRouteEdgeDrag={handleRouteEdgeDrag}
          panels={[
            { key: 'chat-conversations', render: renderConversationList },
            { key: 'chat-messages', render: renderChatPanel },
            { key: 'chat-detail', render: () => renderDetailPanel({ fill: true }) }
          ]}
        >
          <SplitShell>
            <ResizablePaneGroup
              leftMin={280}
              leftMax={460}
              rightMin={showMiddlePanel ? (showRightPanel ? 700 : 540) : 320}
              initial={320}
              showLeft={showLeftPanel}
              showRight={showMiddlePanel || showRightPanel}
              left={renderConversationList()}
              right={renderChatWorkspace()}
            />
          </SplitShell>
        </MobilePanelPager>
      </Container>

      {activeRouteKey === 'chat' && <Portal node={document && document.getElementById('navbar-portal-landing')}>
        <NavBarContainer>
          <div style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', gap: 5 }}>
              <Button
                sx={{
                  '& > button': {
                    height: 40,
                    backgroundColor: theme.atmosphericBay,
                    margin: 0,
                    borderStyle: 'none !important',
                    borderRadius: '4px'
                  }
                }}
                contents={<AppLogoAccessMode height={22} fill={theme.textino} labelFontSize={12}/>}
                tooltipContents={'Home Page'}
                tooltipPlacement={'bottom'}
                onClick={() => { navigate('/', { replace: false }) }}
              />

              <div ref={feedModeMenuRef} style={{ position: 'relative' }}>
                {isFeedModeMenuOpen && (
                  <FilterMenuShell $placement='top' $align='left' $width={170}>
                    <div style={{ fontSize: 15, fontWeight: 350, color: theme.textino, margin: '0 0 4px 4px', opacity: 0.5 }}>
                      App Modes
                    </div>
                    {FEED_CONTENT_MODES.map(mode => (
                      <FilterMenuButton
                        key={mode.key}
                        $selected={mode.key === 'message'}
                        onClick={() => handleFeedModeSelect(mode.key)}
                      >
                        <FeedModeIconStyled as={FEED_MODE_ICON[mode.key]} color={theme.textino}/>
                        <span>{mode.label}</span>
                      </FilterMenuButton>
                    ))}
                  </FilterMenuShell>
                )}

                <Button
                  text={'Chat'}
                  contents={
                    <div style={{ color: theme.textino, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <ChatIconStyled style={{ height: 16, width: 16 }} color={theme.textino}/>
                      <span>Chat</span>
                      <AngleLeftSVG style={{ marginLeft: 2, height: 10, width: 10, transform: 'rotate(90deg)', opacity: 0.5 }} color={theme.textino}/>
                    </div>
                  }
                  sx={{
                    filter: 'drop-shadow(0 3px 0.25rem rgba(0,0,0,0.15))',
                    height: 40,
                    '& > button': {
                      height: 40,
                      width: 'auto',
                      margin: '0 !important',
                      padding: '0 15px',
                      backgroundColor: `${theme.atmosphericBay} !important`
                    }
                  }}
                  borderRadius={'999px'}
                  hoverColor={theme.liteSpaceBay}
                  onClick={() => setIsFeedModeMenuOpen(open => !open)}
                  tooltipContents={'Select content type filter'}
                  tooltipPlacement={'bottom'}
                />
              </div>
            </div>

            <div style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 5
            }}>
              <Button
                margin={0}
                padding={0}
                height={'40px'}
                width={'40px'}
                backgroundColor={'rgba(0,0,0,0)'}
                borderStyle={'none'}
                onClick={() => isMobileViewport ? setMobilePanelIndex(0) : setShowLeftPanel(value => !value)}
                contents={<LeftPanelStyled toggled={showLeftPanel}/>}
                tooltipContents={`${showLeftPanel ? 'Hide' : 'Show'} Conversation List`}
                tooltipPlacement={'bottom'}
              />
              <Button
                margin={0}
                padding={0}
                height={'40px'}
                width={'40px'}
                backgroundColor={'rgba(0,0,0,0)'}
                borderStyle={'none'}
                onClick={() => isMobileViewport ? setMobilePanelIndex(1) : setShowMiddlePanel(value => !value)}
                contents={<MiddlePanelStyled toggled={showMiddlePanel}/>}
                tooltipContents={`${showMiddlePanel ? 'Hide' : 'Show'} Chat Panel`}
                tooltipPlacement={'bottom'}
              />
              <Button
                margin={0}
                padding={0}
                height={'40px'}
                width={'40px'}
                backgroundColor={'rgba(0,0,0,0)'}
                borderStyle={'none'}
                onClick={() => isMobileViewport ? setMobilePanelIndex(2) : setShowRightPanel(value => !value)}
                contents={<RightPanelStyled toggled={showRightPanel}/>}
                tooltipContents={`${showRightPanel ? 'Hide' : 'Show'} Info Panel`}
                tooltipPlacement={'bottom'}
              />
            </div>

            <div style={{
              display: 'flex',
              justifyContent: 'right',
              alignItems: 'center',
              gap: 5
            }}>
              <UserBox
                {...userState}
                tooltipContents={'Profile'}
              />
            </div>
          </div>
        </NavBarContainer>
      </Portal>}
    </>
  )
}

ChatView.displayName = 'ChatView'
