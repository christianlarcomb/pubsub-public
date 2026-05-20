// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useState, useContext } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

import { MISC_COLORS } from '../constants/themes.constants.js'
import { SESSION_SOCKET } from '../state_management/managers/SocketStateManager'
import DotImageSelector from '../components/core-components/dot-image-selector.component'
import Form from '../components/core-components/form.component'
import Button from '../components/core-components/button.component'
import { emitModalPopEvent, emitNotificationEvent } from '../components/event-components'
import ShieldSVG from '../assets/svgs/shield-solid.svg?react'
const SequesterModalContainer = styled.div`
  padding: 15px;
  color: ${props => props?.theme?.textino};
  max-width: 360px;
  position: relative;

  -webkit-user-select: none; /* Safari */
  -moz-user-select: none; /* Firefox */
  -ms-user-select: none; /* IE/Edge */
  user-select: none;

  ${props => props.sx};
`

export default
function SequesterModal ({ _id, context }){
  const theme = useContext(ThemeContext)

  const [contentDoc, setContentDoc] = useState()

  const [primarySelections, setPrimarySelections] = useState([])
  const [secondarySelections, setSecondarySelections] = useState([])

  // Fetch user/content document immediately for further review
  useEffect(() => {
    const SES_REQ_BODY = {
      query: { _id },
      modes: { arrayFlatten: false } // preventing document obj/arr flattening
    }
    SESSION_SOCKET?.emit(`query#${context}`, SES_REQ_BODY, (contentDoc) => setContentDoc(contentDoc))
  }, [])

  const renderUserSelections = () => (<>
    <div style={{ fontSize: 14, opacity: 0.8 }}>User Uploaded Avatars</div>

    <DotImageSelector
      images={contentDoc?.media?.avatar?.map(obj => obj.cdnPath)}
      modes={{
        upload: false,
        multi: true,
        unselect: true
      }}
      stateMirror={setPrimarySelections}
      imgLimit={50}
      hideDefaults={true}
    />

    <div style={{ height: 5 }}/>

    <div style={{ fontSize: 14, opacity: 0.8 }}>User Uploaded Banners</div>

    <DotImageSelector
      images={contentDoc?.media?.banner?.map(obj => obj.cdnPath)}
      modes={{
        upload: false,
        multi: true,
        unselect: true
      }}
      stateMirror={setSecondarySelections}
      imgLimit={50}
      hideDefaults={true}
    />

    <div style={{ height: 5 }}/>
  </>)

  const renderContentSelections = () => (<>
    <div style={{ fontSize: 14, opacity: 0.8 }}>User Uploaded Content Image</div>

    <DotImageSelector
      images={[contentDoc?.content?.media?.icon?.cdnPath].filter(Boolean)}
      modes={{ multi: true, unselect: true }}
      stateMirror={setPrimarySelections}
    />

    <div style={{ height: 5 }}/>
  </>)

  const handleContentSequester = async () => {
    const SUS_REQ_BODY = {
      _id,
      cdnPaths: [...primarySelections, ...secondarySelections]
    }
    SESSION_SOCKET.emit(`sequester#${context}`, SUS_REQ_BODY, ({ success, message }) => {
      if (success) {
        // Client updates post submission
        emitNotificationEvent('Submitted', `Initiating sequester process for ${context} with _id:${_id}.`, <ShieldSVG/>, theme._p_green)
        setTimeout(() => emitNotificationEvent('Thank you.', `Sorry you had to deal with that... If you need someone to talk to please let one of our team members know. We are here for you.`, <ShieldSVG/>, theme._p_blue), 5000)
        emitModalPopEvent()
      } else {
        emitNotificationEvent('Error', message, <ShieldSVG/>, theme._p_red)
      }

    })
  }

  return (
    <SequesterModalContainer>
      <h1 style={{ fontSize: 16, margin: '3px 0' }}>Sequester {context.charAt(0).toUpperCase() + context.slice(1)} &#40;_id:{_id}&#41;</h1>

      <Form sx={{
        minHeight: 50,
        padding: 0,
        borderColor: MISC_COLORS.disclaimer.borderColor,
        borderWidth: 1,
        backgroundColor: `${MISC_COLORS.disclaimer.backgroundColor} !important`,
        color: '#ffffff',
        fontSize: '14px',
        borderRadius: '12px',
        margin: '15px 0',
        justifyContent: 'center',
        alignItems: 'center'
      }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1fr',
            alignItems: 'center',
            justifyContent: 'center',
            justifyItems: 'center',
            width: 'auto',
            padding: 10,
            gap: '8px'
          }}
        >
          <div style={{ fontWeight: 700, margin: '0 6px' }}>Objective</div>
          <div style={{ marginRight: 'auto' }}>Select content you suspect involves child sexual abuse.</div>
        </div>
      </Form>

      <div style={{ height: 5 }}/>

      { context === 'user' ? renderUserSelections() : renderContentSelections()}

      <div style={{ height: 5 }}/>

      <Button
        text={`Sequester (${primarySelections.length + secondarySelections.length}) Images + Suspend User and Content`}
        onClick={async () => {
          // preventing poor user input
          const selectionCount = primarySelections.length + secondarySelections.length
          if (selectionCount === 0) {
            emitNotificationEvent('Error', `Please select at least 1 image to sequester.`, <ShieldSVG/>, theme._p_red)
            return
          }

          // reporting back api status
          await handleContentSequester()
        }}
      />

    </SequesterModalContainer>
  )
}

SequesterModal.propTypes = {
  statusCallback: PropTypes.func,
  context: PropTypes.string,
  _id: PropTypes.string,
  sx: PropTypes.object
}
SequesterModal.defaultProps = {
  statusCallback: () => {},
  context: 'content',
  sx: {}
}
