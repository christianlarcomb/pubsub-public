// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useState, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import Long from 'long'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'

import PieChart from './pie-chart.component.jsx'
import AccessSelector from './access_selector.component.jsx'

import SuggestionModal from '../../modals/suggestion.modal.jsx'
import ReportModal from '../../modals/report_suspend.modal.jsx'

import Misc from '../../assets/svgs/dots.svg?react'
import X from '../../assets/svgs/x.svg?react'
import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
/* Context Menu SVGs */
import AccessSVG from '../../assets/svgs/ticket-vert.svg?react'
import FlagSVG from '../../assets/svgs/flag.svg?react'
import HeartSVG from '../../assets/svgs/give-heart.svg?react'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import NSFWSVG from '../../assets/svgs/nsfw.svg?react'
import SFWSVG from '../../assets/svgs/sfw.svg?react'
import StreamSVG from '../../assets/svgs/signal-stream.svg?react'
import ChatSVG from '../../assets/svgs/comments.svg?react'
import ArrowSVG from '../../assets/svgs/up-arrow.svg?react'
import {
  emitNotificationEvent,
  emitContextMenuEvent,
  emitModalPushEvent
} from '../event-components/index.jsx'

import Form from './form.component.jsx'
import Button from './button.component.jsx'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'

const SelectionContainer = styled.div`
  min-height: 520px;
  width: 310px;
  margin-left: 10px;
  background:
    linear-gradient(rgb(30, 30, 30), rgb(15, 15, 15)) padding-box, 
    linear-gradient(${props => props.color ? props.color : 'white'}, 
    ${props => props.theme.ashBay} 98%) border-box;
  border-width: 2px;
  border-style: solid;
  border-color: transparent;
  border-radius: 0;
  /* overflow: hidden; */
  position: relative;

  display: flex;
  flex-direction: column;

  -webkit-user-select: none;
  -khtml-user-select: none;
  -moz-user-select: none;
  -o-user-select: none;
  user-select: none;

  ${props => props.exampleMode && `
    & > div:nth-child(4) {
      & > div:nth-child(3) {
        height: auto !important;
      }
    }
  `}

  &:hover {
    & > div:nth-child(4) {
      & > div:nth-child(3) {
        height: auto !important;
      }
    }
  }


  ${props => props.sx}
`

const BadgeContainer = styled.div`
  /* color: rgba(255,255,255,0.5); */
  width: 100%;
  gap: 22px;

  display: flex;
  justify-content: center;

  & > div {
    display: grid;
    grid-template-rows: 35px 10px;
    justify-content: center;
    align-items: center;
    flex-direction: column;

    & > svg:nth-child(1) {
      margin: auto;
    }

    & > div:nth-child(2) {
      font-size: 12px;
      text-align: center;
    }
  }
`

const Tag = styled.div`
  background-color: ${props=>props.theme.deeperSpaceBay+'50'};
  padding: 1px 5px;
  font-size: 12px;
  backdrop-filter: blur(20px);
  color: ${props=>props.theme.textino+'A0'};
  display: flex;
  align-items: center;

  border-style: solid;
  border-width: 0 0 2px 0;
  border-color: ${props=>props.theme.textino+'2e'};
`

const InfoSection = styled.div`
  position: relative;
  margin-top: auto;
  display: flex;
  flex-direction: column;
`

const CDN_URI = buildApiOrigin('cdn')

const determinePiePercentage = (expirationEpoch) => {
  // Define the maximum delta (24 hours in milliseconds)
  const maxDelta24H = 24 * 60 * 60 * 1000
  // const maxDelta1H = 1 * 60 * 60 * 1000 // testing purposes
  // const maxDelta1M = 1 * 60 * 1000 // testing purposes

  const maxDelta = maxDelta24H

  // Get the current epoch in milliseconds
  const currentTime = Date.now() - process.env.REACT_APP_META_EPOCH

  // Define the expiration epoch (in milliseconds)
  const maxValue = expirationEpoch

  // Calculate the start value (24 hours before expiration)
  const startValue = maxValue - maxDelta

  // Calculate the percentage of time remaining
  let percentage = 100 - (((currentTime - startValue) / maxDelta) * 100)
  // Ensure percentage is within the bounds 0% to 99.9999%
  percentage = Math.max(0, Math.min(percentage, 99.9999))

  // Content creation shows max time on create modal
  if (expirationEpoch === -1) return 99.9999

  return percentage
}

export default
function Card ({ data, onOpen, onClose, sx, exampleMode, isOpen }) {
  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()

  const { userState } = useUserReduxState()
  const [percentage, setPercentage] = useState(determinePiePercentage(data?.meta?.expirationEpoch))

  const testRef = useRef()
  const navRef = document.getElementById('navigator_container')

  // Initial reference setting
  const cardRef = useRef(null)
  useEffect(() => {
    // Updating ref
    cardRef.current = data
    // Initial set
    setPercentage(determinePiePercentage(cardRef?.current?.meta?.expirationEpoch))
  }, [data])

  // Periodically update percentage
  useEffect(() => {
    if (exampleMode) return // not updating in real-time; no point

    const MINIMAL_VISIBLE_UPDATE_RATE = 240000 // 240s or 4min
    const interval = setInterval(() => {
      setPercentage(determinePiePercentage(cardRef?.current?.meta?.expirationEpoch))
    }, MINIMAL_VISIBLE_UPDATE_RATE)
    return () => { clearInterval(interval) }
  }, [])

  const hasProperAccessLevel = () => {
    return userState.accessLevel >= data?.preferences?.content?.accessLevel
  }

  const getCurrentLink = () => {
    const { protocol, hostname, port } = window.location
    return `${protocol}//${hostname}${port ? `:${port}` : ''}`
  }

  const getImageLink = () => {
    // fetch info
    const blobUrl = data?.content?.media?.blobURL
    const cdnPath = data?.content?.media?.icon?.cdnPath

    // both undefined? dont bother returning string
    if ((blobUrl ?? cdnPath) === undefined) return undefined

    // generate cdn url given path
    const cdnUrl = `${CDN_URI}${cdnPath}`

    // return
    return blobUrl || cdnUrl || undefined
  }

  const humanReadableIdConvert = (idObj) => {
    let idRaw = idObj
    if (typeof idRaw === 'object') { idRaw = new Long(idRaw.low, idRaw.high, idRaw.unsigned).toString() }
    return idRaw
  }

  const constructedContextMenu = []
  const determineContextMenu = () => {
    // Clear array
    constructedContextMenu.length = 0

    // Helpful vars
    const isOP = humanReadableIdConvert(data?.meta?.poster?.uuid) === humanReadableIdConvert(userState?.uuid)

    // Object definitions
    const generalOpts = {
      title: 'General',
      items: [
        {
          icon: <AccessSVG style={{ height: 15, width: 15 }}/>,
          text: !isOpen ? hasProperAccessLevel() ? 'Open' : 'Increase Access' : 'Close',
          callback: () => { isOpen ? onClose() : onOpen() },
          color: !isOpen && !hasProperAccessLevel() && '#f0cc7b'
        },
        {
          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
          text: 'Copy Link',
          callback: async () => {
            if (navigator.clipboard?.writeText)
            {
              // Applying to clipboard
              await navigator?.clipboard?.writeText(`${getCurrentLink()}/app/card/${humanReadableIdConvert(data?._id)}`)
              emitNotificationEvent('Copied', 'Card Link Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            }
            else
            {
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
          text: 'Report Card',
          color: theme._p_red,
          callback: () => {
            emitModalPushEvent(
              <ReportModal
                id={humanReadableIdConvert(data?._id)}
                title={'Report Card'}
                type={'report'}
                context={'card'}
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
          text: 'Copy Card ID',
          callback: async () => {
            if (navigator.clipboard?.writeText)
            {
              await navigator?.clipboard?.writeText(humanReadableIdConvert(data?._id)) /* warning: only available in secure context (https or localhost) */
              emitNotificationEvent('Copied', 'Card ID Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            }
            else
            {
              emitNotificationEvent('Error', 'Clipboard updating unavailable.', <X style={{ height: 22 }}/>, theme._p_red)
            }
          }
        },
        {
          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
          text: 'Copy Host ID',
          callback: async () => {
            if (navigator.clipboard?.writeText)
            {
              const postersUUID = humanReadableIdConvert(data?.meta?.poster?.uuid)
              const postersSUID = humanReadableIdConvert(data?.meta?.poster?.suid)
              await navigator?.clipboard?.writeText(`{uuid:${postersUUID},suid:${postersSUID}}`) // warning: only available in secure context (https or localhost)
              emitNotificationEvent('Copied', 'Card Host ID Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
            }
            else
            {
              emitNotificationEvent('Error', 'Clipboard updating unavailable.', <X style={{ height: 22 }}/>, theme._p_red)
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
          callback: () => {
            emitModalPushEvent(
              <SuggestionModal
              />
            )
          }
        }
      ]
    }

    const moderationOpts = {
      title: 'Community Master',
      items: [
        {
          icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
          text: 'Suspend Card',
          color: theme._p_red,
          callback: () => {
            emitModalPushEvent(
              <ReportModal
                id={humanReadableIdConvert(data?._id)}
                title={'Suspend Card'}
                type={'suspend'}
                context={'card'}
                sx={{
                  outline: `2px solid red`,
                  outlineOffset: '0px'
                }}
                durationsMode={true}
              />
            )
          }
        }
      ]
    }
    // Cannot suspend yourself - no sense in rendering it
    !isOP && moderationOpts.items.push({
      icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
      text: 'Suspend Host',
      color: theme._p_red,
      callback: () => {
        emitModalPushEvent(
          <ReportModal
            id={humanReadableIdConvert(data?._id)}
            title={'Suspend User'}
            type={'suspend'}
            context={'user'}
            sx={{
              outline: `2px solid red`,
              outlineOffset: '0px'
            }}
            durationsMode={true}
          />
        )
      }
    })

    // Generic Menu Pushes
    constructedContextMenu.push(generalOpts)

    // Safety Menu Pushes
    !isOP && constructedContextMenu.push(safetyOpts)

    // Preference Specified Pushes
    preferencesState?.AppConfig_Modes_DeveloperMode && constructedContextMenu.push(developerOpts)
    preferencesState?.AppConfig_Modes_SuggestionsMode && constructedContextMenu.push(helpOpts)

    // Application Moderator-only Options
    const isModerator = userState?.permissionsLevel === 1
    const isAdmin = userState?.permissionsLevel === 2
    !isOP && isModerator && constructedContextMenu.push(moderationOpts)
    isAdmin && constructedContextMenu.push(moderationOpts)

    return constructedContextMenu
  }

  const isImageAvail = !!data?.content?.media?.blobURL || !!data?.content?.media?.icon?.cdnPath

  return (<>
    <SelectionContainer
      theme={theme}
      ref={testRef}
      color={data?.content?.media?.colors?.primaryColorHex}
      sx={sx}
      backgroundColor={theme.deepSpaceBay}
      onContextMenu={(e) => {
        e.preventDefault()
        emitContextMenuEvent({
          clientPos: { clientX: e.clientX, clientY: e.clientY },
          boundaryRef: navRef,
          list: determineContextMenu(),
          show: true
        })
      }}
      exampleMode={exampleMode}
    >
      {/* PPV Cost Indicator */}
      <div style={{ position: 'absolute', right: 0, top: 0, zIndex: 1, backdropFilter: 'blur(20px)', backgroundColor: theme.deepSpaceBay+'D0', display: data?.preferences?.content?.monetization?.payPerView?.enabled ? 'block' : 'none' }}>
        <div style={{ position: 'relative', zIndex: 1, margin: '4px 10px', fontSize: 23, color: theme.textino }}>
          {Number(data?.preferences.content.monetization.payPerView.cost).toLocaleString()} <span style={{ opacity: 0.5, fontSize: 14 }}>orbs</span>
        </div>
      </div>

      {/* Backdrop Blur */}
      <div style={{
        position: 'absolute',
        height: 520,
        width: 310,
        display: preferencesState?.AppConfig_Appearance_Theater ? 'flex' : 'none',
        justifyContent: 'center',
        alignItems: 'center',
        top: 0,
        opacity: 0.3,
        zIndex: 0,
        pointerEvents: 'none'
      }}>
        {
          getImageLink() && (<img
            src={getImageLink()}
            alt=''
            style={{
              position: 'absolute',
              width: 'calc(100%)',
              height: 'calc(100%)',
              objectFit: 'cover',     // this is your “scale function”
              zIndex: 0
            }}
          />)
        }
        <div style={{
          width: 'calc(160%)',
          height: 'calc(160%)',
          backdropFilter: 'blur(35px) saturate(110%) brightness(110%)',
          position: 'absolute'
        }}/>
      </div>

      {/* Image */}
      <div style={{
        position: 'absolute',
        top: 0,
        zIndex: 0,
        height: '100%',
        overflow: 'hidden'
      }}>
        <div style={{
          height: '100%',
          width: 310,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          position: 'relative'
        }}>
          {
            (() => {
              if (isImageAvail) {
                return <img src={getImageLink()} alt={'Banner Image'} style={{ height: '100%', opacity: 0.6 }}/>
              } else {
                return <div style={{
                  marginBottom: '90%',
                  fontSize: '22px',
                  opacity: 0.1
                }}>No Image</div>
              }
            })()
          }

          {/* Gradient */}
          <div style={{
            height: '100%',
            width: '100%',
            position: 'absolute',
            background: `linear-gradient(to top, ${theme.deepSpaceBay}4D 1%, rgba(0, 0, 0, 0)) 20%`
          }}/>
        </div>
      </div>

      {/* data Information */}
      <InfoSection>
        {/* Title & Tags */}
        <div style={{ margin: '5px 0', padding: '0 8px', color: 'white' }}>
          {/* Title */}
          <h1 style={{ fontSize: 25, margin: '0 0 4px 0', lineHeight: 1.2, filter: `drop-shadow(0 0 0.75rem ${theme?.deepSpaceBay})` }}>{data?.content?.text?.title}</h1>

          <div style={{ display: 'flex', gap: 4 }}>
            <Tag theme={theme}>{data?.preferences.content.visibility}</Tag>
            <Tag theme={theme}>{({'en':'english','es':'spanish','zh':'chinese'})[data?.preferences?.content?.language]}</Tag>
            {data?.preferences.content.monetization.payPerView.enabled && <Tag theme={theme}>pay-per-view</Tag>}
            {data?.preferences?.content?.monetization?.isSponsored && <Tag theme={theme}>sponsored content</Tag>}
          </div>
        </div>

        {/* Symbols */}
        <Form sx={{
          'background-color': `${theme?.deepSpaceBay + 'D0'} !important`,
          display: 'flex !important',
          height: '50px !important',
          'min-height': '40px !important',
          padding: '5px !important',
          'border-width': '0 0 1px 0 !important',
          'border-radius': 0,
          'border-color': `${theme?.ashBay + '80'} !important`,
          'backdrop-filter': 'blur(20px) saturate(200%)',
          margin: '0 !important'
        }}>
          <BadgeContainer>
            <div>
              <PieChart percentage={percentage}/>
              <div>{percentage === 0 ? 'expired' : 'expires'}</div>
            </div>
            <div>
              <AccessSelector
                accessLevel={data?.preferences?.content?.accessLevel}
                restrictedLevel={userState.accessLevel}
                sx={{
                  gridTemplateColumns: '10px 10px 10px',
                  gridTemplateRows: '10px 10px',
                  gap: 2,
                  button: { borderWidth: 1 },
                  '& > div > div > div:nth-child(1)': {
                    height: '10px'
                  }
                }}
              />
              <div>access</div>
            </div>
            {(() => {
              if (data?.preferences?.content?.safety?.isNSFW) {
                return <div>
                  <NSFWSVG style={{ fill: theme._p_red, height: 12, width: 40, marginLeft: 1 }}/>
                  <div>safety</div>
                </div>
              } else {
                return <div>
                  <SFWSVG style={{ fill: theme._p_green, height: 12, width: 40, marginLeft: 1 }}/>
                  <div>safety</div>
                </div>
              }
            })()}
            {(() => {
              switch (data?.preferences?.content?.type) {
              case 'chat':
                return <div>
                  <ChatSVG style={{ fill: theme._p_blue, height: 23 }}/>
                  <div>chat</div>
                </div>
              case 'stream':
                return <div>
                  <StreamSVG style={{ fill: theme._p_purple, height: 23 }}/>
                  <div>stream</div>
                </div>
              }
            })()}
          </BadgeContainer>
        </Form>

        {/* Description */}
        <Form sx={{
          display: 'block !important',
          height: '22px !important',
          'min-height': '0 !important',
          padding: '8px !important',
          'border-width': '0 0 1px 0 !important',
          'border-radius': 0,
          'border-color': theme?.ashBay + '80' + ' !important',
          'background-color': `${theme?.deepSpaceBay + 'D0'} !important`,
          'backdrop-filter': 'blur(20px) saturate(200%)',
          margin: '0 !important',
          overflow: 'hidden'
        }}>
          <h2 style={{ fontSize: 16, margin: '0 0 2px 0', display: 'flex' }}>
            <div>Description</div>
            {!exampleMode && <ArrowSVG style={{ marginLeft: 5, width: 12, fill: theme.textino }}/>}
          </h2>
          <p style={{ margin: 0, fontSize: 15, opacity: 0.7 }}>{data?.content?.text?.description}</p>
        </Form>

        {/* Join + Misc. */}
        <div style={{ display: 'flex' }}>
          <Button
            contents={
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{ fontSize: 14, marginLeft: 5 }}>
                  {(() => {
                    const ppvEnabled = data?.preferences?.content?.monetization?.payPerView?.enabled
                    const trxRef = userState?.transactions?.find(trx => humanReadableIdConvert(trx?.content?.ids?.card) === humanReadableIdConvert(data?._id))
                    const goodUnlockStatus = trxRef?.pubsub?.status === 'completed'

                    // demo mode
                    if (exampleMode) return <div style={{ height: 10, width: 100, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: '0px' }}/>

                    // already open
                    if (isOpen) return 'Close'

                    // is self OP - always default to open
                    const isSelfOP = humanReadableIdConvert(data?.meta?.poster.uuid) === humanReadableIdConvert(userState.uuid)
                    if (isSelfOP) return 'Join as Host'
                    
                    // require additional access
                    if (!hasProperAccessLevel()) return 'Increase Access'
                    
                    // require additional pay processing
                    if (ppvEnabled && !goodUnlockStatus) return 'Unlock'
                    
                    // all other edge-cases passed - proceed per usual
                    return 'Open'
                  })()}
                </div>
              </div>
            }
            sx={{
              width: '100% !important',
              '& > button': {
                margin: 0,
                borderRadius: '0',
                height: 55,
                color: theme.textino,
                borderStyle: 'none',
                'background-color': `${theme?.deepSpaceBay + 'F0'} !important`,
                'backdrop-filter': 'blur(20px) saturate(200%)',
                '&:hover': {
                  filter: exampleMode && 'brightness(100%)',
                  cursor: exampleMode && 'default'
                }
              }
            }}
            onClick={e => isOpen ? onClose(e) : onOpen(e)}
          />
          <Button
            contents={<>
              { !exampleMode ? <Misc style={{ fill: theme?.textino, width: 20 }}/> : <div style={{ height: 10, width: 30, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: '0' }}/> }
            </>}
            sx={{
              'flex-shrink': 0,
              width: '54px !important',
              '& > button': {
                margin: 0,
                borderRadius: '0',
                borderStyle: 'none',
                height: 55,
                'background-color': `${theme?.deepSpaceBay + 'F0'} !important`,
                'backdrop-filter': 'blur(20px) saturate(200%)',
                '&:hover': {
                  filter: exampleMode && 'brightness(100%)',
                  cursor: exampleMode && 'default'
                }
              }
            }}
            onClick={e => {
              // Preventing default event actions
              e.preventDefault()
              // Preventing multiple onClick event phases
              // Note: not doing this causes immediate override of bad values on press up
              e.stopPropagation()
              // Emitting to context menu of new state
              emitContextMenuEvent({
                clientPos: { clientX: e.clientX, clientY: e.clientY },
                list: determineContextMenu(),
                boundaryRef: navRef,
                show: true
              })
            }}
          />
        </div>
      </InfoSection>
    </SelectionContainer>
  </>)
}

Card.displayName = 'Card'
Card.propTypes = {
  data: PropTypes.object,
  onOpen: PropTypes.func,
  onClose: PropTypes.func,
  sx: PropTypes.object,
  exampleMode: PropTypes.bool,
  isOpen: PropTypes.bool
}
Card.defaultProps = {
  data: undefined,
  onOpen: () => {},
  onClose: () => {},
  exampleMode: false,
  isOpen: false
}
