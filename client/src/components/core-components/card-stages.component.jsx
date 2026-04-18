// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useEffect, useState, useContext, useMemo, useCallback } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import 'react-virtualized/styles.css'
import { useSendStreams, useReceiveStreams } from '../../state_management/hooks/useStreamSync.js'
import { useSendLayout, useReceiveLayout } from '../../state_management/hooks/useLayoutSync.js'
import { buildLayoutMap } from '../../scripts/buildLayoutMap.js'

import Form           from './form.component.jsx'
import Button         from './button.component.jsx'
import LayoutSelector from './layout_selector.component.jsx'

import GoLiveIcon from '../../assets/svgs/rocket-launch.svg?react'
import CloseIcon from '../../assets/svgs/add.svg?react'
import ViewerIcon from '../../assets/svgs/user.svg?react'
// import { ReactComponent as MicIcon } from '../../assets/svgs/mic.svg'
// import { ReactComponent as SpeakerIcon } from '../../assets/svgs/headphones.svg'
// import { ReactComponent as SendIcon } from '../../assets/svgs/send-icon.svg'
// import { ReactComponent as AttachIcon } from '../../assets/svgs/link-alt.svg'

// Modals
import MediaSlotAssignmentModal from '../../modals/media_slot_assignment.modal.jsx'

// event emitter events
import {
  emitModalPushEvent
} from '../event-components/index.jsx'
import { humanReadableIdConvert } from '../../scripts/global.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'

import LayoutMediaOverlay from './layout_media_overlay.component.jsx'

const ContentContainer = styled.div`
  height: 100%;
  position: relative;
`

const TrayTop = styled.div`
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -100px);   /* center + hidden offset up */
  width: auto;                        /* or whatever fixed/max width */
  filter: grayscale(1) brightness(0.7);
  opacity: 0.6;
  /* pointer-events: none; */
  transition: transform 160ms ease, filter 160ms ease, opacity 160ms ease;
  z-index: 10;
  margin-top: 10px;

  &:hover {
    transform: translate(-50%, 0);     /* slide down into view */
    filter: none;
    opacity: 1;
    pointer-events: auto;
  }
`

const TrayBottom = styled.div`
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translate(-50%, 0);
  width: auto;
  filter: grayscale(1) brightness(0.7);
  opacity: 0.6;
  transition: transform 160ms ease, filter 160ms ease, opacity 160ms ease;
  z-index: 8;
  
  & > div {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 5px;
    margin-bottom: 10px;
    background-color: ${props => props?.theme?.deepSpaceBay + 'B0'};
    backdrop-filter: blur(20px);
    font-size: 14px;

    & > div:nth-child(1) {
      width: 80px;
      display: flex;
      align-items: center;
      justify-content: right;
      color: ${props => props?.theme._p_red};
      margin-right: 10px;
    }

    & > div:nth-child(5) {
      width: 80px;
      margin-left: 10px;
    }
  }
`

const Wrap = styled.div`
  position: relative;
  height: 100%;
  background: ${p => p.theme.deepSpaceBay};
  overflow: hidden;

  &:hover ${TrayBottom} {
    transform: translate(-50%, 0);     /* slide down into view */
    filter: none;
    opacity: 1;
    pointer-events: auto;
  }
`

// ---

export default
function CardStages (props) {
  const theme = useContext(ThemeContext)

  const { userState } = useUserReduxState()

  const renderStreamsTab = ({isOpen}) => {
    const [availLayouts, setAvailLayouts] = useState({})
    const [layouts, setLayouts] = useState([undefined, undefined])
    const [elapsed, setElapsed] = useState('00:00:00') // h:m:s string
    const [slotAssignments, setSlotAssignments] = useState({}) // { [tag]: InputDeviceInfo }

    // am I the origin/publisher?
    const isOP = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(props?.cardData?.meta?.poster?.uuid)
    const opUuid = humanReadableIdConvert(props?.cardData?.meta?.poster?.uuid)

    // // layout map manager
    const builtLayoutMap = useMemo(() => buildLayoutMap(slotAssignments), [slotAssignments])
    // // layout management
    // eslint-disable-next-line no-unused-vars
    const { lastSentAt } = useSendLayout({ isCardJoined: props?.streamJoined, isOP, layoutMap: builtLayoutMap, layouts: [layouts?.at(0), layouts?.at(1)] })
    const { remoteLayouts, remoteLayoutMap } = useReceiveLayout({ isCardJoined: props?.streamJoined, isOP })
    // // stream management
    const { startPublishing, stopPublishing, isPublishing, slotStreamsLocal } = useSendStreams({ isOP, slotAssignments, isCardJoined: props?.streamJoined })

    const { slotStreamsRemote, producers } = useReceiveStreams({ isCardJoined: props?.streamJoined, layoutMap: remoteLayoutMap })

    const viewerCount = useMemo(() => {
      // Exclude the host from the displayed audience size, but keep all viewers
      // counted so hosts and viewers see the same number.
      const excludedUuids = new Set([opUuid].filter(Boolean))
      return (props?.streamViewerUuids || []).filter(uuid => !excludedUuids.has(humanReadableIdConvert(uuid))).length
    }, [opUuid, props?.streamViewerUuids])

    const isLive = isOP ? isPublishing : producers?.length > 0

    useEffect(() => {
      props?.onLiveStatusChange?.(isLive)
    }, [isLive, props?.onLiveStatusChange])

    useEffect(() => {
      return () => { props?.onLiveStatusChange?.(false) }
    }, [props?.onLiveStatusChange])

    // selection modal -> assign/unassign devices to tags
    const handleSlotSelection = (slot) => {
      // don't bother updating layout if not op
      if (!isOP) return

      // proceed per usual assuming op
      emitModalPushEvent(
        <MediaSlotAssignmentModal
          tag={slot?.tag}
          onSlotAssignment={({ tag, assignment }) => {
          // unassign
            if (assignment === undefined) {
              setSlotAssignments(prev => {
                const { [tag]: _, ...rest } = prev
                return rest
              })
              return
            }
            // enforce uniqueness (an assignment can live in only one tag)
            setSlotAssignments(prev => ({
              ...Object.fromEntries(Object.entries(prev).filter(([, v]) => v !== assignment)),
              [tag]: assignment
            }))
          }}
          slotAssignments={slotAssignments}
        />
      )
    }
  
    // Render the bubbled-up layers from Layout Selector
    const renderLayer0 = useCallback(() => {
      // determining layout func
      const l0SelectedLayout = isOP ? layouts?.at(0) : remoteLayouts?.at(0)
      const layoutFunc       = availLayouts[l0SelectedLayout]
      // call it
      return layoutFunc?.({ theme: theme, onSlotSelect: handleSlotSelection, slotAssignments, isOP })
    }, [layouts?.at(0), remoteLayouts?.at(0)])

    const renderLayer1 = useCallback(() => {
      // determining layout func
      const l1SelectedLayout = isOP ? layouts?.at(1) : remoteLayouts?.at(1)
      const layoutFunc       = availLayouts[l1SelectedLayout]
      // call it
      return layoutFunc?.({ theme: theme, onSlotSelect: handleSlotSelection, slotAssignments, isOP })
    }, [layouts?.at(1), remoteLayouts?.at(1)])

    // Stream Actions
    const goLive  = () => startPublishing()
    const endLive = () => {
      setElapsed('00:00:00')
      stopPublishing()
    }

    // Display Stream Elapsed Time
    useEffect(() => {
      const format = s => {
        const h = String(Math.floor(s / 3600)).padStart(2,'0')
        const m = String(Math.floor((s % 3600) / 60)).padStart(2,'0')
        const sec = String(s % 60).padStart(2,'0')
        return h+':'+m+':'+sec
      }

      if (!isPublishing) return

      const started = Date.now()
      const id = setInterval(() => {
        const timeFormatted = format(Math.floor((Date.now() - started) / 1000))
        setElapsed(timeFormatted)
      }, 1000)
      return () => clearInterval(id)
    }, [isPublishing])

    const handleMediaOverlaySnap = (from, to) => {
      // TODO: figure swapping impl in the future 
      setSlotAssignments(prevA => {
        if (!prevA[from] || prevA[to]) return prevA
        const nextA = { ...prevA }
        nextA[to] = nextA[from]
        delete nextA[from]
        return nextA
      })
    }

    const handleMediaRemove = (tag) => {
      setSlotAssignments(p => {
        const next = { ...p }
        delete next[tag]
        return next
      })
    }

    const handleLayoutRender = () => {

      const messageRender = (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', width: '100%' }}>
          <div style={{ color: theme.ashBay, fontSize: 20 }}>Waiting for host to go live...</div>
        </div>
      )

      const layoutRender = (
        <div>
          <div style={{
            position: 'absolute',
            height: '100%',
            width: '100%',
            pointerEvents: 'none'
          }}>
            {renderLayer0()}
          </div>
          <div style={{
            position: 'absolute',
            height: '100%',
            width: '100%',
            pointerEvents: 'none'
          }}>
            {renderLayer1()}
          </div>
        </div>
      )

      if (isOP) { return layoutRender }
      if (isLive) { return layoutRender } else { return messageRender }
    }
      

    // make sure on unmount that streaming ends
    useEffect(() => { return () => { endLive() } }, [])

    if (!isOpen) return null
    return (
      <Wrap>
        {/* Layout Configuration Tray */}
        <TrayTop style={{ visibility: isOP ? 'visible' : 'hidden' }}>
          <LayoutSelector
            theme={theme}
            isOP={isOP}
        
            availLayouts={setAvailLayouts}

            selectedLayout={isOP ? layouts : remoteLayouts}
            setSelectedLayout={(newLayout) => {
              // only op can update
              if (!isOP) return

              // determine which layer was updated
              const isL0Update = layouts?.at(0) !== newLayout?.at(0)
              const isL1Update = layouts?.at(1) !== newLayout?.at(1)

              // update assigned slots - remove slot assignments for layer updated
              setSlotAssignments(prev => {
                if (!isL0Update && !isL1Update) return prev

                const shouldRemoveKey = key =>
                  (isL0Update && key.startsWith('L0')) ||
                  (isL1Update && key.startsWith('L1'))

                const noMatchingKeysToRemove = !Object.keys(prev).some(shouldRemoveKey)
                if (noMatchingKeysToRemove) return prev

                const nextAssignments = Object.create(Object.getPrototypeOf(prev))
                Object.entries(prev).forEach(([key, value]) => {
                  if (!shouldRemoveKey(key)) nextAssignments[key] = value
                })

                return nextAssignments
              })

              // update the layouts state
              setLayouts(newLayout)
            }}

            onLayerClear={layer => {
              // only op can update
              if (!isOP) return

              // remove all slot assignments if layer cleared
              setSlotAssignments(prev =>
                Object.fromEntries(
                  Object.entries(prev).filter(([k]) => !k.startsWith(`L${layer}`))
                )
              )
            }}
          />
        </TrayTop>

        {/* Media Overlay */}
        <LayoutMediaOverlay
          slotStreams={isOP ? slotStreamsLocal : slotStreamsRemote}
          muted={false} // TODO: make this a button for clients
          onSnap={handleMediaOverlaySnap}
          onRemove={handleMediaRemove}
          isOP={isOP}
        />

        {/* Layout Renders */}
        {handleLayoutRender()}

        {/* Stream Configuration Tray */}
        <TrayBottom theme={theme}>
          {/* Wrapper for Button */}
          <div>
            <div>
              <ViewerIcon style={{ height: 12, marginRight: 4, fill: theme._p_red }}/>
              <span>{Number(viewerCount).toLocaleString()}</span>
            </div>

            {isOP && <div style={{ height: '30px', width: 1, margin: 'auto 0', backgroundColor: theme.ashBay }}/>}
            
            {isOP && (
              <Button
                backgroundColor={'rgba(0,0,0,0)'}
                borderStyle={'none'}
                height={'42px'}
                width={'42px'}
                borderRadius={0}
                margin={0}
                padding={0}
                contents={
                  isPublishing ?
                    <CloseIcon  style={{ height: 15, width: 15, fill: 'white', transform: 'rotate(-45deg)' }}/> :
                    <GoLiveIcon style={{ height: 15, width: 15, fill: 'white', transform: 'rotate(-45deg)' }}/>
                }
                tooltipContents={isPublishing ? 'End Live' : 'Go Live'}
                onClick={isPublishing ? endLive : goLive}
                sx={{ margin: 0, padding: 3 }}
              />
            )}

            {isOP && <div style={{ height: '30px', width: 1, margin: 'auto 0', backgroundColor: theme.ashBay }}/>}

            {isOP && <div>{elapsed}</div>}
          </div>
        </TrayBottom>
      </Wrap>
    )
  }

  return (<>
    <Form
      sx={{
        height: '100%',
        width: '100%',
        borderStyle: 'none',
        backgroundColor: theme.atmosphericBay,
        padding: 0
      }}
    >
      <ContentContainer backgroundColor={theme.deepSpaceBay}>
        { renderStreamsTab({isOpen: true}) }
      </ContentContainer>
    </Form>
  </>)
}

CardStages.displayName = 'Card Stages'
CardStages.propTypes = {
  // Misc. Callbacks
  loadMoreMessagesCallback: PropTypes.func,
  cardExpandedCallback: PropTypes.func,

  // Card State
  cardData: PropTypes.object,
  chatData: PropTypes.object,
  isCardExpanded: PropTypes.bool,
  messages: PropTypes.arrayOf(PropTypes.object),
  
  userDocs: PropTypes.arrayOf(PropTypes.object),
  connectedUuids: PropTypes.arrayOf(PropTypes.string),
  streamIsLive: PropTypes.bool,
  streamViewerUuids: PropTypes.arrayOf(PropTypes.string),
  onLiveStatusChange: PropTypes.func,

  // Message Processing
  message: PropTypes.string,
  setMessage: PropTypes.func,
  sendMessage: PropTypes.func,

  // Misc. additional process on scroll event
  onRowRenderer: PropTypes.func
}
CardStages.defaultProps = {
  loadMoreMessagesCallback: () => {},
  cardExpandedCallback: () => {},

  cardData: {},

  userDocs: [],
  connectedUuids: [],
  streamIsLive: false,
  streamViewerUuids: [],
  onLiveStatusChange: () => {},

  isCardExpanded: false,

  message: '',
  setMessage: () => {},
  sendMessage: () => {},

  onRowRenderer: () => {},
}
