// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import { Tooltip } from '@mui/material'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'
import Button from './button.component.jsx'
import SuggestionModal from '../../modals/suggestion.modal.jsx'
import ReportModal from '../../modals/report_suspend.modal.jsx'
import ControlPanelModal from '../../modals/control-panel/index.jsx'
import Misc from '../../assets/svgs/dots.svg?react'
import X from '../../assets/svgs/x.svg?react'
import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
import AccessSVG from '../../assets/svgs/ticket-vert.svg?react'
import FlagSVG from '../../assets/svgs/flag.svg?react'
import HeartSVG from '../../assets/svgs/give-heart.svg?react'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import LikeFilledSVG from '../../assets/svgs/thumb-like-filled.svg?react'
import DislikeFilledSVG from '../../assets/svgs/thumb-dislike-filled.svg?react'
import LinkSVG from '../../assets/svgs/link-alt.svg?react'
import ContentDemoImageAurora from '../../assets/images/content_demo_image_aurora.png'
import {
  emitNotificationEvent,
  emitContextMenuEvent,
  emitModalPushEvent
} from '../event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA, MOBILE_VIEWPORT_MEDIA_QUERY, MOBILE_VIEWPORT_MAX_WIDTH_PX } from '../../constants/viewport.constants.js'
import { useStreamStudioSessionOptional } from './stream-studio-session.context.jsx'
import TabSelection from './tab.component.jsx'

const DESKTOP_VIEWPORT_MIN_MEDIA = `(min-width: ${MOBILE_VIEWPORT_MAX_WIDTH_PX + 1}px)`

const Shell = styled.div`
  && {
    background-color: ${props => props.theme.deepSpaceBay};
  }
  width: 320px;
  height: 100%;
  flex: 0 0 auto;
  align-self: stretch;
  border: 2px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  box-sizing: border-box;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: 100%;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    width: 100%;
    min-width: 0;
    height: 100%;
    min-height: 0;
    flex: 1 1 auto;

    && {
      background-color: ${props => props.theme.void};
    }
  }
`

const ScrollRegion = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 16px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    gap: 14px;
  }
`

const MediaCard = styled.div`
  width: 100%;
  flex: 0 0 auto;
  height: 250px;
  min-height: 250px;
  border-radius: 20px;
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid ${props => props.$accent || props.theme.atmosphericBay};
  background:
    radial-gradient(circle at 50% 22%, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0) 52%),
    ${props => props.theme.deepSpaceBay};

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    background:
      radial-gradient(circle at 50% 22%, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0) 52%),
      ${props => props.theme.atmosphericBay};
  }
`

const MediaImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  filter: brightness(0.92);
`

const MediaPlaceholder = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.12);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.02em;
`

const PanelCard = styled.div`
  width: 100%;
  box-sizing: border-box;
  border-radius: 14px;
  border: 1px solid ${props => props.theme.atmosphericBay};
  background-color: ${props => props.theme.deepSpaceBay};
  padding: 16px;

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    background-color: ${props => props.theme.atmosphericBay};
    border-color: ${props => props.theme.liteSpaceBay};
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    border-radius: 16px;
  }
`

const CopyTitle = styled.h2`
  margin: 0 0 8px;
  color: ${props => props.theme.textino};
  font-size: 17px !important;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
`

const CopyDescription = styled.div`
  margin: 0;
  color: ${props => props.theme.textino};
  opacity: 0.55;
  font-size: 13px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`

const Tags = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 5px;
  margin-top: 12px;
  min-width: 0;
`

const Tag = styled.span`
  flex: 0 1 auto;
  padding: 3px 8px;
  border: 1px solid ${props => props.$safetyColor ? `${props.$safetyColor}55` : 'rgba(255, 255, 255, 0.08)'};
  border-top-color: ${props => props.$payToJoin ? props.theme._p_gold || '#d8a83f' : undefined};
  border-right-color: ${props => props.$payToJoin ? props.theme._p_gold || '#d8a83f' : undefined};
  border-radius: 999px;
  background: ${props => props.$safetyColor ? `${props.$safetyColor}24` : 'rgba(20, 20, 24, 0.54)'};
  color: ${props => props.$safetyColor || (props.$payToJoin ? props.theme._p_gold || '#d8a83f' : 'rgba(255, 255, 255, 0.46)')};
  opacity: ${props => (props.$safetyColor || props.$payToJoin) ? 0.72 : 1};
  font-size: 10px;
  line-height: 1.15;
  text-transform: lowercase;
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding: 4px 9px;
    font-size: 11px;
  }
`

const MetricsCard = styled(PanelCard)``

const MetricsPairRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  width: 100%;
  align-items: stretch;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    gap: 14px;
  }
`

const MetricsBroadcastInner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
`
const MetricBlock = styled.div`
  min-width: 0;
`

const MetricLabel = styled.div`
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.65px;
  opacity: 0.45;
  color: ${props => props.theme.textino};
  margin-bottom: 4px;
`

const MetricValue = styled.div`
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: ${props => props.theme.textino};
  line-height: 1.1;
`

const LivePill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  border: 1px solid ${props => props.$live ? `${props.theme._p_red}66` : `${props.theme.ashBay}`};
  color: ${props => props.$live ? props.theme._p_red : props.theme.ashBay};
  background: ${props => props.$live ? `${props.theme._p_red}18` : 'rgba(255,255,255,0.04)'};
`

const LiveDot = styled.span`
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: ${props => props.$live ? props.theme._p_red : props.theme.ashBay};
  opacity: ${props => props.$live ? 1 : 0.45};
`

const StudioCard = styled(PanelCard)`
  border-color: ${props => `${props.theme._p_purple}44`};
  background: linear-gradient(
    145deg,
    ${props => `${props.theme._p_purple}12`} 0%,
    ${props => props.theme.deepSpaceBay} 52%
  );

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    background: linear-gradient(
      145deg,
      ${props => `${props.theme._p_purple}12`} 0%,
      ${props => props.theme.atmosphericBay} 52%
    );
  }
`

const StudioHeading = styled.div`
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${props => props.theme.textino};
  margin-bottom: 12px;
  opacity: 0.9;
`

const StudioButtonRow = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
`

const StudioTileBtn = styled.button`
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  margin: 0;
  height: 42px;
  min-height: 36px;
  padding: 4px 6px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: ${props => props.theme.textino};
  opacity: 0.92;
  background-color: ${props => props.theme.deepSpaceBay};
  font-size: 12px;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: -0.02em;
  text-align: center;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  word-break: break-word;

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    background-color: ${props => props.theme.atmosphericBay};
  }

  &:focus {
    outline: none;
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.22);
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      opacity: 1;
      border-color: rgba(255, 255, 255, 0.34);
      background-color: ${props => props.theme.liteSpaceBay};
    }
  }

  &:active {
    opacity: 1;
    transform: scale(0.98);
    background-color: ${props => props.theme.deeperSpaceBay || props.theme.deepSpaceBay};
  }

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    &:active {
      background-color: ${props => props.theme.liteSpaceBay};
    }
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding: 5px 7px;
    border-radius: 16px;
    font-size: 13px;
    min-height: 40px;
  }
`

const StudioPanel = styled.div`
  margin-top: 12px;

  &::before {
    content: '';
    display: block;
    height: 1px;
    width: 30%;
    margin: 0 auto 12px;
    background-color: rgba(255, 255, 255, 0.12);
  }
`

const StudioDivider = styled.div`
  height: 1px;
  width: 100%;
  margin: 12px 0;
  background-color: rgba(255, 255, 255, 0.12);
`

const StudioEmptyState = styled.div`
  color: ${props => props.theme.textino};
  opacity: 0.62;
  font-size: 12px;
  line-height: 1.45;
  padding: 10px 2px 0;
`

const ActionsCard = styled(PanelCard)``

const ActionsRow = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 8px;
`

const EngageWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  flex: 1 1 56px;
  min-width: 52px;
`

const EngageBtn = styled.button`
  width: 42px;
  min-width: 42px;
  height: 42px;
  min-height: 42px;
  margin: 0;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: ${props => props.theme.textino};
  opacity: 0.88;
  background-color: ${props => props.theme.deepSpaceBay};
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  contain: paint;
  isolation: isolate;
  transform: translateZ(0);
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    background-color: ${props => props.theme.atmosphericBay};
  }

  &:focus {
    outline: none;
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      opacity: 1;
      border-color: rgba(255, 255, 255, 0.28);
      background-color: ${props => props.theme.liteSpaceBay};
    }
  }

  &:active {
    opacity: 1;
    background-color: ${props => props.theme.deeperSpaceBay || props.theme.deepSpaceBay};
  }

  @media ${DESKTOP_VIEWPORT_MIN_MEDIA} {
    &:active {
      background-color: ${props => props.theme.liteSpaceBay};
    }
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    width: 48px;
    min-width: 48px;
    height: 48px;
    min-height: 48px;

    svg {
      width: 23px !important;
      height: auto !important;
    }
  }
`

const EngageLabel = styled.span`
  color: ${props => props.theme.textino};
  opacity: 0.45;
  font-size: 9px;
  font-weight: 400;
  line-height: 1;
  text-align: center;
  text-transform: lowercase;
  white-space: nowrap;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    font-size: 10px;
  }
`

const LeaveDock = styled.div`
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  width: 100%;
  padding: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  box-sizing: border-box;

  && {
    background: ${props => props.theme.deepSpaceBay};
  }

  & > * {
    width: 100%;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    && {
      background: ${props => props.theme.void};
    }
  }
`

const ActionTooltip = ({ title, children }) => (
  <Tooltip
    title={title}
    placement='top'
    disableInteractive={true}
    componentsProps={{
      tooltip: {
        sx: {
          textAlign: 'left'
        }
      }
    }}
  >
    {children}
  </Tooltip>
)

ActionTooltip.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.element.isRequired
}

const getMetaNow = () => Date.now() - Number(process.env.REACT_APP_META_EPOCH || 0)

const formatExpirationRemaining = (expirationEpoch, currentTime = getMetaNow()) => {
  if (expirationEpoch === -1) return 'no expiry'

  const remainingMs = Math.max(0, Number(expirationEpoch || 0) - currentTime)
  if (remainingMs === 0) return 'closed'

  const totalSeconds = Math.floor(remainingMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) return `closes in ${hours}h ${minutes}m`
  if (minutes > 0) return `closes in ${minutes}m`
  return `closes in ${seconds}s`
}

const getAccessRequirementLabel = (accessLevel) => {
  const labels = {
    [-1]: 'guest pass+',
    0: 'standard pass+',
    1: 'premium pass+',
    2: 'pro pass+',
    3: 'pro high pass+',
    4: 'pro max pass+',
    5: 'pro beyond pass'
  }

  return labels[Number(accessLevel)] || 'standard pass+'
}

const getVisibilityLabel = (visibility) => {
  const labels = {
    public: 'Open',
    followers: 'Followers',
    unlisted: 'Unlisted',
    invite: 'Invite Only',
    practice: 'Practice',
    subscribers: 'Subscribers'
  }

  return labels[String(visibility || 'public').toLowerCase()] || 'Open'
}

const resolveMediaUrl = (path) => {
  if (!path) return undefined
  if (/^(https?:|blob:|data:)/.test(path)) return path
  return `${buildApiOrigin('cdn')}${path}`
}

const isDemoRouteContent = (data) =>
  Boolean(data && String(data?._id || '').startsWith('demo-content-'))

const formatLiveRuntime = (startWallMs, nowWallMs) => {
  if (startWallMs == null || !Number.isFinite(Number(startWallMs))) return '—'
  const elapsedMs = Math.max(0, Number(nowWallMs) - Number(startWallMs))
  const totalSeconds = Math.floor(elapsedMs / 1000)
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function InfoPanel ({
  contentData,
  onClose,
  demoMode,
  liveViewerCount,
  streamIsLive,
  streamRuntimeStartEpoch
}) {
  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()
  const { userState } = useUserReduxState()
  const [runtimeClockMs, setRuntimeClockMs] = useState(() => Date.now())
  const [studioPanel, setStudioPanel] = useState(null)
  const [studioConfigTab, setStudioConfigTab] = useState('stream-layout')

  const resolvedDemoMode = demoMode ?? isDemoRouteContent(contentData)
  const navRef = typeof document !== 'undefined' ? document.getElementById('navigator_container') : null

  const contentType = contentData?.preferences?.content?.type === 'stream' ? 'stream' : 'group'
  const contentLabel = contentType === 'stream' ? 'Stream' : 'Group'
  const contentRouteSegment = contentType

  const streamSession = useStreamStudioSessionOptional()
  const streamSessionActive = Boolean(contentType === 'stream' && streamSession?.active)

  const isHost =
    humanReadableIdConvert(contentData?.meta?.poster?.uuid) === humanReadableIdConvert(userState?.uuid)

  const hasProperAccessLevel = () =>
    userState.accessLevel >= contentData?.preferences?.content?.accessLevel

  const getCurrentLink = () => {
    const { protocol, hostname, port } = window.location
    return `${protocol}//${hostname}${port ? `:${port}` : ''}`
  }

  const getImageLink = () => {
    const blobUrl = contentData?.content?.media?.blobURL
    const cdnPath = contentData?.content?.media?.icon?.cdnPath
    const cdnUrl = resolveMediaUrl(cdnPath)
    const fromContent = blobUrl || cdnUrl || undefined
    if (fromContent) return fromContent
    if (resolvedDemoMode) return ContentDemoImageAurora
    return undefined
  }

  const determineContextMenu = () => {
    const isOP = humanReadableIdConvert(contentData?.meta?.poster?.uuid) === humanReadableIdConvert(userState?.uuid)
    const canEnter = isOP || hasProperAccessLevel()
    const constructedContextMenu = []

    const generalOpts = {
      title: 'General',
      items: [
        {
          icon: <AccessSVG style={{ height: 15, width: 15 }}/>,
          text: canEnter ? 'Close' : 'Increase Access',
          callback: () => {
            if (canEnter) {
              onClose()
              return
            }
            emitModalPushEvent(<ControlPanelModal panel='shop' tab='passes'/>)
          },
          color: !canEnter && '#f0cc7b'
        },
        {
          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
          text: 'Copy Link',
          callback: async () => {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(`${getCurrentLink()}/app/${contentRouteSegment}/${humanReadableIdConvert(contentData?._id)}`)
              emitNotificationEvent('Copied', `${contentLabel} Link Copied to Clipboard!`, <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            } else {
              emitNotificationEvent('Error', 'Clipboard updating unavailable.', <X style={{ height: 22 }}/>, theme._p_red)
            }
          }
        }
      ]
    }

    const safetyOpts = {
      title: 'Safety',
      items: [
        {
          icon: <FlagSVG style={{ height: 15, width: 15 }}/>,
          text: `Report ${contentLabel}`,
          color: theme._p_red,
          callback: () => {
            emitModalPushEvent(
              <ReportModal
                id={humanReadableIdConvert(contentData?._id)}
                title={`Report ${contentLabel}`}
                type={'report'}
                context={'content'}
              />
            )
          }
        }
      ]
    }

    const developerOpts = {
      title: 'Developer',
      items: [
        {
          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
          text: 'Copy Content ID',
          callback: async () => {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(humanReadableIdConvert(contentData?._id))
              emitNotificationEvent('Copied', 'Content ID Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            }
          }
        }
      ]
    }

    const helpOpts = {
      title: 'Help Pubsub',
      items: [
        {
          icon: <HeartSVG style={{ height: 15, width: 15 }}/>,
          text: 'Give Suggestion',
          color: theme._p_green,
          callback: () => { emitModalPushEvent(<SuggestionModal/>) }
        }
      ]
    }

    const moderationOpts = {
      title: 'Community Master',
      items: [
        {
          icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
          text: `Suspend ${contentLabel}`,
          color: theme._p_red,
          callback: () => {
            emitModalPushEvent(
              <ReportModal
                id={humanReadableIdConvert(contentData?._id)}
                title={`Suspend ${contentLabel}`}
                type={'suspend'}
                context={'content'}
                durationsMode={true}
              />
            )
          }
        }
      ]
    }

    constructedContextMenu.push(generalOpts)
    !isOP && constructedContextMenu.push(safetyOpts)
    preferencesState?.AppConfig_Modes_DeveloperMode && constructedContextMenu.push(developerOpts)
    preferencesState?.AppConfig_Modes_SuggestionsMode && constructedContextMenu.push(helpOpts)

    const isModerator = userState?.permissionsLevel === 1
    const isAdmin = userState?.permissionsLevel === 2
    !isOP && isModerator && constructedContextMenu.push(moderationOpts)
    isAdmin && constructedContextMenu.push(moderationOpts)

    return constructedContextMenu
  }

  const rawDescription = String(contentData?.content?.text?.description || '')
  const contentDescription = rawDescription.trim() || 'No description provided.'
  const imageLink = getImageLink()
  const contentPrimaryColor = contentData?.content?.media?.colors?.primaryColorHex || theme._p_blue
  const isNsfw = contentData?.preferences?.content?.safety?.isNSFW
  const accessColor = contentData?.preferences?.content?.accessLevel >= 2
    ? theme._p_red
    : contentData?.preferences?.content?.accessLevel === 1 ? theme._p_blue : theme._p_green
  const expirationLabel = formatExpirationRemaining(contentData?.meta?.expirationEpoch)
  const accessRequirementLabel = getAccessRequirementLabel(contentData?.preferences?.content?.accessLevel)
  const visibilityLabel = getVisibilityLabel(contentData?.preferences?.content?.visibility)

  const handlePassiveAction = (message) => (e) => {
    e.preventDefault()
    e.stopPropagation()
    emitNotificationEvent(message, '', '', theme._p_blue)
  }

  const handleCopyLink = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!navigator.clipboard?.writeText) {
      emitNotificationEvent('Error', 'Clipboard updating unavailable.', <X style={{ height: 22 }}/>, theme._p_red)
      return
    }
    await navigator.clipboard.writeText(`${getCurrentLink()}/app/${contentRouteSegment}/${humanReadableIdConvert(contentData?._id)}`)
    emitNotificationEvent('Copied', `${contentLabel} Link Copied to Clipboard!`, <CopySVG style={{ height: 22 }}/>, theme._p_purple)
  }

  const openMiscMenu = (e) => {
    e.preventDefault()
    e.stopPropagation()
    emitContextMenuEvent({
      clientPos: { clientX: e.clientX, clientY: e.clientY },
      list: determineContextMenu(),
      boundaryRef: navRef,
      show: true
    })
  }

  const viewerDisplay =
    streamSessionActive
      ? streamSession.liveViewerCountExcludingOp.toLocaleString()
      : typeof liveViewerCount === 'number' && Number.isFinite(liveViewerCount)
        ? liveViewerCount.toLocaleString()
        : '—'

  const effectiveRuntimeStartEpoch =
    streamSessionActive ? streamSession.streamLiveStartedAtMs ?? undefined : streamRuntimeStartEpoch

  const showStreamLive =
    contentType === 'stream' &&
    (streamSessionActive ? Boolean(streamSession.streamIsLive) : Boolean(streamIsLive))

  useEffect(() => {
    setRuntimeClockMs(Date.now())
  }, [effectiveRuntimeStartEpoch, showStreamLive])

  useEffect(() => {
    const shouldTick =
      contentType === 'stream' &&
      showStreamLive &&
      effectiveRuntimeStartEpoch != null &&
      Number.isFinite(Number(effectiveRuntimeStartEpoch))

    if (!shouldTick) return

    const id = setInterval(() => setRuntimeClockMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [contentType, showStreamLive, effectiveRuntimeStartEpoch])

  const runtimeDisplay =
    contentType !== 'stream'
      ? '—'
      : !showStreamLive
        ? 'Offline'
        : formatLiveRuntime(effectiveRuntimeStartEpoch, runtimeClockMs)

  const publisherStudio = streamSession?.publisherStudio
  const studioIsLive = Boolean(showStreamLive)

  return (
    <Shell>
      <ScrollRegion>
        <MediaCard theme={theme} $accent={contentPrimaryColor}>
          {imageLink
            ? <MediaImg src={imageLink} alt='' loading='lazy' decoding='async'/>
            : <MediaPlaceholder>No cover image</MediaPlaceholder>}
        </MediaCard>

        <PanelCard theme={theme}>
          <CopyTitle theme={theme}>
            {contentData?.content?.text?.title || `Untitled ${contentLabel}`}
          </CopyTitle>
          <CopyDescription>{contentDescription}</CopyDescription>

          <Tags>
            <Tag $safetyColor={isNsfw ? theme._p_red : theme._p_green}>{isNsfw ? 'nsfw' : 'sfw'}</Tag>
            <Tag>{expirationLabel}</Tag>
            <Tag $safetyColor={accessColor}>{accessRequirementLabel}</Tag>
            <Tag>{contentData?.preferences?.content?.visibility || 'public'}</Tag>
            <Tag>{({ en: 'english', es: 'spanish', zh: 'chinese' })[contentData?.preferences?.content?.language] || 'english'}</Tag>
            {contentData?.preferences?.content?.monetization?.payPerView?.enabled && <Tag theme={theme} $payToJoin>pay-to-join</Tag>}
            {contentData?.preferences?.content?.monetization?.isSponsored && <Tag>sponsored</Tag>}
          </Tags>
        </PanelCard>

        <ActionsCard theme={theme}>
          <ActionsRow>
            <EngageWrap>
              <ActionTooltip title='like'>
                <EngageBtn type='button' aria-label={`Like ${contentLabel.toLowerCase()}`} onClick={handlePassiveAction('Liked')}>
                  <LikeFilledSVG style={{ fill: 'currentColor', width: 21 }}/>
                </EngageBtn>
              </ActionTooltip>
              <EngageLabel theme={theme}>like</EngageLabel>
            </EngageWrap>
            <EngageWrap>
              <ActionTooltip title='dislike'>
                <EngageBtn type='button' aria-label={`Dislike ${contentLabel.toLowerCase()}`} onClick={handlePassiveAction('Disliked')}>
                  <DislikeFilledSVG style={{ fill: 'currentColor', width: 21 }}/>
                </EngageBtn>
              </ActionTooltip>
              <EngageLabel theme={theme}>dislike</EngageLabel>
            </EngageWrap>
            <EngageWrap>
              <ActionTooltip title='copy link'>
                <EngageBtn type='button' aria-label={`Copy ${contentLabel.toLowerCase()} link`} onClick={handleCopyLink}>
                  <LinkSVG style={{ fill: 'currentColor', width: 20 }}/>
                </EngageBtn>
              </ActionTooltip>
              <EngageLabel theme={theme}>share</EngageLabel>
            </EngageWrap>
            <EngageWrap>
              <ActionTooltip title='misc'>
                <EngageBtn type='button' aria-label={`More ${contentLabel.toLowerCase()} actions`} onClick={openMiscMenu}>
                  <Misc style={{ fill: 'currentColor', width: 22 }}/>
                </EngageBtn>
              </ActionTooltip>
              <EngageLabel theme={theme}>misc</EngageLabel>
            </EngageWrap>
          </ActionsRow>
        </ActionsCard>

        {contentType === 'stream' && (
          <MetricsPairRow>
            <MetricsCard theme={theme}>
              <MetricBlock>
                <MetricLabel theme={theme}>Watching now</MetricLabel>
                <MetricValue theme={theme}>{viewerDisplay}</MetricValue>
              </MetricBlock>
            </MetricsCard>
            <MetricsCard theme={theme}>
              <MetricBlock style={{ textAlign: 'right' }}>
                <MetricLabel theme={theme}>Runtime</MetricLabel>
                <MetricValue theme={theme}>{runtimeDisplay}</MetricValue>
              </MetricBlock>
            </MetricsCard>
          </MetricsPairRow>
        )}

        <MetricsCard theme={theme}>
          <MetricsBroadcastInner>
            <MetricBlock style={{ minWidth: 0 }}>
              <MetricLabel theme={theme}>Visibility</MetricLabel>
            </MetricBlock>
            <MetricValue theme={theme} style={{ fontSize: 15, fontWeight: 550, flexShrink: 0 }}>
              {visibilityLabel}
            </MetricValue>
          </MetricsBroadcastInner>
        </MetricsCard>

        {contentType === 'stream' && (
          <MetricsCard theme={theme}>
            <MetricsBroadcastInner>
              <MetricBlock style={{ minWidth: 0 }}>
                <MetricLabel theme={theme}>Broadcast</MetricLabel>
              </MetricBlock>
              <LivePill theme={theme} $live={showStreamLive} style={{ flexShrink: 0 }}>
                <LiveDot theme={theme} $live={showStreamLive}/>
                {showStreamLive ? 'Live' : 'Offline'}
              </LivePill>
            </MetricsBroadcastInner>
          </MetricsCard>
        )}

        {contentType === 'stream' && isHost && (
          <StudioCard theme={theme}>
            <StudioHeading theme={theme}>Studio</StudioHeading>
            <StudioTileBtn
              type='button'
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (!publisherStudio) {
                  handlePassiveAction('Studio controls loading…')(e)
                  return
                }
                studioIsLive ? publisherStudio.endLive() : publisherStudio.goLive()
              }}
            >
              {studioIsLive ? 'Stop Live' : 'Go Live'}
            </StudioTileBtn>
            <StudioDivider/>
            <StudioButtonRow>
              <StudioTileBtn
                type='button'
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setStudioPanel(prev => prev === 'configurator' ? null : 'configurator')
                }}
              >
                {studioPanel === 'configurator' ? 'Close Configurator' : 'Open Configurator'}
              </StudioTileBtn>
            </StudioButtonRow>
            {studioPanel === 'configurator' && (
              <StudioPanel>
                <TabSelection
                  tabs={['Stream Layout', 'Audio Mix']}
                  tabValues={['stream-layout', 'audio-mix']}
                  initTab={studioConfigTab}
                  stateMirror={setStudioConfigTab}
                />
                {studioConfigTab === 'stream-layout'
                  ? publisherStudio?.renderLayoutConfig?.() || <StudioEmptyState theme={theme}>Open the stage panel to configure stream layouts.</StudioEmptyState>
                  : publisherStudio?.renderAudioMixer?.() || <StudioEmptyState theme={theme}>Open the stage panel to manage audio levels.</StudioEmptyState>}
              </StudioPanel>
            )}
          </StudioCard>
        )}
      </ScrollRegion>

      <LeaveDock>
        <Button
          contents={<span style={{ fontSize: 13 }}>Leave</span>}
          tooltipContents={'Leave'}
          onClick={onClose}
          sx={{
            width: '100% !important',
            '& > button': {
              width: '100%',
              margin: 0,
              padding: '0 18px',
              borderRadius: '999px',
              height: 40,
              color: 'rgba(255, 255, 255, 0.9)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              backgroundColor: `${theme.deepSpaceBay} !important`,
              transition: 'background-color 160ms ease, border-color 160ms ease, color 160ms ease',
            },
            '& > button:hover': {
              color: '#ffffff',
              borderColor: 'rgba(255, 255, 255, 0.28)',
              backgroundColor: `${theme.liteSpaceBay} !important`,
            },
            '& > button:active': {
              backgroundColor: `${theme.deeperSpaceBay || theme.deepSpaceBay} !important`,
            },
            [MOBILE_VIEWPORT_MEDIA]: {
              '& > button': {
                height: 48,
                fontSize: 15,
              }
            }
          }}
        />
      </LeaveDock>
    </Shell>
  )
}

export default InfoPanel

InfoPanel.propTypes = {
  contentData: PropTypes.object,
  onClose: PropTypes.func,
  demoMode: PropTypes.bool,
  liveViewerCount: PropTypes.number,
  streamIsLive: PropTypes.bool,
  streamRuntimeStartEpoch: PropTypes.number
}

InfoPanel.defaultProps = {
  contentData: {},
  onClose: () => {},
  demoMode: undefined,
  liveViewerCount: undefined,
  streamIsLive: false,
  streamRuntimeStartEpoch: undefined
}
