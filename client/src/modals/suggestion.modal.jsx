// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import Field from '../components/core-components/field.component.jsx'
import Button from '../components/core-components/button.component.jsx'

import { SESSION_SOCKET } from '../state_management/managers/SocketStateManager.js'
import { emitNotificationEvent, emitModalPopAllEvent } from '../components/event-components/index.jsx'

export default
function SuggestionModal ({
  statusCallback
})
{
  const theme = useContext(ThemeContext)

  const [text, setText] = useState('')

  return (
    <div style={{
      padding: 15,
      color: theme.textino,
      maxWidth: 325
    }}>
      <h1 style={{ fontSize: 16, margin: '3px 0' }}>Suggestion</h1>
      <div style={{ height: 5 }}/>
      <div style={{ lineHeight: 1.1, opacity: 0.5, fontSize: 14 }}>
        Let us know your thoughts! We are open to new ideas and approaches to make this place better for everyone involved.
      </div>
      <Field
        initText={'Suggestion details'}
        maxCharCount={125}
        stateMirror={setText}
        sx={{ margin: '15px 0' }}
      />
      <Button
        onClick={() => {
          const REQ = { suggestion: text }
          SESSION_SOCKET.emit('suggestion', REQ, (res) => {
            // Parse Status
            const { success } = res
            emitNotificationEvent(success ? 'Received' : 'Error', success ? 'Suggestion was recieved and will be reviewed shortly - thank you.' : 'Something went wrong. Try again later.', '' , success ? 'green' : 'red')

            // Return only status for additional logic management
            statusCallback({ success })

            // Clear modals if present
            emitModalPopAllEvent()
          })
        }}
        text={'Submit'}
        sx={{
          '& > button': {
            height: 55,
            borderRadius: '0 !important',
            backgroundColor: `${theme.atmosphericBay} !important`,
            borderStyle: 'none !important'
          }
        }}
      />
    </div>
  )
}

SuggestionModal.propTypes = {
  statusCallback: PropTypes.func,
  sx: PropTypes.object
}
SuggestionModal.defaultProps = {
  statusCallback: () => {},
  sx: {}
}
