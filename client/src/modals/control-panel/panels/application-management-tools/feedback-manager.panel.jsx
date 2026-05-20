// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState, useEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import { SESSION_SOCKET } from '../../../../state_management/managers/SocketStateManager.js'

import ShieldSVG from '../../../../assets/svgs/shield-solid.svg?react'
// Components
import Button from '../../../../components/core-components/button.component.jsx'

// Event Emitter Handlers
import { emitNotificationEvent } from '../../../../components/event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../../../constants/viewport.constants.js'

const DataTableWrapper = styled.div`
  height: 100%;
  width: 100%;
  min-height: 0;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;

  table {
    width: max-content;
    min-width: 100%;
    border-collapse: collapse;
  }

  thead th {
    position: sticky;
    top: 0;
    background: ${props => props.theme.atmosphericBay};
    z-index: 2;
  }

  & > table > thead {
    height: 65px;
  }

  tr:hover {
    background-color: ${props => `${props.theme.liteSpaceBay}55`};
    cursor: pointer;
  }

  thead > tr:nth-child(1):hover {
    background-color: transparent;
    cursor: default;
  }

  // Increase table legibility
  th,
  td {
    max-width: 220px;
    overflow: hidden;
    padding-left: 5px;
    padding-right: 10px;
    text-align: left;
    text-overflow: ellipsis;
    vertical-align: middle;
    white-space: nowrap;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    border-top: 1px solid ${props => props.theme.ashBay};
    padding-bottom: 12px;

    table {
      min-width: 680px;
    }

    tbody tr {
      height: 38px;
    }

    th,
    td {
      max-width: 170px;
      padding-bottom: 10px;
      padding-top: 10px;
    }

    input[type='checkbox'] {
      height: 18px;
      width: 18px;
    }
  }
`

const SelectionPanel = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  & > div {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 10px 4px;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    align-items: flex-start;
    flex-direction: column;
    max-width: 100%;
    min-width: 0;

    & > div {
      flex-wrap: nowrap;
      max-width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
  }
`

const ActionDivider = styled.div`
  align-self: center;
  height: 20px;
  width: 2px;
  flex: 0 0 2px;
  border-radius: 99px;
  background-color: ${props => props.theme.ashBay};
  margin: 0 7px;
`

const AmtFeedbackManagerRoot = styled.div`
  position: relative;
  z-index: 1;
  height: 100%;
  width: 100%;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 58px;
    background: rgba(0, 0, 0, 0.2);
    backdrop-filter: blur(20px) saturate(120%);
    -webkit-backdrop-filter: blur(20px) saturate(120%);
  }
`

const DemoReportData = Array(1000).fill({
  /* Meta Info */
  id: 2421312,
  date_reported: '25/05/22',
  time_reported: '02:24:53 PM (EST)',
  status: 'open',

  /* Reporter Info */
  reporter_user_id:    452345345233,
  reporter_session_id: 123412421123,
  reporter_username:   'ooga_booga',

  /* Content Info */
  context: 'user',
  content_id: 245234535454,
  reason_key: 'hateful_content',
  other_message: '-'
})

const DemoSuggestionData = Array(1000).fill({
  id: 23452343452345,

  date_time_reported: '08/01/23 @ 12:14',

  mod_action_status: 'open',
  mod_action_reason_key: 'init',
  mod_action_enactor_uuid: '',
  mod_action_enactor_suid: '',

  /* Reporter Info */
  reporter_uuid: 1234,
  reporter_suid: 4321,
  reporter_username: 'demo data',

  /* Content Info */
  suggestion: 'just some demo suggestion'
})

export default
function AMT_FeedbackManager ({ tab = 'reports' }) {
  const theme = useContext(ThemeContext)

  const [reportHeaderSelect, setReportHeaderSelect] = useState(false)
  const [suggestionHeaderSelect, setSuggestionHeaderSelect] = useState(false)
  const [reportSelections, setReportSelections] = useState([])
  const [suggestionSelections, setSuggestionSelections] = useState([])
  const [reports, setReports] = useState([])
  const [suggestions, setSuggestions] = useState([])

  const handleDataFetch = () => {
    if (process.env.REACT_APP_DATA_MODE === 'LIVE')
    {
      SESSION_SOCKET.emit('mod-panel#reports', {}, ({ data }) => {
        setReports(data)
        setReportSelections(new Array(data?.length).fill(false))
      })
      SESSION_SOCKET.emit('mod-panel#suggestions', undefined, ({ data }) => {
        setSuggestions(data)
        setSuggestionSelections(new Array(data?.length).fill(false))
      })
    }
    else
    {
      // set demo data
      setReports(DemoReportData)
      setSuggestions(DemoSuggestionData)

      // set selection
      setReportSelections(new Array(DemoReportData?.length).fill(false))
      setSuggestionSelections(new Array(DemoSuggestionData?.length).fill(false))
    }
  }

  // Fetch data on mount
  useEffect(() => { handleDataFetch() }, [])

  // Monitor 'all' selection
  useEffect(() => {
    if (tab === 'reports')
    {
      setReportSelections(prevSet => prevSet.map(_ => reportHeaderSelect))
    }
  }, [reportHeaderSelect])
  useEffect(() => {
    if (tab === 'suggestions')
    {
      setSuggestionSelections(prevSet => prevSet.map(_ => suggestionHeaderSelect))
    }
  }, [suggestionHeaderSelect])

  const RenderReportTableData = () => (<>
    <thead>
      <tr>
        <th><input type='checkbox' checked={reportHeaderSelect} onChange={e => setReportHeaderSelect(e.target.checked)}/></th>
        {/* Meta Info */}
        <th>report id</th>
        <th>date/time reported</th>

        {/* Moderation Action Info */}
        <th>mod-action status</th>
        <th>mod-action reason-key</th>
        <th>mod-action uuid</th>
        <th>mod-action suid</th>

        {/* Reporter Info */}
        <th>reporter uuid</th>
        <th>reporter suid</th>
        <th>reporter username</th>

        {/* Report Contents */}
        <th>context</th>
        <th>content id</th>
        <th>reason keys</th>
        <th>other message</th>
      </tr>
    </thead>
    <tbody>
      {reports.map((data,i) => (
        <tr
          key={`table_row=${i}`}
          style={{ backgroundColor: reportSelections[i] ? `${theme.liteSpaceBay}99` : undefined }}
        >
          <td><input type='checkbox' checked={reportSelections[i]} onChange={e => setReportSelections(selArr => selArr.map((sel,idx) => idx === i ? e.target.checked : sel))}/></td>

          {/* Meta Info */}
          <td>{data?.id}</td>
          <td>{data?.date_time_reported}</td>

          {/* Moderation Action Info */}
          <td>{data?.mod_action_status}</td>
          <td>{data?.mod_action_reason_key}</td>
          <td>{data?.mod_action_enactor_uuid || 'system'}</td>
          <td>{data?.mod_action_enactor_suid || 'system'}</td>

          {/* Reporter Info */}
          <td>{data?.reporter_uuid}</td>
          <td>{data?.reporter_suid}</td>
          <td>{data?.reporter_username}</td>

          {/* Reporter Info */}
          <td>{data?.context}</td>
          <td>{data?.content_id}</td>
          <td>{data?.reason_keys?.join(', ')}</td>
          <td>{data?.other_message}</td>
        </tr>
      ))}
    </tbody>
  </>)

  const RenderSuggestionTableData = () => (<>
    <thead>
      <tr>
        <th><input type='checkbox' checked={suggestionHeaderSelect} onChange={e => setSuggestionHeaderSelect(e.target.checked)}/></th>

        {/* Meta Info */}
        <th>id</th>
        <th>date time suggested</th>

        {/* Moderation Action Info */}
        <th>mod-action status</th>
        <th>mod-action reason key</th>
        <th>mod-action enactor uuid</th>
        <th>mod-action enactor suid</th>

        {/* Suggestor Info */}
        <th>suggestor uuid</th>
        <th>suggestor suid</th>
        <th>suggestor username</th>

        {/* Suggestor Info */}
        <th>suggestion</th>
      </tr>
    </thead>
    <tbody>
      {suggestions.map((data,i) => (
        <tr
          key={`table_row=${i}`}
          style={{ backgroundColor: suggestionSelections[i] ? `${theme.liteSpaceBay}99` : undefined }}
        >
          <td><input type='checkbox' checked={suggestionSelections[i]} onChange={e => setSuggestionSelections(selArr => selArr.map((sel,idx) => idx === i ? e.target.checked : sel))}/></td>

          {/* Meta Info */}
          <td>{data?.id}</td>
          <td>{data?.date_time_reported}</td>

          {/* Moderation Action Info */}
          <td>{data?.mod_action_status}</td>
          <td>{data?.mod_action_reason_key}</td>
          <td>{data?.mod_action_enactor_uuid || 'system'}</td>
          <td>{data?.mod_action_enactor_suid || 'system'}</td>
          <td>{data?.reporter_uuid}</td>
          <td>{data?.reporter_suid}</td>
          <td>{data?.reporter_username}</td>
          <td>{data?.suggestion}</td>
        </tr>
      ))}
    </tbody>
  </>)

  const handleReportActions = async ({
    tosViolationLevel=0,
    title='non-tos-violation'
  }) => {
    // 1.) Fetch content selected
    let selections = reportSelections
    let dataSet = reports
    const reqData = dataSet.filter((_, i) => selections[i]) // removing items not selected

    // 2.) Iterate over selected content and moderate
    const statusArray = await Promise.all(
      reqData.map(async (data) => {
        // prep body
        const REQ_BODY = {
          tosViolationLevel, // 0 (no violation), 1 (standard violation w/ reason keys), 2 (severe NCMEC violation)
          reportId: data?.id,
          contentId: data?.content_id,
          reasonKeys: data?.reason_keys,
          reportedContentContext: data?.context
        }
        // perform socket emit - return status
        return await new Promise(resolve => { SESSION_SOCKET?.emit('mod-panel-action#report', REQ_BODY, ({ success, message }) => { resolve({ success, message }) }) })
      })
    )

    // 3.) Figure total number of successful submissions
    const successMessages = statusArray.filter(r => r.success)
    const errorMessages = statusArray.filter(r => !r.success)

    // 4.) Report back out to admin panel
    emitNotificationEvent(
      'Submitted', 
      <div>
        <div>Number of successful report {title} updates: {successMessages?.length}/{reqData?.length}.</div>
        <ol>
          { errorMessages.map((r,i) => (<li key={`err-${i}`}>{r.message}</li>) ) }
        </ol>
      </div>, 
      <ShieldSVG/>, 
      theme._p_orange)

    // 5.) Force data refresh
    handleDataFetch()
  }
  const RenderReportActions = () => (<>  
    <Button
      text={`Non-TOS Violation${determineNumberSelection() > 1 ? 's' : ''}`}
      height={'40px'}
      width={'85px'}
      borderRadius={'10px'}
      backgroundColor={theme.atmosphericBay}
      borderColor={theme.atmosphericBay}
      color={theme._p_orange}
      tooltipContents={<div>
        <div>Action</div>
        <ul><li>Acknowledge/Close Report.</li></ul>
      </div>}
      onClick={async () => {
        await handleReportActions({
          tosViolationLevel: 0,
          title: 'non-tos-violation'
        })
      }}
    />
    <Button
      text={`TOS Violation${determineNumberSelection() > 1 ? 's' : ''}`}
      height={'40px'}
      width={'85px'}
      borderRadius={'10px'}
      backgroundColor={theme.atmosphericBay}
      borderColor={theme.atmosphericBay}
      color={theme._p_red}
      tooltipContents={<div>
        <div>Action</div>
        <ul><li>Suspend Content.</li></ul>
      </div>}
      onClick={async () => {
        await handleReportActions({
          tosViolationLevel: 1,
          title: 'tos-violation'
        })
      }}
    />

    <Button
      text={`TOS + NCMEC Violation${determineNumberSelection() > 1 ? 's' : ''}`}
      height={'40px'}
      width={'85px'}
      borderRadius={'10px'}
      backgroundColor={theme.atmosphericBay}
      borderColor={theme._p_red}
      color={theme._p_red}
      fontSize={11}
      tooltipContents={
        <div>
          <p>Note</p>
          <ul>
            <li>Intent doesn’t excuse it. If there’s any doubt, report.</li>
          </ul>

          <p>Reasons to Report</p>
          <ul>
            <li>Imagery or video depicting CSAM (child sexual abuse material).</li>
            <li>Sexualized imagery of minors, even if non-nude or AI-generated.</li>
            <li>Messages attempting to solicit sexual content from a user believed to be a minor.</li>
            <li>Attempts to meet up with a minor for sexual purposes.</li>
            <li>Confessions or admissions of past abuse involving a minor, especially with identifying info.</li>
            <li>Requests for nude or sexual material from someone believed to be under 18.</li>
            <li>Trading, selling, or linking to CSAM, including attempts.</li>
            <li>Sexual roleplay involving children, even if fictional.</li>
            <li>Deepfakes or AI-generated sexual content involving minors.</li>
            <li>Usernames, bios, or posts that indicate pedophilic interest or behavior.</li>
          </ul>

          <p>Actions</p>
          <ul>
            <li>Quarantine content (restrict access, isolate from public view).</li>
            <li>Compile logs (including who uploaded/viewed the content).</li>
            <li>Preserve metadata (timestamps, IPs, device info if available).</li>
            <li>Document context (any related messages, usernames, behavior).</li>
            <li>Report to NCMEC via CyberTipline.</li>
            <li>Flag user account for internal review or suspension.</li>
          </ul>
        </div>
      }
      onClick={async () => {
        await handleReportActions({
          tosViolationLevel: 2,
          title: 'tos-ncmec-violation'
        })
      }}
    />

    <ActionDivider theme={theme}/>

    <Button
      text={'Refresh'}
      height={'40px'}
      width={'85px'}
      borderRadius={'10px'}
      backgroundColor={theme.atmosphericBay}
      borderColor={theme.atmosphericBay}
      color={theme.textino}
      tooltipContents={<div>
        <div>Note</div>
        <ul><li>Grabs data again ensuring latest updates.</li></ul>
      </div>}
      onClick={() => { handleDataFetch() }}
    />
  </>)

  const RenderSuggestionActions = () => (<>
    <Button
      text={`Acknowledge Suggestion${determineNumberSelection() > 1 ? 's' : ''}`}
      height={'40px'}
      width={'85px'}
      borderRadius={'10px'}
      backgroundColor={theme.atmosphericBay}
      borderColor={theme.atmosphericBay}
      color={theme._p_green}
      onClick={async () => {
        // 1.) Fetch content selected
        let selections = suggestionSelections
        let dataSet = suggestions
        const reqData = dataSet.filter((_, i) => selections[i]) // removing items not selected

        // 2.) Iterate over selected content and moderate
        const statusArray = await Promise.all(
          reqData.map(async (data) => {
            // prep body
            const REQ_BODY = {
              suggestionId: data?.id,
              action: 'observed'
            }
            // perform socket emit - return status
            return await new Promise(resolve => { SESSION_SOCKET?.emit('mod-panel-action#suggestion', REQ_BODY, ({ success }) => { resolve(success) }) })
          })
        )

        // 3.) Figure total number of successful submissions
        const successCount = statusArray.filter(Boolean).length

        // 4.) Report back out to admin panel
        emitNotificationEvent('Submitted', `Number of successful suggestion acknowledgements: ${successCount}/${reqData?.length}`, <ShieldSVG/>, theme._p_orange)

        // 5.) Force data refresh
        handleDataFetch()
      }}
    />

    <ActionDivider theme={theme}/>

    <Button
      text={'Refresh'}
      height={'40px'}
      width={'85px'}
      borderRadius={'10px'}
      backgroundColor={theme.atmosphericBay}
      borderColor={theme.atmosphericBay}
      color={theme.textino}
      tooltipContents={<div>
        <div>Note</div>
        <ul><li>Grabs data again ensuring latest updates.</li></ul>
      </div>}
      onClick={() => { handleDataFetch() }}
    />
  </>)

  const determineNumberSelection = () => {
    if (tab === 'reports')
      return reportSelections.reduce((acc, val) => val ? acc += 1 : acc, 0)
    else if (tab === 'suggestions')
      return suggestionSelections.reduce((acc, val) => val ? acc += 1 : acc, 0)
    else
      return undefined
  }

  return (
    <AmtFeedbackManagerRoot>
      <section style={{
        display: 'grid',
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        gridTemplateRows: 'auto auto 2px minmax(0,1fr)',
        overflow: 'hidden',
        position: 'relative'
      }}>
        <div style={{ margin: '8px 10px', fontSize: 14, opacity: 0.5 }}>
          Selection(s): {determineNumberSelection()}
        </div>

        <SelectionPanel>
          <div style={{ filter: determineNumberSelection() === 0 && 'saturate(0)' }}>
            <Button
              text={'Select All'}
              height={'40px'}
              width={'85px'}
              borderRadius={'10px'}
              backgroundColor={theme.atmosphericBay}
              borderColor={theme.atmosphericBay}
              onClick={_ => tab === 'reports' ? setReportSelections(prev => prev.map(_ => true)) || setReportHeaderSelect(true) : setSuggestionSelections(prev => prev.map(_ => true)) || setSuggestionHeaderSelect(true) }
            />
            <Button
              text={'Unselect All'}
              height={'40px'}
              width={'85px'}
              borderRadius={'10px'}
              backgroundColor={theme.atmosphericBay}
              borderColor={theme.atmosphericBay}
              onClick={_ => tab === 'reports' ? setReportSelections(prev => prev.map(_ => false)) || setReportHeaderSelect(false) : setSuggestionSelections(prev => prev.map(_ => false)) || setSuggestionHeaderSelect(false) }
            />

            <ActionDivider theme={theme}/>

            {(() => {
              switch (tab) {
              case 'reports': return RenderReportActions()
              case 'suggestions': return RenderSuggestionActions()
              }
            })()}
          </div>

          <div>
            {/* More stuff to come in the future (search maybe, filters, etc.) */}
          </div>
        </SelectionPanel>

        <div style={{ height: '100%', width: '100%', backgroundColor: `${theme.liteSpaceBay}55` }}/>

        <DataTableWrapper theme={theme}>
          <table border="0" style={{ fontSize: 12 }}>
            {(() => {
              switch (tab) {
              case 'reports': return RenderReportTableData()
              case 'suggestions': return RenderSuggestionTableData()
              }
            })()}
          </table>
        </DataTableWrapper>
      </section>
    </AmtFeedbackManagerRoot>
  )
}

AMT_FeedbackManager.displayName = 'AMT | Feedback Manager Panel'
AMT_FeedbackManager.propTypes = {
  tab: PropTypes.string
}
