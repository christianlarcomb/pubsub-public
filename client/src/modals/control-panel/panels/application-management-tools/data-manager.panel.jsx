// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useState, useContext } from 'react'
import PropTypes from 'prop-types'

// Views
import TabSection from '../tab-section.panel.jsx'
import styled, { ThemeContext } from 'styled-components'
// Context Menu SVGs
import ShieldSVG from '../../../../assets/svgs/shield-solid.svg?react'
import Button from '../../../../components/core-components/button.component.jsx'

// Event Emitter Handlers
import { emitModalPushEvent, emitNotificationEvent } from '../../../../components/event-components/index.jsx'

import { SESSION_SOCKET } from '../../../../state_management/managers/SocketStateManager.js'
import { Tooltip } from '@mui/material'
import SequesterModal from '../../../sequester.modal.jsx'

import { humanReadableIdConvert } from '../../../../scripts/global.js'
import { buildApiOrigin } from '../../../../scripts/buildServiceUrl.js'

const DataTableWrapper = styled.div`
  height: 100%;
  min-height: 0;
  overflow: auto;

  thead th {
    position: sticky;
    top: 0;
    background: ${props => props.theme.atmosphericBay};
    z-index: 2;
  }

  & > table > thead {
    height: 75px;
  }

  tr:hover {
    background-color: rgba(255,255,255,0.1);
    cursor: pointer;
  }

  thead > tr:nth-child(1):hover {
    background-color: rgba(255,255,255,0);
    cursor: default;
  }

  // Increase table legibility
  th { text-align: left; padding-right: 10px; padding-left: 5px; }
  td { padding-right: 10px; text-align: left; padding-left: 5px; }
`

const SelectionPanel = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  & > div {
    display: flex;
    align-items: center;
    gap: 2px;
  }
`

const DemoUserData = Array(1000).fill({
  uuid: 1,
  suid: 2,
  
  username: 'test',
  username_last_changed_date: 'xx/xx/xx @ xx:xx:xx',

  number_of_avatar_changes: 4,
  number_of_banner_changes: 2,
  number_of_color_changes: 1,

  number_of_sent_reports: 5,
  number_of_received_reports: 1,

  colors: ['#4bbd99', '#d192e7', '#2e91b2'],
  account_created_date: '25/01/02',

  user_agent: 'WebOS',
  ip_address: '192.168.0.0.1',

  is_suspended: false,
  is_email_verified: false,
  is_logged_in: false
})

const DemoCardData = Array(1000).fill({
  cuid: 234523452345,
  title: 'Card title',
  description: 'Card description',
  date_created: '25/01/24',
  remaining_time: 12351235,
  num_of_reports: 5,
  is_suspended: 'yes',
  access_threshold: 4,
  is_nsfw: false,
  op_uuid: 3463456,
  op_suid: 47616353,
  op_username: 'ooga_booga',
  colors: ['#f0a72a'],
  images: ['', ''],

  moderated_date: undefined,
  moderated_moderator_uuid: undefined,
  moderated_moderator_suid: undefined,
  moderated_reason_message: undefined,
  moderated_reason_keys: undefined
})

export default
function AMT_DataManager ({ tab = 'users', setTab }) {
  const theme = useContext(ThemeContext)

  const [userHeaderSelect, setUserHeaderSelect] = useState(false)
  const [cardHeaderSelect, setCardHeaderSelect] = useState(false)
  const [userSelections, setUserSelections] = useState([])
  const [cardSelections, setCardSelections] = useState([])
  const [users, setUsers] = useState([])
  const [cards, setCards] = useState([])

  const CDN_URI = buildApiOrigin('cdn')

  const handleDataFetch = () => {
    if (process.env.REACT_APP_DATA_MODE === 'LIVE')
    {
      SESSION_SOCKET.emit('mod-panel#cards', {}, ({ data }) => {
        setCards(data)
        setCardSelections(new Array(data?.length).fill(false))
      })
      SESSION_SOCKET.emit('mod-panel#users', undefined, ({ data }) => {
        setUsers(data)
        setUserSelections(new Array(data?.length).fill(false))
      })
    }
    else
    {
      // set demo data
      setUsers(DemoUserData)
      setCards(DemoCardData)

      // set selection
      setUserSelections(new Array(DemoUserData?.length).fill(false))
      setCardSelections(new Array(DemoCardData?.length).fill(false))
    }
  }

  // Fetch data on mount
  useEffect(() => { handleDataFetch() }, [])

  // Monitor 'all' selection
  useEffect(() => {
    if (tab === 'users')
    {
      setUserSelections(prevSet => {
        const newSet = prevSet.map(() => userHeaderSelect)
        for (let i = 0; i < 4; i++) {
          newSet[i] = false
        }
        return [...newSet]
      })
    }
  }, [userHeaderSelect])
  useEffect(() => {
    if (tab === 'cards')
    {
      setCardSelections(prevSet => prevSet.map(_ => cardHeaderSelect))
    }
  }, [cardHeaderSelect])

  const RenderCardTableData = () => (<>
    <thead>
      <tr>
        <th><input type='checkbox' checked={cardHeaderSelect} onChange={e => setCardHeaderSelect(e.target.checked)}/></th>
        <th>cuid</th>
        <th>title</th>
        <th>description</th>
        <th>date created</th>
        <th>remaining time</th>
        <th># of reports</th>
        <th>suspended</th>
        <th>access threshold</th>
        <th>is nsfw</th>
        <th>op uuid</th>
        <th>op suid</th>
        <th>op username</th>
        <th>color</th>
        <th>image</th>
        <th>moderated date</th>
        <th>mod uuid</th>
        <th>mod suid</th>
        <th>mod reason message</th>
        <th>mod reason keys</th>
      </tr>
    </thead>
    <tbody>
      {cards.map((data,i) => (
        <tr
          key={`table_row=${i}`}
          style={{ backgroundColor: cardSelections[i] && 'rgba(255,255,255,0.1)'}}
        >
          <td><input type='checkbox' checked={cardSelections[i]} onChange={e => setCardSelections(selArr => selArr.map((sel,idx) => idx === i ? e.target.checked : sel))}/></td>
          <td>{data?.cuid}</td>
          <td>{data?.title}</td>
          <td>{data?.description}</td>
          <td>{data?.date_created}</td>
          <td>{data?.remaining_time}</td>
          <td>{data?.num_of_reports}</td>
          <td>{data?.is_suspended ? 'yes' : 'no'}</td>
          <td>{data?.access_threshold}</td>
          <td>{data?.is_nsfw ? 'yes' : 'no'}</td>
          <td>{data?.op_uuid}</td>
          <td>{data?.op_suid}</td>
          <td>{data?.op_username}</td>
          <td style={{ display: 'flex', gap: 2 }}>
            <div style={{ height: 10, width: 10, backgroundColor: data?.colors?.at(0) }}/>
            <div style={{ height: 10, width: 10, backgroundColor: data?.colors?.at(1) }}/>
          </td>
          <td>
            <Tooltip
              title={
                <div style={{
                  height: 125,
                  width: 125
                }}>
                  <img
                    src={CDN_URI + data?.images?.at(0)}
                    alt='Profile Image'
                    style={{
                      'max-width': '100%',
                      'min-height': '100%',
                      'object-fit': 'cover'
                    }}
                  />
                </div>
              }
              placement={'top'}
              disableInteractive={true}
              componentsProps={{ tooltip: { sx: { backgroundColor: theme?.deepSpaceBay, borderColor: theme?.ashBay, color: theme?.textino, borderRadius: 0 } } }}
            >
              Hover for Image
            </Tooltip>
          </td>
          <td>{data?.moderated_date || 'n/a'}</td>
          <td>{data?.moderated_moderator_uuid || 'n/a'}</td>
          <td>{data?.moderated_moderator_suid || 'n/a'}</td>
          <td>{data?.moderated_reason_message || 'n/a'}</td>
          <td>{data?.moderated_reason_keys || 'n/a'}</td>
        </tr>
      ))}
    </tbody>
  </>)

  const RenderUserTableData = () => (<>
    <thead>
      <tr>
        <th><input type='checkbox' checked={userHeaderSelect} onChange={e => setUserHeaderSelect(e.target.checked)}/></th>
        <th>uuid</th>
        
        <th>username</th>
        <th>username last changed date</th>
        <th># avatar changes</th>
        <th># banner changes</th>
        <th># color changes</th>
        <th># sent reports</th>
        <th># received reports</th>
        <th>colors</th>
        <th>account creation date</th>

        <th>suid</th>
        <th>ip address</th>
        <th>user agent</th>
        
        <th>is suspended</th>
        <th>is email verified</th>
        <th>is logged in</th>
      </tr>
    </thead>
    <tbody>
      {users.map((data,i) => (
        <tr
          key={`table_row=${i}`}
          style={{ backgroundColor: userSelections[i] && 'rgba(255,255,255,0.1)'}}
        >
          <td>
            {/* Preserving system created accounts */}
            {data?.uuid > 3 && <input type='checkbox' checked={userSelections[i]} onChange={e => setUserSelections(selArr => selArr.map((sel,idx) => idx === i ? e.target.checked : sel))}/>}
          </td>

          <td>{data?.uuid}</td>
          <td>{data?.username}</td>
          <td>{data?.username_last_changed_date}</td>
          <td>{data?.number_of_avatar_changes}</td>
          <td>{data?.number_of_banner_changes}</td>
          <td>{data?.number_of_color_changes}</td>
          <td>{data?.number_of_sent_reports}</td>
          <td>{data?.number_of_received_reports}</td>
          <td style={{ display: 'flex', gap: 2 }}>
            <div style={{ height: 10, width: 10, backgroundColor: data?.colors?.at(0) }}/>
            <div style={{ height: 10, width: 10, backgroundColor: data?.colors?.at(1) }}/>
            <div style={{ height: 10, width: 10, backgroundColor: data?.colors?.at(2) }}/>
          </td>

          <td>{data?.account_created_date}</td>

          <td>{data?.suid}</td>
          <td>{data?.ip_address}</td>
          <td>{data?.user_agent}</td>

          <td>{data?.is_suspended ? 'yes' : 'no'}</td>
          <td>{data?.is_email_verified ? 'yes' : 'no'}</td>
          <td>{data?.is_logged_in ? 'yes' : 'no'}</td>
        </tr>
      ))}
    </tbody>
  </>)

  const determineNumberSelection = () => {
    if (tab === 'users')
      return userSelections.reduce((acc, val) => val ? acc += 1 : acc, 0)
    else if (tab === 'cards')
      return cardSelections.reduce((acc, val) => val ? acc += 1 : acc, 0)
    else
      return undefined
  }

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto minmax(0,1fr)'
    }}>
      <TabSection
        tabs={[
          { text: 'Users', selection: 'users' },
          { text: 'Cards', selection: 'cards' }
        ]}
        header={'Application Management Tools'}
        subHeader={'Data Manager'}
        initSelection={'users'}
        onSelect={setTab}
      />

      <section style={{
        display: 'grid',
        width: '100%',
        height: '100%',
        gridTemplateRows: '23px 55px 2px minmax(0,1fr)',
        position: 'relative'
      }}>
        <div style={{ margin: '3px 0', fontSize: 14, opacity: 0.5 }}>
          Selection(s): {determineNumberSelection()}
        </div>

        <SelectionPanel>
          <div style={{ filter: determineNumberSelection() === 0 && 'saturate(0)' }}>
            <Button
              text={'Select All'}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              onClick={_ => tab === 'users' ? setUserSelections(prev => prev.map(_ => true)) || setUserHeaderSelect(true) : setCardSelections(prev => prev.map(_ => true)) || setCardHeaderSelect(true) }
            />
            <Button
              text={'Unselect All'}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              onClick={_ => tab === 'users' ? setUserSelections(prev => prev.map(_ => false)) || setUserHeaderSelect(false) : setCardSelections(prev => prev.map(_ => false)) || setCardHeaderSelect(false) }
            />

            <div style={{ height: 6, width: 6, backgroundColor: theme.ashBay, margin: '0 5px' }}/>
          
            <Button
              text={`Report ${tab === 'users' ? 'User' : 'Card'}${determineNumberSelection() > 1 ? 's' : ''}`}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              color={theme._p_orange}
              tooltipContents={
                <div>
                  <div>Event</div>
                  <ul>
                    <li>Content suspected of violating TOS.</li>
                  </ul>
                  <div>Action</div>
                  <ul>
                    <li>Generate a report for review by moderation team.</li>
                  </ul>
                </div>
              }
              onClick={async () => {
                // 1.) Fetch content selected
                let selections = tab === 'users' ? userSelections : cardSelections
                let dataSet = tab === 'users' ? users : cards
                const reqData = dataSet.filter((_, i) => selections[i]) // removing items not selected

                // 2.) Iterate over selected content and moderate
                const statusArray = await Promise.all(
                  reqData.map(async (data) => {
                    // prep body
                    const REQ_BODY = {
                      context: tab === 'users' ? 'user' : 'card',
                      _id: tab === 'users' ? data?.uuid : data?.cuid,
                      reasonKeys: ['mod-panel'],
                      otherMessage: 'Suspicious behavior. Monitor.'
                    }
                    // perform socket emit
                    return await new Promise(resolve => {
                      SESSION_SOCKET?.emit('report', REQ_BODY, ({ success }) => {
                        resolve(success)
                      })
                    })
                  })
                )

                // 3.) Figure total number of successful submissions
                const successCount = statusArray.filter(Boolean).length

                // 4.) Report back out to admin panel
                emitNotificationEvent('Submitted', `Number of successful report submissions: ${successCount}/${reqData?.length}`, <ShieldSVG/>, theme._p_orange)

                // 5.) Force data refresh
                handleDataFetch()
              }}
            />

            <Button
              text={`Suspend ${tab === 'users' ? 'User' : 'Card'}${determineNumberSelection() > 1 ? 's' : ''}`}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              color={theme._p_red}
              tooltipContents={
                <div>
                  <div>Event</div>
                  <ul>
                    <li>TOS Violation.</li>
                  </ul>
                  <div>Action</div>
                  <ul>
                    <li>Suspend Content.</li>
                  </ul>
                </div>
              }
              onClick={async () => {
                // 1.) Fetch content selected
                let selections = tab === 'users' ? userSelections : cardSelections
                let dataSet = tab === 'users' ? users : cards
                const reqData = dataSet.filter((_, i) => selections[i]) // removing items not selected

                // 2.) Iterate over selected content and moderate
                const statusArray = await Promise.all(
                  reqData.map(async (data) => {
                    // prep body
                    const REQ_BODY = {
                      _id: tab === 'users' ? data?.uuid : data?.cuid,
                      permLevelToSet: -1,
                      reasonKeys: ['mod-panel'],
                      otherMessage: 'Suspicious behavior. Monitor.'
                    }
                    // perform socket emit
                    return await new Promise(resolve => {
                      SESSION_SOCKET?.emit(`set-perms#${tab === 'users' ? 'user' : 'card'}`, REQ_BODY, ({ success }) => {
                        resolve(success)
                      })
                    })
                  })
                )

                // 3.) Figure total number of successful submissions
                const successCount = statusArray.filter(Boolean).length

                // 4.) Report back out to admin panel
                emitNotificationEvent('Submitted', `Number of successful suspension submissions: ${successCount}/${reqData?.length}`, <ShieldSVG/>, theme._p_orange)

                // 5.) Force data refresh
                setTimeout(() => { handleDataFetch() }, 2000)
              }}
            />

            <Button
              text={`Unsuspend ${tab === 'users' ? 'User' : 'Card'}${determineNumberSelection() > 1 ? 's' : ''}`}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              color={theme._p_blue}
              tooltipContents={
                <div>
                  <div>Event</div>
                  <ul>
                    <li>Forgivence upon further review of circumstances.</li>
                    <li>Forgivence due to system and/or moderation error.</li>
                    <li>Forgivence due to TOS update.</li>
                  </ul>
                  <div>Action</div>
                  <ul>
                    <li>Unsuspend Content.</li>
                  </ul>
                </div>
              }
              onClick={async () => {
                // 1.) Fetch content selected
                let selections = tab === 'users' ? userSelections : cardSelections
                let dataSet = tab === 'users' ? users : cards
                const reqData = dataSet.filter((_, i) => selections[i]) // removing items not selected

                // 2.) Iterate over selected content and moderate
                const statusArray = await Promise.all(
                  reqData.map(async (data) => {
                    // prep body
                    const REQ_BODY = {
                      _id: tab === 'users' ? data?.uuid : data?.cuid,
                      permLevelToSet: 0,
                      reasonKeys: ['mod-panel'],
                      otherMessage: 'Forgiven after moderation inspection.'
                    }
                    // perform socket emit
                    return await new Promise(resolve => {
                      SESSION_SOCKET?.emit(`set-perms#${tab === 'users' ? 'user' : 'card'}`, REQ_BODY, ({ success }) => {
                        resolve(success)
                      })
                    })
                  })
                )

                // 3.) Figure total number of successful submissions
                const successCount = statusArray.filter(Boolean).length

                // 4.) Report back out to admin panel
                emitNotificationEvent('Submitted', `Number of successful un-suspension submissions: ${successCount}/${reqData?.length}`, <ShieldSVG/>, theme._p_orange)

                // 5.) Force data refresh
                setTimeout(() => { handleDataFetch() }, 2000)
              }}
            />

            <Button
              text={`TOS + NCMEC Violation${determineNumberSelection() > 1 ? 's' : ''}`}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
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
              onClick={() => {
                let selections = tab === 'users' ? userSelections : cardSelections
                let dataSet = tab === 'users' ? users : cards
                const reqData = dataSet.filter((_, i) => selections[i]) // removing items not selected

                // TODO: Make modals support multiple selections
                if (reqData.length !== 1)
                {
                  emitNotificationEvent('Error', 'Please make only one selection at a time for this action.', <ShieldSVG/>, theme._p_red)
                  return
                }

                // Display the sequester modal
                emitModalPushEvent(
                  <SequesterModal
                    _id={humanReadableIdConvert(reqData.at(0).uuid || reqData.at(0).cuid)}
                    context={tab === 'users' ? 'user' : 'card'}
                  />,
                  true // show close button
                )
              }}
            />

            <div style={{ height: 6, width: 6, backgroundColor: theme.ashBay, margin: '0 5px' }}/>

            <Button
              text={'Refresh'}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              color={theme.textino}
              tooltipContents={<div>
                <div>Note</div>
                <ul><li>Grabs data again ensuring latest updates.</li></ul>
              </div>}
              onClick={() => { handleDataFetch() }}
            />
          </div>

          <div>
            {/* More stuff to come in the future (search maybe, filters, etc.) */}
          </div>
        </SelectionPanel>

        <div style={{ height: '100%', width: '100%', backgroundColor: 'rgba(255,255,255,0.1)' }}/>

        <DataTableWrapper theme={theme}>
          <table border="0" style={{ fontSize: 12 }}>
            {(() => {
              switch (tab) {
              case 'users': return RenderUserTableData()
              case 'cards': return RenderCardTableData()
              }
            })()}
          </table>
        </DataTableWrapper>
      </section>
    </div>
  )
}

AMT_DataManager.displayName = 'AMT | Data Manager Panel'
AMT_DataManager.propTypes = {
  tab: PropTypes.string,
  setTab: PropTypes.func
}
