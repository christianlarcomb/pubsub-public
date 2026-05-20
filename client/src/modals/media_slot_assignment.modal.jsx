// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect } from 'react'
import PropTypes from 'prop-types'

import { useMedia } from '../state_management/contexts/MediaContextProvider.js'

import styled, { ThemeContext } from 'styled-components'

import InputIcon from '../assets/svgs/mic.svg?react'
import VideoIcon from '../assets/svgs/video.svg?react'
import ErrorIcon from '../assets/svgs/error.notify.svg?react'
import XSVG from '../assets/svgs/x.svg?react'
import { emitNotificationEvent, emitModalPopEvent, emitModalPopAllEvent } from '../components/event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../constants/viewport.constants.js'

const MAX_VIDEO_STREAMS = 3
const MAX_AUDIO_STREAMS = 3
const MEDIA_ASSIGNMENT_MOBILE_NAV_HEIGHT_PX = 66
const MEDIA_ASSIGNMENT_DESKTOP_NAV_HEIGHT_PX = 58

const StyledIcon = styled.svg`
  height: 18px;
  width: 18px;
  fill: currentColor;
  flex: 0 0 auto;
`

const InputIconStyled    = styled(StyledIcon).attrs({ as: InputIcon })``
const VideoIconStyled    = styled(StyledIcon).attrs({ as: VideoIcon })``

const Container = styled.div`
  display: flex;
  position: relative;
  flex-direction: column;
  width: min(460px, calc(100vw - 40px));
  max-height: min(74vh, 560px);
  overflow: hidden;
  background-color: ${props => props.theme?.liteSpaceBay};
  color: ${props => props.theme?.textino};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 100%;
    min-height: 0;
    max-height: 100%;
    width: 100vw;
    background: #000;
  }
`

const AssignmentModalNavBar = styled.div`
  height: ${MEDIA_ASSIGNMENT_DESKTOP_NAV_HEIGHT_PX}px;
  min-height: ${MEDIA_ASSIGNMENT_DESKTOP_NAV_HEIGHT_PX}px;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  box-sizing: border-box;
  color: ${props => props.theme?.textino};
  background-color: transparent;
  z-index: 2;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: ${MEDIA_ASSIGNMENT_MOBILE_NAV_HEIGHT_PX}px;
    min-height: ${MEDIA_ASSIGNMENT_MOBILE_NAV_HEIGHT_PX}px;
    gap: 5px;
    padding: 8px;
    pointer-events: none;
  }
`

const AssignmentModalTitlePill = styled.div`
  width: auto;
  max-width: 100%;
  min-width: 0;
  flex: 0 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 42px;
  padding: 0 18px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  background: rgba(8, 8, 8, 0.72);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
  box-sizing: border-box;
  font-size: 15px;
  font-weight: 420;
  line-height: 1.1;
  pointer-events: auto;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 50px;
    padding: 0 18px;
    background: #000;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
`

const AssignmentModalCloseButton = styled.button`
  height: 42px;
  width: 42px;
  flex: 0 0 42px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 100%;
  background: rgba(8, 8, 8, 0.72);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
  color: inherit;
  cursor: pointer;
  padding: 0;
  margin-left: auto;
  pointer-events: auto;

  svg {
    height: 14px;
    width: 14px;
    fill: currentColor;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    height: 50px;
    width: 50px;
    flex-basis: 50px;
    background: #000;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
`

const Body = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 4px 16px 16px;
  box-sizing: border-box;
  -webkit-overflow-scrolling: touch;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding: 0 20px 20px;
  }
`

const Section = styled.section`
  padding: 12px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: ${props => props.theme?.deepSpaceBay};
  box-sizing: border-box;

  & + & {
    margin-top: 12px;
  }
`

const SectionHeader = styled.div`
  display: flex;
  margin-bottom: 10px;
  font-size: 11px;
  font-weight: 650;
  color: ${props => props.theme?.textino};
  text-transform: uppercase;
  letter-spacing: 0.08em;
  opacity: 0.55;
`

const CapacityHint = styled.div`
  margin: -2px 2px 12px;
  color: ${props => props.theme?.textino};
  font-size: 11px;
  font-weight: 560;
  letter-spacing: 0.02em;
  opacity: 0.44;
`

const DeviceGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(138px, 1fr));
  gap: 8px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    grid-template-columns: 1fr;
  }
`

const DeviceCard = styled.button`
  min-height: 82px;
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  box-sizing: border-box;
  border-radius: 14px;
  border: 1px solid ${props =>
    props.$assigned
      ? props.theme?._p_green
      : props.$limitReached
        ? props.theme?._p_red
        : 'rgba(255, 255, 255, 0.1)'};
  background:
    radial-gradient(circle at 15% 0%, rgba(255, 255, 255, 0.055), transparent 45%),
    rgba(0, 0, 0, 0.2);
  color: ${props => props.theme?.textino};
  text-align: left;
  cursor: ${props => props.disabled ? 'not-allowed' : 'pointer'};
  opacity: ${props => props.disabled ? 0.42 : 1};
  transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease;

  &:hover {
    background-color: ${props => props.disabled ? 'rgba(0, 0, 0, 0.2)' : 'rgba(255, 255, 255, 0.06)'};
    transform: ${props => props.disabled ? 'none' : 'translateY(-1px)'};
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    min-height: 74px;
  }
`

const DeviceText = styled.div`
  min-width: 0;
  flex: 1 1 auto;
`

const DeviceName = styled.div`
  font-size: 13px;
  font-weight: 540;
  line-height: 1.25;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
`

const DeviceStatus = styled.div`
  margin-top: 7px;
  font-size: 10px;
  line-height: 1.1;
  opacity: 0.52;
`

const EmptyState = styled.div`
  padding: 18px;
  border-radius: 14px;
  border: 1px dashed rgba(255, 255, 255, 0.14);
  color: ${props => props.theme?.textino};
  opacity: 0.48;
  font-size: 13px;
  line-height: 1.35;
  text-align: center;
`

const WaitingState = styled.div`
  padding: 22px 18px;
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background-color: ${props => props.theme?.deepSpaceBay};
  color: ${props => props.theme?.textino};
  font-size: 13px;
  line-height: 1.4;
  opacity: 0.72;
`

export default
function MediaSlotAssignmentModal (props)
{
  const theme = useContext(ThemeContext)
  const mode = props?.mode || 'all'
  const isAudioMode = mode === 'audio'
  const isVideoMode = mode === 'video'

  const {
    ready,
    perms,
    available,         // { audioInputs[], videoInputs[] }
    requestPermissions // perms/devices
  } = useMedia()
  const permissionsReady = isAudioMode
    ? perms?.hasMicrophonePerms === 'granted'
    : isVideoMode
      ? perms?.hasCameraPerms === 'granted'
      : ready
  const canRenderOptions = isVideoMode || permissionsReady

  // Make sure permissions are granted before continuing
  useEffect(() => {
    if (permissionsReady) return

    const ask = async () => {
      await requestPermissions({
        audio: !isVideoMode,
        video: !isAudioMode
      })

      const requestedPermissionNames = [
        !isVideoMode && 'microphone',
        !isAudioMode && 'camera'
      ].filter(Boolean)
      const permissionStates = await Promise.all(
        requestedPermissionNames.map(async name => {
          try { return (await navigator?.permissions?.query?.({ name }))?.state } catch { return undefined }
        })
      )

      if (permissionStates.includes('denied')) {
        emitNotificationEvent('Error: Media Permissions Not Granted',<>
          <div>
            <div>&#9888;&#65039; Unable to access the requested media devices</div>
            <div>To fix this, grant permissions in your browser:</div>
            <ol>
              <li>Click the lock &#128274; icon in the address bar</li>
              <li>Open &quot;site settings&quot;</li>
              <li>Set Camera and Microphone to &quot;Allow&quot;</li>
              <li>Reload this page</li>
            </ol>
          </div>
        </>, <ErrorIcon/>, theme._p_red)
      }
    }
    
    ask()
  }, [permissionsReady, requestPermissions, isAudioMode, isVideoMode])

  const assignmentTitle = isAudioMode
    ? 'Input Audio Assignment'
    : isVideoMode
      ? 'Input Video Assignment'
      : 'Media Assignment'

  const renderOptions = () => {
    const isTrackAlreadyAssigned = (track) =>
      Object
        .values(props?.slotAssignments || {})
        .some(value => value?.deviceId === track?.deviceId && value?.kind === track?.kind)

    const isKindLimitReached = (track) => {
      const kind = (track?.kind || '').toLowerCase()
      const values = Object
        .entries(props?.slotAssignments || {})
        .filter(([slotId]) => slotId !== props?.tag)
        .map(([, value]) => value)

      if (/audio(?!out)/.test(kind)) {
        return values.filter(value => /audio(?!out)/.test((value?.kind || '').toLowerCase())).length >= MAX_AUDIO_STREAMS
      }
      if (/video|cam/.test(kind)) {
        return values.filter(value => /video|cam/.test((value?.kind || '').toLowerCase())).length >= MAX_VIDEO_STREAMS
      }
      return false
    }

    const isDeviceSelectable = (track) =>
      track?.kind !== 'none' &&
      track?.deviceId !== 'NO_DEVICES' &&
      track?.deviceId !== 'PERMS_NEEDED'

    const getTrackLimit = (track) => /audio(?!out)/.test((track?.kind || '').toLowerCase())
      ? MAX_AUDIO_STREAMS
      : MAX_VIDEO_STREAMS

    const assignTrack = (track) => {
      if (!isDeviceSelectable(track)) return
      if (isKindLimitReached(track)) {
        const isAudioTrack = /audio(?!out)/.test((track?.kind || '').toLowerCase())
        const mediaKind = isAudioTrack ? 'audio' : 'video'
        emitNotificationEvent(
          `Error: Cannot Exceed ${getTrackLimit(track)} ${mediaKind[0].toUpperCase() + mediaKind.slice(1)} Streams`,
          <div>You can assign up to {getTrackLimit(track)} {mediaKind} streams at a time.</div>,
          <ErrorIcon/>,
          theme._p_red
        )
        return
      }
      props?.onSlotAssignment({ tag: props?.tag, assignment: track })
      emitModalPopAllEvent()
    }

    const renderDeviceCard = (track, i, Icon, keyPrefix) => {
      const assigned = isTrackAlreadyAssigned(track)
      const limitReached = isKindLimitReached(track)
      const selectable = isDeviceSelectable(track)
      const status = !selectable
        ? 'Unavailable'
        : assigned
          ? 'Assigned'
          : limitReached
            ? `${getTrackLimit(track)} stream limit reached`
            : 'Available'

      return (
        <DeviceCard
          key={`${keyPrefix}-${track?.deviceId || i}`}
          type='button'
          theme={theme}
          $assigned={assigned}
          $limitReached={limitReached}
          disabled={!selectable}
          aria-label={`Assign ${track?.label || 'media device'}`}
          onClick={() => assignTrack(track)}
        >
          <Icon/>
          <DeviceText>
            <DeviceName>{track?.label || 'Unnamed device'}</DeviceName>
            <DeviceStatus>{status}</DeviceStatus>
          </DeviceText>
        </DeviceCard>
      )
    }

    const renderDeviceSection = ({ title, tracks = [], Icon, keyPrefix }) => (
      <Section theme={theme}>
        <SectionHeader theme={theme}>
          <span>{title}</span>
        </SectionHeader>
        {tracks.length ? (
          <DeviceGrid>
            {tracks.map((track, i) => renderDeviceCard(track, i, Icon, keyPrefix))}
          </DeviceGrid>
        ) : (
          <EmptyState theme={theme}>No {title.toLowerCase()} found.</EmptyState>
        )}
      </Section>
    )

    return (<>
      <CapacityHint theme={theme}>
        Up to {isAudioMode ? MAX_AUDIO_STREAMS : MAX_VIDEO_STREAMS} {isAudioMode ? 'audio' : 'video'} inputs can be active at once.
      </CapacityHint>

      {!isVideoMode && renderDeviceSection({
        title: 'Select audio input',
        tracks: available?.audioInputs || [],
        Icon: InputIconStyled,
        keyPrefix: 'avail-aud_inp-track'
      })}

      {!isAudioMode && renderDeviceSection({
        title: 'Select video input',
        tracks: available?.videoInputs || [],
        Icon: VideoIconStyled,
        keyPrefix: 'avail-vid_inp-track'
      })}
    </>)
  }

  const renderWaiting = () => {
    return (
      <WaitingState theme={theme}>
        Waiting for media permissions...
      </WaitingState>
    )
  }

  return (
    <Container theme={theme}>
      <AssignmentModalNavBar theme={theme}>
        <AssignmentModalTitlePill>
          <span>{assignmentTitle}</span>
        </AssignmentModalTitlePill>
        <AssignmentModalCloseButton
          type='button'
          onClick={() => emitModalPopEvent()}
          aria-label='Close media assignment modal'
        >
          <XSVG/>
        </AssignmentModalCloseButton>
      </AssignmentModalNavBar>
      <Body>
        { canRenderOptions ? renderOptions() : renderWaiting() }
      </Body>
    </Container>
  )
}

MediaSlotAssignmentModal.propTypes = {
  slotAssignments: PropTypes.object,
  onSlotAssignment: PropTypes.func,
  tag: PropTypes.string,
  mode: PropTypes.oneOf(['all', 'audio', 'video']),
  sx: PropTypes.object
}
MediaSlotAssignmentModal.defaultProps = {
  slotAssignments: {},
  onSlotAssignment: () => {},
  tag: undefined,
  mode: 'all',
  sx: {}
}

MediaSlotAssignmentModal.modalConfig = {
  mobileFullscreen: true,
  mobileTransparentChrome: true
}
