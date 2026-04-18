// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect } from 'react'
import PropTypes from 'prop-types'

import { useMedia } from '../state_management/contexts/MediaContextProvider.js'

import Button from '../components/core-components/button.component.jsx'
import styled, { ThemeContext } from 'styled-components'

import InputIcon from '../assets/svgs/mic.svg?react'
import OutputIcon from '../assets/svgs/headphones.svg?react'
import VideoIcon from '../assets/svgs/video.svg?react'
import ScreenShareIcon from '../assets/svgs/computer.svg?react'
import ErrorIcon from '../assets/svgs/error.notify.svg?react'
import { emitNotificationEvent, emitModalPopAllEvent } from '../components/event-components/index.jsx'

const StyledIcon = styled.svg`
  height: 22px;
  width: 22px;
  fill: white;
  margin-bottom: 4px;
`

const InputIconStyled    = styled(StyledIcon).attrs({ as: InputIcon })``
const OutputIconStyled   = styled(StyledIcon).attrs({ as: OutputIcon })``
const VideoIconStyled    = styled(StyledIcon).attrs({ as: VideoIcon })``
const ScreenShareIconIconStyled = styled(StyledIcon).attrs({ as: ScreenShareIcon })``

const Container = styled.div`
  height: auto;
  width: 300px;

  padding: 10px;

  & > div > div:nth-child(2) {
    display: flex;
    gap: 10px;
  }
`

export default
function MediaSlotAssignmentModal (props)
{
  const theme = useContext(ThemeContext)

  const {
    ready,
    available,         // { audioInputs[], audioOutputs[], videoInputs[] }
    requestPermissions // perms/devices
  } = useMedia()

  // Make sure permissions are granted before continuing
  useEffect(() => {
    if (ready) return

    const ask = async () => {
      await requestPermissions({ audio: true, video: true })

      if (!ready) {
        emitNotificationEvent('Error: Media Permissions Not Granted',<>
          <div>
            <div>&#9888;&#65039; Unable to access your camera and microphone</div>
            <div>To fix this, grant permissions in your browser:</div>
            <ol>
              <li>Click the lock &#128274; icon in the address bar</li>
              <li>Open &quot;site settings&quot;</li>
              <li>Set Camera and Microphone to &quot;Allow&quot;</li>
              <li>Reload this page</li>
            </ol>
          </div>
        </>, <ErrorIcon/>, theme._p_red)
        emitModalPopAllEvent()
      }
    }
    
    ask()
  }, [ready, requestPermissions])

  const ButtonStyledOverride = ({sx=''}) => (`
    & > button {
      height: 90px !important;
      width: 90px !important;
      border-radius: 0px !important;
      font-size: 10px;
      color: ${theme.textino};
      ${sx}
    }
  `)

  const renderOptions = () => {
    const isTrackAlreadyAssigned = (track) =>
      Object
        .values(props?.slotAssignments || {})
        .some(value => value?.deviceId === track?.deviceId)

    return (<>
      <div style={{ margin: '8px 0' }}>Slot Assignment {props?.tag}</div>

      <div style={{ width: '100%', height: 1, margin: '14px 0 6px', backgroundColor: theme.textino+'10' }}/>

      {/* AUDIO IN */}
      <div style={{ marginTop: '8px' }}>
        <div>Audio Inputs</div>
        <div>
          {
            available?.audioInputs?.map((track, i) => (
              <Button
                key={`avail-aud_inp-track=${i}`}
                contents={<>
                  <div>
                    <InputIconStyled/>
                    <div>{track?.label}</div>
                  </div>
                </>}
                sx={ButtonStyledOverride({ sx: `border-color: ${isTrackAlreadyAssigned(track) && theme._p_green}` })}
                onClick={() => { props?.onSlotAssignment({ tag: props?.tag, assignment: track }); emitModalPopAllEvent() }}
              />
            ))
          }
        </div>
      </div>

      {/* AUDIO OUT */}
      <div style={{ marginTop: '8px' }}>
        <div>Audio Outputs</div>
        <div>
          {
            available?.audioOutputs?.map((track, i) => (
              <Button
                key={`avail-aud_out-track=${i}`}
                contents={<>
                  <div>
                    <OutputIconStyled/>
                    <div>{track?.label}</div>
                  </div>
                </>}
                sx={ButtonStyledOverride({ sx: `border-color: ${isTrackAlreadyAssigned(track) && theme._p_green}` })}
                onClick={() => { props?.onSlotAssignment({ tag: props?.tag, assignment: track }); emitModalPopAllEvent() }}
              />
            ))
          }
        </div>
      </div>

      {/* VIDEO */}
      <div style={{ marginTop: '8px' }}>
        <div>Video Inputs</div>
        <div>
          {
            available?.videoInputs?.map((track, i) => (
              <Button
                key={`avail-vid_inp-track=${i}`}
                contents={<>
                  <div>
                    <VideoIconStyled/>
                    <div>{track?.label}</div>
                  </div>
                </>}
                sx={ButtonStyledOverride({ sx: `border-color: ${isTrackAlreadyAssigned(track) && theme._p_green}` })}
                onClick={() => { props?.onSlotAssignment({ tag: props?.tag, assignment: track }); emitModalPopAllEvent() }}
              />
            ))
          }
        </div>
      </div>

      {/* DISPLAY */}
      <div style={{ marginTop: '8px' }}>
        <div>Screenshare</div>
        <div>
          <Button
            key={`avail-display-track=0`}
            contents={<>
              <div>
                <ScreenShareIconIconStyled/>
                <div>Diplay</div>
              </div>
            </>}
            sx={ButtonStyledOverride({ sx: `border-color: ${isTrackAlreadyAssigned(props?.slotAssignments[props?.tag]) && theme._p_green}` })}
            onClick={() => { props?.onSlotAssignment({ tag: props?.tag, assignment: { kind: 'display', label: 'Screenshare: Display 0' } }); emitModalPopAllEvent() }}
          />
        </div>
      </div>
    </>)
  }

  const renderWaiting = () => {
    return (<div style={{ margin: 8 }}>
      Waiting for media permissions...
    </div>)
  }

  return (
    <Container>
      { ready ? renderOptions() : renderWaiting() }
    </Container>
  )
}

MediaSlotAssignmentModal.propTypes = {
  slotAssignments: PropTypes.object,
  onSlotAssignment: PropTypes.func,
  tag: PropTypes.string,
  sx: PropTypes.object
}
MediaSlotAssignmentModal.defaultProps = {
  slotAssignments: {},
  onSlotAssignment: () => {},
  tag: undefined,
  sx: {}
}
