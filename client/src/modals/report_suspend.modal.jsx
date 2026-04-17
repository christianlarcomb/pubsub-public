// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState, useEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import Field from '../components/core-components/field.component.jsx'
import Button from '../components/core-components/button.component.jsx'
import Checkbox from '../components/core-components/checkbox.component.jsx'

import { SESSION_SOCKET } from '../state_management/managers/SocketStateManager.js'
import { emitNotificationEvent, emitModalPopAllEvent } from '../components/event-components/index.jsx'

const Tag = styled.div`
  position: relative;
  width: 100%;
  height: 20px;
  background-color: ${props => props.theme.ashBay};
  clip-path: ${({ first }) =>
    first
      ? 'polygon(0% 0%, calc(100% - 10px) 0%, 100% 50%, calc(100% - 10px) 100%, 0% 100%)' // standard right-pointing tag
      : 'polygon(10px 50%, 0% 0%, calc(100% - 10px) 0%, 100% 50%, calc(100% - 10px) 100%, 0% 100%, 10px 50%)' // connected tag
  // eslint-disable-next-line indent
  };
  margin-right: -6px; /* ensures seamless connection */
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
`

const ReportModalContainer = styled.div`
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

const defaultTabulations = Object.freeze({
  hateful_content: 0,
  harassment_abuse: 0,
  threatening_language: 0,
  child_protection: 0,
  privacy_violations: 0,
  illegal_activities: 0,
  spam_fraud: 0,
  self_harm_suicide: 0,
  disturbing_media: 0,
  impersonation: 0,
  extremist_hate_groups: 0
})

export default
function ReportSuspendModal ({
  id,
  title,
  context,
  type,
  durationsMode=false,
  statusCallback,
  sx
}) {

  const theme = useContext(ThemeContext)

  const [selections, setSelections] = useState([])
  const [otherMessage, setOtherMessage] = useState(null)
  const [previousSuspensions, setPreviousSuspensions] = useState(null)
  const [tabulations, setTabulations] = useState(defaultTabulations)

  const reportSuspendSelections = [
    {
      id: 0,
      key: 'hateful_content',
      title: 'Hateful Content',
      description: 'Derogatory slurs, racist or sexist tropes, dehumanizing language, inciting discrimination, and hate symbols.',
      suspensionStages: context === 'user' ? [
        '1d',
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    },
    {
      id: 1,
      key: 'harassment_abuse',
      title: 'Harassment & Abuse',
      description: 'Insults, unwanted explicit sexual content, objectification, graphic NSFW material, and inciting targeted abuse.',
      suspensionStages: context === 'user' ? [
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    },
    {
      id: 2,
      key: 'threatening_language',
      title: 'Threatening Language',
      description: 'Explicit threats, wishes for harm, glorification of violence, and subtle incitements toward violent acts.',
      suspensionStages: context === 'user' ? [
        '1d',
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    },
    {
      id: 3,
      key: 'child_protection',
      title: 'Child Protection',
      description: 'Exploitation of minors, grooming, physical abuse, or any content involving underage individuals.',
      suspensionStages: context === 'user' ? [
        '∞'
      ] : ['∞']
    },
    {
      id: 4,
      key: 'privacy_violations',
      title: 'Privacy Violations',
      description: 'Releasing personal data, threats to expose private details, non-consensual sharing of intimate images, or unauthorized display of personal visuals.',
      suspensionStages: context === 'user' ? [
        '1w',
        '6m',
        '∞'
      ] : ['∞']
    },
    {
      id: 5,
      key: 'illegal_activities',
      title: 'Illegal Activities',
      description: 'Human trafficking, illicit sexual services, drug-related content, exploitation of endangered species, or facilitating illegal acts.',
      suspensionStages: context === 'user' ? [
        '1w',
        '6m',
        '∞'
      ] : ['∞']
    },
    {
      id: 6,
      key: 'spam_fraud',
      title: 'Spam & Fraud',
      description: 'Artificial engagement, scam accounts, malicious links, or deceptive advertising.',
      suspensionStages: context === 'user' ? [
        '1h',
        '1d',
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    },
    {
      id: 7,
      key: 'self-harm_suicide',
      title: 'Self-Harm & Suicide',
      description: 'Content that encourages self-harm, provides harmful instructions, or promotes suicidal behavior.',
      suspensionStages: context === 'user' ? [
        '1h',
        '1d',
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    },
    {
      id: 8,
      key: 'disturbing_media',
      title: 'Disturbing Media',
      description: 'Overly graphic content including excessive gore, explicit nudity, explicit sexual behavior, violent sexual conduct, bestiality, necrophilia, or imagery of deceased individuals.',
      suspensionStages: context === 'user' ? [
        '1d',
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    },
    {
      id: 9,
      key: 'impersonation',
      title: 'Impersonation',
      description: 'Assuming another\’s identity, including unauthorized parodies or fan accounts that misrepresent a person.',
      suspensionStages: context === 'user' ? [
        '∞'
      ] : ['∞']
    },
    {
      id: 10,
      key: 'extremist_hate_groups',
      title: 'Extremist & Hate Groups',
      description: 'Content supporting violent extremism, terrorism, or hate networks and groups promoting such ideologies.',
      suspensionStages: context === 'user' ? [
        '1d',
        '1w',
        '1m',
        '1y',
        '∞'
      ] : ['∞']
    }
  ]

  const unsuspendSelection = [
    { id: 0, key: 'accident',              title: 'Accident',              description: 'User was mistakenly suspended.' },
    { id: 1, key: 'appeal_granted',        title: 'Appeal Granted',        description: 'User successfully appealed the suspension.' },
    { id: 2, key: 'time_served',           title: 'Time Served',           description: 'User has completed the suspension period.' },
    { id: 3, key: 'policy_update',         title: 'Policy Update',         description: 'The rules have changed, and the violation is no longer valid.' },
    { id: 4, key: 'manual_review',         title: 'Manual Review',         description: 'After review, no issue was found with the user’s actions.' },
    { id: 5, key: 'insufficient_evidence', title: 'Insufficient Evidence', description: 'The initial suspension lacked enough proof to justify it.' },
    { id: 6, key: 'first_time_warning',    title: 'First-Time Warning',    description: 'The user received leniency for a first-time offense.' },
    { id: 7, key: 'user_correction',       title: 'User Correction',       description: 'The user acknowledged the issue and has corrected their behavior.' },
    { id: 8, key: 'admin_override',        title: 'Admin Override',        description: 'An administrator manually unsuspended the user.' },
    { id: 9, key: 'false_report',          title: 'False Report',          description: 'The original complaint was incorrect or misleading.' }
  ]

  const determinedSelections = () => {
    switch (type) {
    case 'suspend':
    case 'report':
      return reportSuspendSelections
    case 'unsuspend': return unsuspendSelection
    default: []
    }
  }

  // If durationMode is toggled - fetch the data
  useEffect(() => {
    if (durationsMode)
    {
      const REQ = {
        query: { _id: id },
        modes: { arrayFlatten: false }
      }
      SESSION_SOCKET.emit(`query#${context}`, REQ, res => {
        // update previous suspension for rendering purposes
        setPreviousSuspensions(res.status.permissions)
      })
    }
  }, [])

  // Dynamically handle currentIterations
  useEffect(() => {
    // Calculate
    setTabulations(() => {
      const tabs = structuredClone(defaultTabulations) // preventing assignment by reference (js jargon)
      previousSuspensions?.forEach(sus => {
        sus?.moderation?.reasonKeys?.forEach(key => {
          if (typeof tabs[key] === 'number') tabs[key] = tabs[key] + 1
        })
      })
      return tabs
    })
  }, [previousSuspensions])

  return (
    <ReportModalContainer theme={theme} sx={sx}>
      <h1 style={{ fontSize: 16, margin: '3px 0' }}>{title}</h1>

      <div style={{ height: 5 }}/>

      <div style={{ fontSize: 14, opacity: 0.8 }}>Reason</div>
      <div style={{
        height: '70vh',
        overflowY: 'scroll',
        gap: 20,
        display: 'flex',
        flexDirection: 'column',
        padding: '10px 5px 10px 0',
        marginBottom: 5,
        position: 'relative'
      }}>
        {/* Avail. Selections */}
        {determinedSelections().map((reportType, i) => (
          <div
            key={`report-sel=${i}`}
            style={{ display: 'flex' }}
          >
            <Checkbox
              sx={{ marginRight: '7px !important' }}
              onClick={() => {
                // Update selection
                setSelections(prevSelections => prevSelections.includes(i) ? prevSelections.filter(sel => sel !== i) : [...prevSelections, i])
              }}
              isToggled={selections.includes(i)}
            />
            <div>
              <div>{reportType.title}</div>
              <div style={{ fontSize: 14, opacity: 0.6 }}>{reportType.description}</div>
              
              {/* Dynamic Suspension Indicator */}
              {durationsMode && (<>
                <div style={{fontSize: 14, opacity: 0.3, marginTop: 4}}>Estimated suspension-duration given previous actions:</div>
                <div style={{ display: 'flex', paddingRight: 20 }}>
                  { reportType?.suspensionStages?.map((stage, i) => (
                    <Tag
                      first={i === 0}
                      key={`tag=${i}-${reportType.key}`}
                      style={{
                        backgroundColor: tabulations[reportType.key] > i ? `rgba(255, 110, 110, ${(i / reportType?.suspensionStages.length) + 0.2})` : theme.ashBay
                      }}
                    >
                      {stage}
                    </Tag>
                  ))}
                </div>
              </>)}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ height: '1px', width: '100%', backgroundColor: theme.atmosphericBay }}/>
        </div>

        {/* Extra Information */}
        <div>
          <div>
            <div>Additional Details</div>
            <div style={{ fontSize: 14, opacity: 0.6 }}>If there extra details you would like to add, please do so!</div>
            <Field
              initText={'Details...'}
              sx={{
                margin: '5px 0 0 0 !important',
                '& > div > div:nth-child(2)': {
                  backgroundColor: `${theme.atmosphericBay} !important`,
                  borderColor: `${theme.ashBay} !important`,
                  borderRadius: '0 !important'
                }
              }}
              maxCharCount={125}
              stateMirror={setOtherMessage}
            />
          </div>
        </div>
      </div>

      <Button
        onClick={() => {
          // Prevent bad submit (only require 1 selection - additional message is optional)
          if (selections.length === 0) { return }

          // Handling of types
          function handleSuspend () {
            // Emit socket event
            // Note: Duration is calculated by the API
            const REQ = {
              _id: id,
              permLevelToSet: -1, // banned permission
              reasonKeys: selections?.map(selection => determinedSelections()[selection]?.key),
              otherMessage
            }
            SESSION_SOCKET.emit(`set-perms#${context}`, REQ, (res) => {
              // Parse Status
              const { success } = res
              emitNotificationEvent(success ? 'Received' : 'Error', success ? 'Suspension successful!' : 'Something went wrong. Try again later', '' , success ? 'green' : 'red')

              // Return only status for additional logic management
              statusCallback({ success })
            })
          }
          
          function handleUnsuspend () {
            // Emit socket event
            // Note: Duration is calculated by the API
            const REQ = {
              _id: id,
              permLevelToSet: 0, // default permission
              reasonKeys: selections?.map(selection => determinedSelections()[selection]?.key),
              otherMessage
            }
            SESSION_SOCKET.emit(`set-perms#${context}`, REQ, (res) => {
              // Parse Status
              const { success } = res
              emitNotificationEvent(success ? 'Received' : 'Error', success ? 'Unuspension successful!' : 'Something went wrong. Try again later', '' , success ? 'green' : 'red')

              // Return only status for additional logic management
              statusCallback({ success })
            })
          }

          function handleReport () {
            const REQ = {
              context, // default permission
              _id: id,
              reasonKeys: selections?.map(selection => determinedSelections()[selection]?.key),
              otherMessage
            }
            SESSION_SOCKET.emit('report', REQ, (res) => {
              // Parse Status
              const { success } = res
              emitNotificationEvent(success ? 'Received' : 'Error', success ? 'Report submitted!' : 'Something went wrong. Try again later', '' , success ? 'green' : 'red')

              // Return only status for additional logic management
              statusCallback({ success })
            })
          }

          if (type === 'unsuspend') { handleUnsuspend() }
          if (type === 'suspend') { handleSuspend() }
          if (type === 'report') { handleReport() }

          // Close any modals if present
          emitModalPopAllEvent()
        }}
        text={'Submit'}
        sx={{
          '& > button': {
            height: 55,
            borderRadius: '0 !important',
            backgroundColor: `${theme.atmosphericBay} !important`,
            borderStyle: 'none !important',
            margin: '5px 0 0 0 !important'
          }
        }}
      />
    </ReportModalContainer>
  )
}

ReportSuspendModal.propTypes = {
  statusCallback: PropTypes.func,
  title: PropTypes.string,
  context: PropTypes.string,
  id: PropTypes.string,
  type: PropTypes.string,
  durationsMode: PropTypes.bool,
  sx: PropTypes.object
}
ReportSuspendModal.defaultProps = {
  statusCallback: () => {},
  title: 'Card',
  context: 'card',
  type: 'report',
  id: '0',
  durationsMode: false,
  sx: {}
}
