// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useState } from 'react'
import styled, { ThemeContext, css } from 'styled-components'
import { useNavigate } from 'react-router-dom'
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
import PlusSVG from '../../assets/svgs/plus.svg?react'
import CheckSVG from '../../assets/svgs/check.svg?react'
import LikeFilledSVG from '../../assets/svgs/thumb-like-filled.svg?react'
import DislikeFilledSVG from '../../assets/svgs/thumb-dislike-filled.svg?react'
import LinkSVG from '../../assets/svgs/link-alt.svg?react'
import ChatSVG from '../../assets/svgs/chat.svg?react'
import CrownSVG from '../../assets/svgs/crown.svg?react'
import {
  emitNotificationEvent,
  emitContextMenuEvent,
  emitModalPushEvent
} from '../event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA, MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { useNavigator } from '../../state_management/contexts/NavigatorContext.js'

const CostBadge = styled.div``
const Visual = styled.div``
const VisualImage = styled.img``
const VisualEmpty = styled.div``
const VisualGradient = styled.div``
const Content = styled.div``
const TextWrap = styled.div``
const Title = styled.h1``
const Description = styled.div``
const Tags = styled.div``
const Tag = styled.span`
  --tag-border: ${props => props.$safetyColor ? `${props.$safetyColor}55` : 'rgba(255, 255, 255, 0.08)'};
  --tag-top-border: ${props => props.$payToJoin ? props.theme._p_gold || '#d8a83f' : 'var(--tag-border)'};
  --tag-right-border: ${props => props.$payToJoin ? props.theme._p_gold || '#d8a83f' : 'var(--tag-border)'};
  --tag-background: ${props => props.$safetyColor ? `${props.$safetyColor}24` : 'rgba(20, 20, 24, 0.54)'};
  --tag-color: ${props => props.$safetyColor || (props.$payToJoin ? props.theme._p_gold || '#d8a83f' : 'rgba(255, 255, 255, 0.46)')};
  --tag-opacity: ${props => (props.$safetyColor || props.$payToJoin) ? 0.7 : 1};
`
const InfoPanel = styled.div``
const ActionRail = styled.div``
const ActionButton = styled.button``
const ActionLabel = styled.span``
const FollowAvatar = styled.button``
const AvatarImage = styled.img``
const AvatarFallback = styled.span``
const FollowPlus = styled.span``
const Footer = styled.div``
const FooterCta = styled.div``
const FooterMenu = styled.div``

const ActionTooltip = ({ title, children }) => (
  <Tooltip
    title={title}
    placement='left'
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

const ContentShell = styled.div`
  min-height: 420px;
  width: 290px;
  margin-left: 10px;
  border: 1px solid transparent;
  border-radius: 23px;
  overflow: hidden;
  position: relative;
  display: block;
  background:
    linear-gradient(180deg, rgba(28, 28, 31, 0.98), rgba(8, 8, 10, 0.99)) padding-box,
    linear-gradient(
      180deg,
      ${props => `${props.$accent || props.theme._p_blue}de`} 0%,
      ${props => `${props.$accent || props.theme._p_blue}b8`} 56%,
      ${props => `${props.$accent || props.theme._p_blue}86`} 100%
    ) border-box;
  box-shadow: 0 22px 40px rgba(0, 0, 0, 0.34);
  user-select: none;

  & > ${Content} > ${InfoPanel} > ${Footer} > ${CostBadge} {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: auto;
    height: 40px;
    margin: 0;
    padding: 0 18px;
    box-sizing: border-box;
    border: 1px solid ${props => `${props.theme._p_purple}88`};
    border-radius: 999px;
    background:
      radial-gradient(circle at 100% 0%, ${props => `${props.theme._p_purple}66`} 0%, ${props => `${props.theme._p_purple}2f`} 42%, rgba(18, 18, 20, 0.28) 100%);
    color: #fff;
    font-size: 12px;
    font-weight: 300;
  }

  & > ${Visual} {
    position: absolute;
    inset: 0;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background:
      radial-gradient(circle at 50% 22%, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0) 52%),
      linear-gradient(180deg, rgba(26, 26, 28, 0.98), ${props => `${props.$accentSoft || props.theme._p_blue}55`} 115%);
  }

  & > ${Visual} > ${VisualImage} {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: brightness(0.85);
  }

  & > ${Visual} > ${VisualEmpty} {
    position: relative;
    z-index: 2;
    margin-top: -26px;
    color: rgba(255, 255, 255, 0.1);
    font-size: 18px;
    font-weight: 520;
    letter-spacing: -0.03em;
  }

  & > ${Visual} > ${VisualGradient} {
    content: '';
    position: absolute;
    inset: auto 0 0 0;
    height: 54%;
    background: linear-gradient(180deg, rgba(9, 9, 11, 0) 0%, rgba(9, 9, 11, 0.72) 62%, rgba(9, 9, 11, 0.98) 100%);
  }

  & > ${Content} {
    position: absolute;
    inset: 0;
    z-index: 4;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: minmax(0, 1fr) auto;
    column-gap: 10px;
    row-gap: 6px;
    align-items: end;
    width: 100%;
    height: 100%;
    min-width: 0;
    padding: 8px;
    box-sizing: border-box;
  }

  & > ${Content} > ${InfoPanel} {
    display: contents;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap} {
    position: relative;
    min-width: 0;
    grid-column: 1;
    grid-row: 1;
    width: 100%;
    overflow: hidden;
    padding: 0 4px;
    align-self: end;
    justify-self: stretch;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap}::after {
    content: none;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap} > * {
    position: relative;
    z-index: 1;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Title} {
    min-width: 0;
    margin: 0;
    color: #fff;
    font-size: 15px;
    font-weight: 300;
    line-height: 1.04;
    letter-spacing: -0.03em;
    text-align: left;
    overflow: hidden;
    overflow-wrap: anywhere;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Description} {
    margin-top: 1px;
    color: rgba(255, 255, 255, 0.46);
    font-size: 11px;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Tags} {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px 3px;
    min-height: 18px;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    padding-top: 5px;
  }

  & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Tags} > ${Tag} {
    flex: 0 1 auto;
    padding: 3px 6px;
    border: 1px solid var(--tag-border);
    border-top-color: var(--tag-top-border);
    border-right-color: var(--tag-right-border);
    border-radius: 999px;
    background: var(--tag-background);
    color: var(--tag-color);
    opacity: var(--tag-opacity);
    font-size: 10px;
    line-height: 1.1;
    text-transform: lowercase;
    white-space: nowrap;
    max-width: 100%;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} {
    grid-column: 2;
    grid-row: 1;
    z-index: 6;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 11px;
    align-self: end;
    justify-self: end;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} {
    width: 40px;
    height: 40px;
    flex: 0 0 40px;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionLabel} {
    display: none;
    width: max-content;
    max-width: 54px;
    color: ${props => props.theme.textino};
    opacity: 0.5;
    font-size: 9px;
    font-weight: 400;
    line-height: 1;
    text-align: center;
    text-transform: lowercase;
    white-space: nowrap;
    pointer-events: none;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton} {
    width: 40px;
    min-width: 40px;
    height: 40px;
    min-height: 40px;
    margin: 0;
    padding: 0;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: rgba(255, 255, 255, 0.8);
    background-color: rgba(18, 18, 20, 0.28);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    contain: paint;
    isolation: isolate;
    transform: translateZ(0);
    transition: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}:not([data-active='true']):not(:hover):not(:active) {
    color: rgba(255, 255, 255, 0.8);
    border-color: rgba(255, 255, 255, 0.18);
    background-color: rgba(18, 18, 20, 0.28);
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}[data-active='true'] {
    color: #ffffff;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}[data-action-key='like-button'][data-active='true'] {
    border-color: ${props => `${props.theme._p_green}aa`};
    background-color: ${props => `${props.theme._p_green}4a`};
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}[data-action-key='dislike-button'][data-active='true'] {
    border-color: ${props => `${props.theme._p_red}aa`};
    background-color: ${props => `${props.theme._p_red}4a`};
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}[data-active='true']:not([data-action-key='like-button']):not([data-action-key='dislike-button']) {
    border-color: rgba(255, 255, 255, 0.48);
    background-color: rgba(255, 255, 255, 0.24);
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}:focus {
    outline: none;
  }

  @media (hover: hover) and (pointer: fine) {
    & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}:hover {
      color: #ffffff;
      border-color: rgba(255, 255, 255, 0.28);
      background-color: rgba(255, 255, 255, 0.08);
    }
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton}:active {
    background-color: rgba(255, 255, 255, 0.12);
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} {
    position: relative;
    width: 40px;
    height: 40px;
    border: 1px solid rgba(255, 255, 255, 0.24);
    border-radius: 100%;
    overflow: visible;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    box-sizing: border-box;
    background: rgba(18, 18, 20, 0.34);
    color: #fff;
    cursor: pointer;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} > ${AvatarImage} {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 100%;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} > ${AvatarFallback} {
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
    text-transform: uppercase;
  }

  & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} > ${FollowPlus} {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: 13px;
    height: 13px;
    border-radius: 100%;
    background-color: ${props => props.theme.textino};
    color: #121214;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
  }

  & > ${Content} > ${InfoPanel} > ${Footer} {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 5px;
    grid-column: 1 / -1;
    grid-row: 2;
    margin-top: 0;
    padding: 5px 0;
    border-top: none;
    position: relative;
    z-index: 6;
    align-self: end;
    justify-self: stretch;
  }

  & > ${Content} > ${InfoPanel} > ${Footer} > ${FooterCta} {
    flex: 0 0 auto;
    min-width: 0;
    margin-left: auto;
  }

  & > ${Content} > ${InfoPanel} > ${Footer} > ${FooterMenu} {
    width: 40px;
    height: 40px;
    flex: 0 0 40px;
  }

  ${props => !props.$exampleMode && css`
    @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
      border-radius: 0;

      & > ${Visual} > ${VisualImage} {
        filter: none;
      }

      & > ${Content} {
        column-gap: 13px;
        row-gap: 8px;
      }

      & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Title} {
        font-size: 17px;
      }

      & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Description} {
        font-size: 14px;
      }

      & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Tags} {
        gap: 3px 4px;
        min-height: 20px;
        padding-top: 7px;
      }

      & > ${Content} > ${InfoPanel} > ${TextWrap} > ${Tags} > ${Tag} {
        padding: 4px 8px;
        font-size: 13px;
      }

      & > ${Content} > ${InfoPanel} > ${Footer} {
        gap: 7px;
        padding: 7px 0;
      }

      & > ${Content} > ${InfoPanel} > ${Footer} > ${CostBadge} {
        height: 51px;
        padding: 0 23px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} {
        gap: 13px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} {
        width: 51px;
        height: 51px;
        flex-basis: 51px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} {
        width: auto;
        height: auto;
        flex-basis: auto;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionLabel} {
        display: inline-block;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton} {
        width: 51px;
        min-width: 51px;
        height: 51px;
        min-height: 51px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FooterMenu} > ${ActionButton} svg {
        width: 23px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} > ${AvatarFallback} {
        font-size: 23px;
      }

      & > ${Content} > ${InfoPanel} > ${ActionRail} > ${FollowAvatar} > ${FollowPlus} {
        width: 17px;
        height: 17px;
      }

      & > ${Content} > ${InfoPanel} > ${Footer} > ${FooterMenu} {
        width: 51px;
        height: 51px;
        flex-basis: 51px;
      }
    }
  `}

  ${props => props.sx}
`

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

const resolveMediaUrl = (path) => {
  if (!path) return undefined
  if (/^(https?:|blob:|data:)/.test(path)) return path
  return `${buildApiOrigin('cdn')}${path}`
}

const buildDmMemberFromContentPoster = (poster) => {
  if (!poster) return null
  const rawId = poster.uuid ?? poster._id
  if (rawId === undefined || rawId === null || rawId === '') return null
  const usernameStr = typeof poster.username === 'string'
    ? poster.username
    : (poster?.username?.content || poster?.alias || 'user')
  return {
    _id: rawId,
    identifier: {
      username: { content: usernameStr }
    },
    media: {
      avatar: {
        cdnPath: poster?.avatar?.cdnPath || poster?.media?.avatar?.cdnPath || poster?.primaryImagePath || ''
      },
      colors: {
        primaryColorHex: poster?.media?.colors?.primaryColorHex || poster?.primaryColorHex,
        secondaryColorHex: poster?.media?.colors?.secondaryColorHex || poster?.secondaryColorHex,
        nameColorHex: poster?.media?.colors?.nameColorHex || poster?.nameColorHex
      }
    }
  }
}

function ContentPreview ({
  data, 
  onOpen, 
  onClose, 
  sx, 
  isOpen, 
  exampleMode, 
  disableEngagement = false, 
  replayMode = false 
}) {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  const nav = useNavigator()
  const setContentInNavigator = nav?.setContent
  const setUsersInNavigator = nav?.setUsers
  const { preferencesState } = usePreferencesReduxState()
  const { userState } = useUserReduxState()
  const contentType = data?.preferences?.content?.type === 'stream' ? 'stream' : 'group'
  const contentLabel = contentType === 'stream' ? 'Stream' : 'Group'
  const contentRouteSegment = contentType
  const joinLabel = replayMode ? 'Replay*' : `Join ${contentLabel}`
  const contentId = humanReadableIdConvert(data?._id)

  const navRef = document.getElementById('navigator_container')

  const hasProperAccessLevel = () => {
    return userState.accessLevel >= data?.preferences?.content?.accessLevel
  }

  const getCurrentLink = () => {
    const { protocol, hostname, port } = window.location
    return `${protocol}//${hostname}${port ? `:${port}` : ''}`
  }

  const getImageLink = () => {
    const blobUrl = data?.content?.media?.blobURL
    const cdnPath = data?.content?.media?.icon?.cdnPath
    if ((blobUrl ?? cdnPath) === undefined) return undefined
    const cdnUrl = resolveMediaUrl(cdnPath)
    return blobUrl || cdnUrl || undefined
  }

  const constructedContextMenu = []
  const determineContextMenu = () => {
    constructedContextMenu.length = 0
    const isOP = humanReadableIdConvert(data?.meta?.poster?.uuid) === humanReadableIdConvert(userState?.uuid)
    /** Must match feed `handleContentOpen`: OP may enter regardless of account tier; others need tier ≥ content requirement. */
    const canEnter = isOP || hasProperAccessLevel()

    const generalOpts = {
      title: 'General',
      items: [
        {
          icon: <AccessSVG style={{ height: 15, width: 15 }}/>,
          text: !isOpen ? (canEnter ? 'Open' : 'Increase Access') : 'Close',
          callback: () => {
            if (isOpen) {
              onClose()
              return
            }
            if (canEnter) {
              onOpen()
            } else {
              emitModalPushEvent(<ControlPanelModal panel='shop' tab='passes'/>)
            }
          },
          color: !isOpen && !canEnter && '#f0cc7b'
        },
        {
          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
          text: 'Copy Link',
          callback: async () => {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(`${getCurrentLink()}/app/${contentRouteSegment}/${humanReadableIdConvert(data?._id)}`)
              emitNotificationEvent('Copied', `${contentLabel} Link Copied to Clipboard!`, <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            } else {
              emitNotificationEvent('Error', 'Clipboard updating unavailable.', <X style={{ height: 22 }}/>, theme._p_red)
            }
          }
        }
      ]
    }

    const posterUuidForReport = humanReadableIdConvert(data?.meta?.poster?.uuid)

    const safetyItems = [
      {
        icon: <FlagSVG style={{ height: 15, width: 15 }}/>,
        text: `Report ${contentLabel}`,
        color: theme._p_red,
        callback: () => {
          emitModalPushEvent(
            <ReportModal
              id={humanReadableIdConvert(data?._id)}
              title={`Report ${contentLabel}`}
              type={'report'}
              context={'content'}
            />
          )
        }
      }
    ]
    if (posterUuidForReport) {
      safetyItems.push({
        icon: <FlagSVG style={{ height: 15, width: 15 }}/>,
        text: 'Report User',
        color: theme._p_red,
        callback: () => {
          emitModalPushEvent(
            <ReportModal
              id={posterUuidForReport}
              title={'User'}
              type={'report'}
              context={'user'}
            />
          )
        }
      })
    }

    const safetyOpts = {
      title: 'Safety',
      items: safetyItems
    }

    const developerOpts = {
      title: 'Developer',
      items: [
        {
          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
          text: 'Copy Content ID',
          callback: async () => {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(humanReadableIdConvert(data?._id))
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
                id={humanReadableIdConvert(data?._id)}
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

    const dmMember = buildDmMemberFromContentPoster(data?.meta?.poster)
    if (!isOP && dmMember) {
      constructedContextMenu.push({
        title: 'Direct Message',
        items: [{
          icon: <ChatSVG style={{ height: 15, width: 15 }}/>,
          text: 'Message Creator',
          callback: () => {
            const routeId = humanReadableIdConvert(dmMember._id)
            navigate(`/app/chat/${routeId}`, { state: { dmDraftMember: dmMember } })
          }
        }]
      })
    }

    !isOP && constructedContextMenu.push(safetyOpts)
    preferencesState?.AppConfig_Modes_DeveloperMode && constructedContextMenu.push(developerOpts)
    preferencesState?.AppConfig_Modes_SuggestionsMode && constructedContextMenu.push(helpOpts)

    const isModerator = userState?.permissionsLevel === 1
    const isAdmin = userState?.permissionsLevel === 2
    !isOP && isModerator && constructedContextMenu.push(moderationOpts)
    isAdmin && constructedContextMenu.push(moderationOpts)

    return constructedContextMenu
  }

  const rawDescription = String(data?.content?.text?.description || '')
  const contentDescription = rawDescription.slice(0, 100)
  const imageLink = getImageLink()
  const isImageAvail = !!imageLink
  const isNsfw = data?.preferences?.content?.safety?.isNSFW
  const contentPrimaryColor = data?.content?.media?.colors?.primaryColorHex || theme._p_blue
  const accessColor = data?.preferences?.content?.accessLevel >= 2
    ? theme._p_red
    : data?.preferences?.content?.accessLevel === 1 ? theme._p_blue : theme._p_green
  const isSelfPoster = humanReadableIdConvert(data?.meta?.poster?.uuid) === humanReadableIdConvert(userState?.uuid)
  const posterAvatarPath = data?.meta?.poster?.avatar?.cdnPath
    || data?.meta?.poster?.media?.avatar?.cdnPath
    || data?.meta?.poster?.primaryImagePath
    || (isSelfPoster ? userState?.primaryImagePath : undefined)
  const posterAvatarUrl = resolveMediaUrl(posterAvatarPath)
  const posterInitial = String(data?.meta?.poster?.alias || data?.meta?.poster?.username || 'p').slice(0, 1)
  const posterId = humanReadableIdConvert(data?.meta?.poster?.uuid)
  const viewerLiked = Boolean(data?.viewerEngagement?.liked)
  const viewerDisliked = Boolean(data?.viewerEngagement?.disliked)
  const viewerIsFollowingPoster = isSelfPoster || Boolean(data?.viewerEngagement?.followingPoster)
  const [liked, setLiked] = useState(viewerLiked)
  const [disliked, setDisliked] = useState(viewerDisliked)
  const [isFollowingPoster, setIsFollowingPoster] = useState(viewerIsFollowingPoster)
  const [engagementPending, setEngagementPending] = useState(false)
  const [followPending, setFollowPending] = useState(false)
  const expirationLabel = formatExpirationRemaining(data?.meta?.expirationEpoch)
  const accessRequirementLabel = getAccessRequirementLabel(data?.preferences?.content?.accessLevel)

  useEffect(() => {
    setLiked(viewerLiked)
    setDisliked(viewerDisliked)
    setIsFollowingPoster(viewerIsFollowingPoster)
  }, [
    contentId,
    posterId,
    viewerLiked,
    viewerDisliked,
    viewerIsFollowingPoster
  ])

  const handleExampleModeAction = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleEngagementAction = (action) => (e) => {
    if (exampleMode) return handleExampleModeAction(e)
    e.preventDefault()
    e.stopPropagation()
    if (disableEngagement) return
    if (engagementPending) return
    if (!SESSION_SOCKET?.socket?.connected) {
      emitNotificationEvent('Error', 'We could not reach Session. Please try again.', <X style={{ height: 22 }}/>, theme._p_red)
      return
    }

    const prev = { liked, disliked }
    const nextType = action === 'like'
      ? liked ? null : 'like'
      : disliked ? null : 'dislike'
    setLiked(nextType === 'like')
    setDisliked(nextType === 'dislike')
    setEngagementPending(true)

    SESSION_SOCKET.emit('engage#content', { cuid: contentId, action }, (res) => {
      setEngagementPending(false)
      if (!res?.success) {
        setLiked(prev.liked)
        setDisliked(prev.disliked)
        emitNotificationEvent('Error', res?.message || 'Could not update engagement.', <X style={{ height: 22 }}/>, theme._p_red)
        return
      }

      const likedNext = Boolean(res?.data?.liked)
      const dislikedNext = Boolean(res?.data?.disliked)
      setLiked(likedNext)
      setDisliked(dislikedNext)

      if (!exampleMode && typeof setContentInNavigator === 'function') {
        setContentInNavigator(prev => {
          if (!Array.isArray(prev)) return prev
          let changed = false
          const next = prev.map(item => {
            if (humanReadableIdConvert(item?._id) !== contentId) return item
            changed = true
            return {
              ...item,
              viewerEngagement: {
                ...item?.viewerEngagement,
                liked: likedNext,
                disliked: dislikedNext
              }
            }
          })
          return changed ? next : prev
        })
      }
    })
  }

  const handleFollowAction = (e) => {
    if (exampleMode) return handleExampleModeAction(e)
    e.preventDefault()
    e.stopPropagation()
    if (isSelfPoster || followPending) return
    if (!SESSION_SOCKET?.socket?.connected) {
      emitNotificationEvent('Error', 'We could not reach Session. Please try again.', <X style={{ height: 22 }}/>, theme._p_red)
      return
    }

    const prevFollowing = isFollowingPoster
    const action = isFollowingPoster ? 'unfollow' : 'follow'
    setIsFollowingPoster(!isFollowingPoster)
    setFollowPending(true)

    SESSION_SOCKET.emit('follow#user', { followedUuid: posterId, action }, (res) => {
      setFollowPending(false)
      if (!res?.success) {
        setIsFollowingPoster(prevFollowing)
        emitNotificationEvent('Error', res?.message || 'Could not update following status.', <X style={{ height: 22 }}/>, theme._p_red)
        return
      }

      const followingNext = Boolean(res?.data?.following)
      setIsFollowingPoster(followingNext)

      if (!exampleMode && typeof setContentInNavigator === 'function') {
        setContentInNavigator(prev => {
          if (!Array.isArray(prev)) return prev
          let changed = false
          const next = prev.map(item => {
            if (humanReadableIdConvert(item?.meta?.poster?.uuid) !== posterId) return item
            changed = true
            return {
              ...item,
              viewerEngagement: {
                ...item?.viewerEngagement,
                followingPoster: followingNext
              }
            }
          })
          return changed ? next : prev
        })
      }

      if (!exampleMode && typeof setUsersInNavigator === 'function') {
        setUsersInNavigator(prev => {
          if (!Array.isArray(prev)) return prev
          let changed = false
          const next = prev.map(userDoc => {
            if (humanReadableIdConvert(userDoc?._id) !== posterId) return userDoc
            changed = true
            return {
              ...userDoc,
              feedViewerFollowing: followingNext
            }
          })
          return changed ? next : prev
        })
      }
    })
  }

  const handleCopyLink = async (e) => {
    if (exampleMode) return handleExampleModeAction(e)
    e.preventDefault()
    e.stopPropagation()
    if (!navigator.clipboard?.writeText) {
      emitNotificationEvent('Error', 'Clipboard updating unavailable.', <X style={{ height: 22 }}/>, theme._p_red)
      return
    }
    await navigator.clipboard.writeText(`${getCurrentLink()}/app/${contentRouteSegment}/${humanReadableIdConvert(data?._id)}`)
    emitNotificationEvent('Copied', `${contentLabel} Link Copied to Clipboard!`, <CopySVG style={{ height: 22 }}/>, theme._p_purple)
  }

  return (
    <ContentShell
      theme={theme}
      $accent={contentPrimaryColor}
      $accentSoft={contentPrimaryColor}
      $exampleMode={exampleMode}
      sx={sx}
      onContextMenu={(e) => {
        e.preventDefault()
        if (exampleMode) return
        emitContextMenuEvent({
          clientPos: { clientX: e.clientX, clientY: e.clientY },
          boundaryRef: navRef,
          list: determineContextMenu(),
          show: true
        })
      }}
    >
      <Visual $accentSoft={contentPrimaryColor}>
        {isImageAvail
          ? <VisualImage src={imageLink} alt='Content Preview' loading='lazy' decoding='async'/>
          : <VisualEmpty>No Image</VisualEmpty>
        }
        <VisualGradient/>
      </Visual>

      <Content>
        <InfoPanel $accent={contentPrimaryColor}>
          <TextWrap>
            <Title>{data?.content?.text?.title || `Untitled ${contentLabel}`}</Title>
            <Description>{contentDescription}</Description>

            <Tags>
              <Tag $safetyColor={isNsfw ? theme._p_red : theme._p_green}>{isNsfw ? 'nsfw' : 'sfw'}</Tag>
              <Tag>{expirationLabel}</Tag>
              <Tag $safetyColor={accessColor}>{accessRequirementLabel}</Tag>
              <Tag>{data?.preferences?.content?.visibility || 'public'}</Tag>
              <Tag>{({ en: 'english', es: 'spanish', zh: 'chinese' })[data?.preferences?.content?.language] || 'english'}</Tag>
              {data?.preferences?.content?.monetization?.payPerView?.enabled && <Tag $payToJoin>pay-to-join</Tag>}
              {data?.preferences?.content?.monetization?.isSponsored && <Tag>sponsored</Tag>}
            </Tags>
          </TextWrap>

          <ActionRail>
            <FollowAvatar
              type='button'
              aria-label={isSelfPoster ? 'Creator avatar' : isFollowingPoster ? 'Unfollow creator' : 'Follow creator'}
              aria-pressed={!isSelfPoster && isFollowingPoster}
              data-active={!isSelfPoster && isFollowingPoster}
              onClick={handleFollowAction}
            >
              {posterAvatarUrl
                ? <AvatarImage src={posterAvatarUrl} alt='Creator avatar'/>
                : <AvatarFallback>{posterInitial}</AvatarFallback>
              }
              {!isSelfPoster && (
                <FollowPlus>
                  {isFollowingPoster
                    ? <CheckSVG style={{ width: 7, height: 7, fill: 'currentColor' }}/>
                    : <PlusSVG style={{ width: 7, height: 7, fill: 'currentColor' }}/>
                  }
                </FollowPlus>
              )}
            </FollowAvatar>
            <FooterMenu key='group-preview-action-like' data-action-key='like'>
              <ActionTooltip title='like'>
                <ActionButton key='like-button' type='button' data-no-drag data-action-key='like-button' data-active={liked} disabled={disableEngagement} onClick={handleEngagementAction('like')} aria-pressed={liked} aria-label={`Like ${contentLabel.toLowerCase()}`}>
                  <LikeFilledSVG style={{ fill: 'currentColor', width: 22 }}/>
                </ActionButton>
              </ActionTooltip>
              <ActionLabel>like</ActionLabel>
            </FooterMenu>
            <FooterMenu key='group-preview-action-dislike' data-action-key='dislike'>
              <ActionTooltip title='dislike'>
                <ActionButton key='dislike-button' type='button' data-no-drag data-action-key='dislike-button' data-active={disliked} disabled={disableEngagement} onClick={handleEngagementAction('dislike')} aria-pressed={disliked} aria-label={`Dislike ${contentLabel.toLowerCase()}`}>
                  <DislikeFilledSVG style={{ fill: 'currentColor', width: 22 }}/>
                </ActionButton>
              </ActionTooltip>
              <ActionLabel>dislike</ActionLabel>
            </FooterMenu>
            <FooterMenu key='group-preview-action-copy-link' data-action-key='copy-link'>
              <ActionTooltip title='copy'>
                <ActionButton key='copy-link-button' type='button' data-no-drag data-action-key='copy-link-button' onClick={handleCopyLink} aria-label={`Copy ${contentLabel.toLowerCase()} link`}>
                  <LinkSVG style={{ fill: 'currentColor', width: 21 }}/>
                </ActionButton>
              </ActionTooltip>
              <ActionLabel>copy</ActionLabel>
            </FooterMenu>
            <FooterMenu key='group-preview-action-misc' data-action-key='misc'>
              <ActionTooltip title='misc'>
                <ActionButton
                  key='misc-button'
                  type='button'
                  data-no-drag
                  data-action-key='misc-button'
                  aria-label={`Open ${contentLabel.toLowerCase()} actions`}
                  onClick={e => {
                    if (exampleMode) return handleExampleModeAction(e)
                    e.preventDefault()
                    e.stopPropagation()
                    emitContextMenuEvent({
                      clientPos: { clientX: e.clientX, clientY: e.clientY },
                      list: determineContextMenu(),
                      boundaryRef: navRef,
                      show: true
                    })
                  }}
                >
                  <Misc style={{ fill: 'currentColor', width: 22 }}/>
                </ActionButton>
              </ActionTooltip>
              <ActionLabel>misc</ActionLabel>
            </FooterMenu>
          </ActionRail>

          <Footer>
            {data?.preferences?.content?.monetization?.payPerView?.enabled && (
              <CostBadge>
                {Number(data?.preferences?.content?.monetization?.payPerView?.cost || 0).toLocaleString()} Bits
              </CostBadge>
            )}
            <FooterCta>
              <Button
                contents={exampleMode
                  ? <div style={{ height: 10, width: 50, borderRadius: 999, backgroundColor: 'currentColor', opacity: 0.45 }}/>
                  : (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14 }}>
                      {(() => {
                        const isSelfOP = humanReadableIdConvert(data?.meta?.poster?.uuid) === humanReadableIdConvert(userState?.uuid)
                        return <>
                          {isSelfOP && <CrownSVG style={{ width: 12, height: 12, fill: theme._p_gold || theme._p_yellow }}/>}
                          <span>{joinLabel}</span>
                        </>
                      })()}
                    </div>
                  )
                }
                sx={{
                  width: 'auto !important',
                  '& > button': {
                    width: 'auto',
                    margin: 0,
                    padding: '0 18px',
                    borderRadius: '999px',
                    height: 40,
                    color: 'rgba(255, 255, 255, 0.9)',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    backgroundColor: 'rgba(18, 18, 20, 0.28) !important',
                    transition: 'background-color 160ms ease, border-color 160ms ease, color 160ms ease',
                  },
                  '& > button:hover': {
                    color: '#ffffff',
                    borderColor: 'rgba(255, 255, 255, 0.28)',
                    backgroundColor: 'rgba(255, 255, 255, 0.08) !important',
                  },
                  '& > button:active': {
                    backgroundColor: 'rgba(255, 255, 255, 0.12) !important',
                  },
                  ...(!exampleMode ? {
                    [MOBILE_VIEWPORT_MEDIA]: {
                      '& > button': {
                        height: 51,
                        padding: '0 23px',
                      }
                    }
                  } : {})
                }}
                onClick={e => {
                  if (exampleMode) return handleExampleModeAction(e)
                  if (replayMode) return handleExampleModeAction(e)
                  return isOpen ? onClose(e) : onOpen(e)
                }}
                disabled={replayMode}
              />
            </FooterCta>
          </Footer>
        </InfoPanel>
      </Content>
    </ContentShell>
  )
}

ContentPreview.displayName = 'Content Preview'
ContentPreview.propTypes = {
  data: PropTypes.object,
  onOpen: PropTypes.func,
  onClose: PropTypes.func,
  sx: PropTypes.object,
  exampleMode: PropTypes.bool,
  disableEngagement: PropTypes.bool,
  replayMode: PropTypes.bool,
  isOpen: PropTypes.bool
}

ActionTooltip.propTypes = {
  title: PropTypes.string.isRequired,
  children: PropTypes.element.isRequired
}

ContentPreview.defaultProps = {
  data: undefined,
  onOpen: () => {},
  onClose: () => {},
  exampleMode: false,
  isOpen: false
}

export default React.memo(ContentPreview)
