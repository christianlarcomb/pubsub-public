// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useState, useContext, useMemo, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import 'react-virtualized/styles.css'
import { useSendStreams, useReceiveStreams } from '../../state_management/hooks/useStreamSync.js'
import { useSendLayout, useReceiveLayout } from '../../state_management/hooks/useLayoutSync.js'

import Form           from './form.component.jsx'
import AudioSelector  from './audio-selector.component.jsx'
import LayoutSelector, {
  DEFAULT_STREAM_LAYOUT,
  L0L0,
  L0L1,
  L0L2,
  L0L3,
  L0L4,
  L0L5,
  L1L0,
  L1L1,
  L1LX
} from './layout_selector.component.jsx'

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
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'
import { useStreamStudioSessionOptional } from './stream-studio-session.context.jsx'

const LAYOUT_SLOT_COUNTS = {
  L0L0: 1,
  L0L1: 2,
  L0L2: 3,
  L0L3: 4,
  L0L4: 3,
  L0L5: 3,
  L1L0: 4,
  L1L1: 4,
  L1LX: 0
}

const STREAM_LAYOUT_COMPONENTS = {
  [L0L0.name]: L0L0,
  [L0L1.name]: L0L1,
  [L0L2.name]: L0L2,
  [L0L3.name]: L0L3,
  [L0L4.name]: L0L4,
  [L0L5.name]: L0L5,
  [L1L0.name]: L1L0,
  [L1L1.name]: L1L1,
  [L1LX.name]: L1LX
}

const getLayoutSlotIds = (layoutName) =>
  Array.from(
    { length: LAYOUT_SLOT_COUNTS[layoutName] || 0 },
    (_, i) => `${layoutName}S${i}`
  )

const remapLayerAssignments = (assignments, layerPrefix, nextLayoutName) => {
  const carriedAssignments = Object.entries(assignments)
    .filter(([key]) => key.startsWith(layerPrefix))
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, assignment]) => assignment)

  const nextSlots = getLayoutSlotIds(nextLayoutName)
  return Object.fromEntries(
    carriedAssignments
      .slice(0, nextSlots.length)
      .map((assignment, i) => [nextSlots[i], assignment])
  )
}

const ContentContainer = styled.div`
  height: 100%;
  position: relative;
`

const Wrap = styled.div`
  position: relative;
  height: 100%;
  background: ${p => p.theme.deepSpaceBay};
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    background: transparent;
  }
`

const StageFrame = styled.div`
  position: relative;
  overflow: hidden;
  background: ${p => p.theme.deepSpaceBay};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    background: transparent;
  }
`

const audioSlotKey = (i) => `A${i}`
const getNextAudioSlot = (assignments = {}) => {
  let i = 0
  while (assignments[audioSlotKey(i)]) i += 1
  return audioSlotKey(i)
}

const clampVolume = value => Math.max(0, Math.min(1, Number(value) || 0))

const AudioStream = ({ stream, muted = false, volume = 1 }) => {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (el.srcObject !== stream) el.srcObject = stream || null
    el.play?.().catch(() => {})
    return () => { if (ref.current) ref.current.srcObject = null }
  }, [stream])

  useEffect(() => {
    if (ref.current) ref.current.volume = clampVolume(volume)
  }, [volume])

  return <audio ref={ref} autoPlay muted={muted} style={{ display: 'none' }}/>
}
AudioStream.propTypes = { stream: PropTypes.any, muted: PropTypes.bool, volume: PropTypes.number }

const AudioPlayers = ({ streams = {}, muted = false, masterVolume = 1, trackVolumes = {} }) => (
  <>
    {Object.entries(streams)
      .filter(([, stream]) => !!stream)
      .map(([tag, stream]) => (
        <AudioStream
          key={tag}
          stream={stream}
          muted={muted}
          volume={clampVolume(masterVolume) * clampVolume(trackVolumes[tag] ?? 1)}
        />
      ))}
  </>
)
AudioPlayers.propTypes = {
  streams: PropTypes.object,
  muted: PropTypes.bool,
  masterVolume: PropTypes.number,
  trackVolumes: PropTypes.object
}

// ---

export default
function ContentStages (props) {
  const theme = useContext(ThemeContext)

  const { userState } = useUserReduxState()

  const renderStreamsTab = ({isOpen}) => {
    const [availLayouts, setAvailLayouts] = useState(STREAM_LAYOUT_COMPONENTS)
    const [layouts, setLayouts] = useState(DEFAULT_STREAM_LAYOUT)
    const [slotAssignments, setSlotAssignments] = useState({}) // { [tag]: InputDeviceInfo }
    const [localAudioAssignments, setLocalAudioAssignments] = useState({}) // { A0: InputDeviceInfo }
    const [localAudioMasterVolume, setLocalAudioMasterVolume] = useState(1)
    const [localAudioTrackVolumes, setLocalAudioTrackVolumes] = useState({})
    const overlayRootRef = useRef(null)
    const stageWrapRef = useRef(null)
    const [stageFrameSize, setStageFrameSize] = useState({ width: 400, height: 225 })
    const streamSession = useStreamStudioSessionOptional()
    const reportLiveStatus = streamSession?.reportLiveStatus
    const registerPublisherStudio = streamSession?.registerPublisherStudio
    const audioAssignments = streamSession?.audioAssignments ?? localAudioAssignments
    const setAudioAssignments = streamSession?.setAudioAssignments ?? setLocalAudioAssignments
    const audioMasterVolume = streamSession?.audioMasterVolume ?? localAudioMasterVolume
    const setAudioMasterVolume = streamSession?.setAudioMasterVolume ?? setLocalAudioMasterVolume
    const audioTrackVolumes = streamSession?.audioTrackVolumes ?? localAudioTrackVolumes
    const setAudioTrackVolumes = streamSession?.setAudioTrackVolumes ?? setLocalAudioTrackVolumes

    // am I the origin/publisher?
    const isOP = humanReadableIdConvert(userState?.uuid) === humanReadableIdConvert(props?.contentData?.meta?.poster?.uuid)
    const streamAssignments = useMemo(
      () => ({ ...slotAssignments, ...audioAssignments }),
      [slotAssignments, audioAssignments]
    )
    const localAudioSettings = useMemo(
      () => ({ masterVolume: audioMasterVolume, trackVolumes: audioTrackVolumes }),
      [audioMasterVolume, audioTrackVolumes]
    )

    // // stream management
    const { startPublishing, stopPublishing, isPublishing, slotStreamsLocal, audioSlotStreamsLocal, layoutMap: localLayoutMap } = useSendStreams({
      isOP,
      slotAssignments: streamAssignments,
      audioSettings: localAudioSettings,
      isContentJoined: props?.streamJoined
    })
    // // layout management
    // eslint-disable-next-line no-unused-vars
    const { lastSentAt } = useSendLayout({
      isContentJoined: props?.streamJoined,
      isOP,
      layoutMap: localLayoutMap,
      layouts: [layouts?.at(0), layouts?.at(1)],
      audioSettings: localAudioSettings
    })
    const { remoteLayouts, remoteLayoutMap, remoteAudioSettings } = useReceiveLayout({ isContentJoined: props?.streamJoined, isOP })

    const { slotStreamsRemote, producers } = useReceiveStreams({ isContentJoined: props?.streamJoined, layoutMap: remoteLayoutMap })

    const isLive = isOP ? isPublishing : producers?.length > 0
    const effectiveAudioMasterVolume = isOP
      ? audioMasterVolume
      : remoteAudioSettings?.masterVolume ?? 1
    const effectiveAudioTrackVolumes = isOP
      ? audioTrackVolumes
      : remoteAudioSettings?.trackVolumes || {}
    const masterAudioMeterStreams = useMemo(
      () => slotStreamsLocal?.__audioMix
        ? { __audioMix: slotStreamsLocal.__audioMix }
        : audioSlotStreamsLocal,
      [slotStreamsLocal, audioSlotStreamsLocal]
    )

    useEffect(() => {
      setLayouts(prev => prev?.some(layout => layout === undefined) ? DEFAULT_STREAM_LAYOUT : prev)
    }, [])

    useEffect(() => {
      const node = stageWrapRef.current
      if (!node || typeof ResizeObserver === 'undefined') return undefined

      const resize = () => {
        const rect = node.getBoundingClientRect()
        const maxWidth = rect.width || 0
        const maxHeight = rect.height || 0
        if (!maxWidth || !maxHeight) return

        const widthBoundHeight = maxWidth * 9 / 16
        const next = widthBoundHeight <= maxHeight
          ? { width: maxWidth, height: widthBoundHeight }
          : { width: maxHeight * 16 / 9, height: maxHeight }

        setStageFrameSize(prev =>
          Math.abs(prev.width - next.width) < 0.5 && Math.abs(prev.height - next.height) < 0.5
            ? prev
            : next
        )
      }

      resize()
      const observer = new ResizeObserver(resize)
      observer.observe(node)
      return () => observer.disconnect()
    }, [])

    useEffect(() => {
      reportLiveStatus?.(isLive)
    }, [isLive, reportLiveStatus])

    useEffect(() => {
      return () => { reportLiveStatus?.(false) }
    }, [reportLiveStatus])

    // selection modal -> assign/unassign devices to tags
    const handleSlotSelection = (slot) => {
      // don't bother updating layout if not op
      if (!isOP) return

      // proceed per usual assuming op
      emitModalPushEvent(
        <MediaSlotAssignmentModal
          tag={slot?.tag}
          mode='video'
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
        />,
        false
      )
    }

    const handleAudioSelection = (tag = getNextAudioSlot(audioAssignments)) => {
      if (!isOP) return

      emitModalPushEvent(
        <MediaSlotAssignmentModal
          tag={tag}
          mode='audio'
          onSlotAssignment={({ tag, assignment }) => {
            if (assignment === undefined) {
              setAudioAssignments(prev => {
                const { [tag]: _, ...rest } = prev
                return rest
              })
              return
            }

            setAudioAssignments(prev => ({
              ...Object.fromEntries(
                Object
                  .entries(prev)
                  .filter(([, v]) => !(v?.deviceId === assignment?.deviceId && v?.kind === assignment?.kind))
              ),
              [tag]: assignment
            }))
            setAudioTrackVolumes(prev => ({
              ...prev,
              [tag]: prev[tag] ?? 1
            }))
          }}
          slotAssignments={streamAssignments}
        />,
        false
      )
    }

    const handleSelectedLayoutChange = (newLayout) => {
      // only op can update
      if (!isOP) return

      // determine which layer was updated
      const isL0Update = layouts?.at(0) !== newLayout?.at(0)
      const isL1Update = layouts?.at(1) !== newLayout?.at(1)

      // update assigned slots - remap existing streams onto the new layer layout
      setSlotAssignments(prev => {
        if (!isL0Update && !isL1Update) return prev

        const shouldRemoveKey = key =>
          (isL0Update && key.startsWith('L0')) ||
          (isL1Update && key.startsWith('L1'))

        const noMatchingKeysToRemove = !Object.keys(prev).some(shouldRemoveKey)
        if (noMatchingKeysToRemove) return prev

        const retainedAssignments = Object.fromEntries(
          Object.entries(prev).filter(([key]) => !shouldRemoveKey(key))
        )
        const remappedAssignments = {
          ...(isL0Update ? remapLayerAssignments(prev, 'L0', newLayout?.at(0)) : {}),
          ...(isL1Update ? remapLayerAssignments(prev, 'L1', newLayout?.at(1)) : {})
        }

        return {
          ...retainedAssignments,
          ...remappedAssignments
        }
      })

      // update the layouts state
      setLayouts(newLayout)
    }

    const handleLayerClear = (layer) => {
      // only op can update
      if (!isOP) return

      // remove all slot assignments if layer cleared
      setSlotAssignments(prev =>
        Object.fromEntries(
          Object.entries(prev).filter(([k]) => !k.startsWith(`L${layer}`))
        )
      )
    }

    const renderLayoutConfig = () => (
      <LayoutSelector
        theme={theme}
        isOP={isOP}
        availLayouts={setAvailLayouts}
        selectedLayout={isOP ? layouts : remoteLayouts}
        setSelectedLayout={handleSelectedLayoutChange}
        onLayerClear={handleLayerClear}
        slotAssignments={slotAssignments}
      />
    )

    const renderAudioMixer = () => (
      <AudioSelector
        theme={theme}
        assignments={audioAssignments}
        masterVolume={audioMasterVolume}
        trackVolumes={audioTrackVolumes}
        audioStreams={audioSlotStreamsLocal}
        masterStreams={masterAudioMeterStreams}
        onAdd={() => handleAudioSelection()}
        onRemove={tag => {
          setAudioAssignments(prev => {
            const { [tag]: _, ...rest } = prev
            return rest
          })
          setAudioTrackVolumes(prev => {
            const { [tag]: _, ...rest } = prev
            return rest
          })
        }}
        onMasterVolumeChange={setAudioMasterVolume}
        onTrackVolumeChange={(tag, value) => setAudioTrackVolumes(prev => ({ ...prev, [tag]: value }))}
      />
    )

    // Render the bubbled-up layers from Layout Selector
    const renderLayer0 = () => {
      // determining layout func
      const l0SelectedLayout = isOP ? layouts?.at(0) : remoteLayouts?.at(0)
      const layoutFunc       = availLayouts[l0SelectedLayout]
      // call it
      return layoutFunc?.({ theme: theme, onSlotSelect: handleSlotSelection, slotAssignments, isOP })
    }

    const renderLayer1 = () => {
      // determining layout func
      const l1SelectedLayout = isOP ? layouts?.at(1) : remoteLayouts?.at(1)
      const layoutFunc       = availLayouts[l1SelectedLayout]
      // call it
      return layoutFunc?.({ theme: theme, onSlotSelect: handleSlotSelection, slotAssignments, isOP })
    }

    // Stream Actions
    const goLive  = () => startPublishing()
    const endLive = async () => {
      reportLiveStatus?.(false)
      await stopPublishing()
    }

    const goLiveRef = useRef(goLive)
    const endLiveRef = useRef(endLive)
    goLiveRef.current = goLive
    endLiveRef.current = endLive

    useEffect(() => {
      if (!isOP || !registerPublisherStudio) return undefined
      return registerPublisherStudio({
        goLive: () => { goLiveRef.current() },
        endLive: () => { endLiveRef.current() },
        isPublishing,
        renderLayoutConfig,
        renderAudioMixer
      })
    }, [
      isOP,
      isPublishing,
      registerPublisherStudio,
      layouts,
      remoteLayouts,
      slotAssignments,
      audioAssignments,
      audioMasterVolume,
      audioTrackVolumes,
      audioSlotStreamsLocal,
      masterAudioMeterStreams,
      theme
    ])

    const handleMediaOverlaySnap = (from, to) => {
      setSlotAssignments(prevA => {
        if (!prevA[from] || from === to) return prevA
        const nextA = { ...prevA }
        const moving = nextA[from]
        const displaced = nextA[to]
        nextA[to] = moving
        if (displaced) nextA[from] = displaced
        else delete nextA[from]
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

    const activeSlotStreams = isOP ? slotStreamsLocal : slotStreamsRemote
    const layer0SlotStreams = useMemo(
      () => Object.fromEntries(Object.entries(activeSlotStreams || {}).filter(([tag]) => tag.startsWith('L0'))),
      [activeSlotStreams]
    )
    const layer1SlotStreams = useMemo(
      () => Object.fromEntries(Object.entries(activeSlotStreams || {}).filter(([tag]) => tag.startsWith('L1'))),
      [activeSlotStreams]
    )
    const audioSlotStreams = useMemo(
      () => Object.fromEntries(
        Object
          .entries(activeSlotStreams || {})
          .filter(([tag]) => tag.startsWith('A') || tag === '__audioMix')
      ),
      [activeSlotStreams]
    )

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
            pointerEvents: 'none',
            zIndex: 2
          }}>
            {renderLayer0()}
          </div>
          <LayoutMediaOverlay
            slotStreams={layer0SlotStreams}
            rootRef={overlayRootRef}
            muted={false} // TODO: make this a button for clients
            onSnap={handleMediaOverlaySnap}
            onRemove={handleMediaRemove}
            isOP={isOP}
            zIndex={3}
          />
          <div style={{
            position: 'absolute',
            height: '100%',
            width: '100%',
            pointerEvents: 'none',
            zIndex: 4
          }}>
            {renderLayer1()}
          </div>
          <LayoutMediaOverlay
            slotStreams={layer1SlotStreams}
            rootRef={overlayRootRef}
            muted={false} // TODO: make this a button for clients
            onSnap={handleMediaOverlaySnap}
            onRemove={handleMediaRemove}
            isOP={isOP}
            zIndex={5}
          />
          <AudioPlayers
            streams={audioSlotStreams}
            muted={isOP}
            masterVolume={effectiveAudioMasterVolume}
            trackVolumes={effectiveAudioTrackVolumes}
          />
        </div>
      )

      if (isOP) { return layoutRender }
      if (isLive) { return layoutRender } else { return messageRender }
    }


    // make sure on unmount that streaming ends
    useEffect(() => { return () => { endLive() } }, [])

    if (!isOpen) return null
    return (
      <Wrap ref={stageWrapRef}>
        <StageFrame
          ref={overlayRootRef}
          theme={theme}
          style={{
            width: stageFrameSize.width,
            height: stageFrameSize.height
          }}
        >
          {/* Layout Renders */}
          {handleLayoutRender()}
        </StageFrame>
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

ContentStages.displayName = 'Content Stages'
ContentStages.propTypes = {
  // Misc. Callbacks
  loadMoreMessagesCallback: PropTypes.func,
  contentExpandedCallback: PropTypes.func,

  // Content State
  contentData: PropTypes.object,
  chatData: PropTypes.object,
  isContentExpanded: PropTypes.bool,
  messages: PropTypes.arrayOf(PropTypes.object),

  userDocs: PropTypes.arrayOf(PropTypes.object),
  connectedUuids: PropTypes.arrayOf(PropTypes.string),
  streamJoined: PropTypes.bool,

  // Message Processing
  message: PropTypes.string,
  setMessage: PropTypes.func,
  sendMessage: PropTypes.func,

  // Misc. additional process on scroll event
  onRowRenderer: PropTypes.func
}
ContentStages.defaultProps = {
  loadMoreMessagesCallback: () => {},
  contentExpandedCallback: () => {},

  contentData: {},

  userDocs: [],
  connectedUuids: [],
  streamJoined: false,

  isContentExpanded: false,

  message: '',
  setMessage: () => {},
  sendMessage: () => {},

  onRowRenderer: () => {},
}
