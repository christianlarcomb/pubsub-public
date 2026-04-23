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
import CopySVG from '../../../../assets/svgs/copy-alt.svg?react'
import ShieldSVG from '../../../../assets/svgs/shield-solid.svg?react'
import Button from '../../../../components/core-components/button.component.jsx'

import { SESSION_SOCKET } from '../../../../state_management/managers/SocketStateManager.js'

// Event Emitter Handlers
import { emitNotificationEvent } from '../../../../components/event-components/index.jsx'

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

const DemoAICData = Array(1000).fill({
  id: 1467328274256,
  creator_uuid: 0,
  dateCreated: '25/06/12',
  inviteCode: 'KWPFKA-AKFPWL',
  inviteCodeUsedBy_uuid: 839054564744,
  dateAICUsed: '25/06/12'
})

export default
function AMT_EarlyAccessManager ({ tab = 'aics', setTab }) {
  const theme = useContext(ThemeContext)

  const [codeHeaderSelect, setCodeHeaderSelect] = useState(false)
  const [codeSelections, setCodeSelections] = useState([])
  const [codes, setCodes] = useState([])

  const handleDataFetch = () => {
    if (process.env.REACT_APP_DATA_MODE === 'LIVE')
    {
      SESSION_SOCKET.emit('mod-panel#aics', {}, ({ data }) => {
        setCodes(data)
        setCodeSelections(new Array(data?.length).fill(false))
      })
    }
    else 
    {
      // set demo data
      setCodes(DemoAICData)
      // set selection
      setCodeSelections(new Array(DemoAICData?.length).fill(false))
    }
  }

  // Fetch data on mount
  useEffect(() => { handleDataFetch() }, [])

  // Monitor 'all' selection
  useEffect(() => {
    if (tab === 'aics')
    {
      setCodeSelections(prevSet => prevSet.map(_ => codeHeaderSelect))
    }
  }, [codeHeaderSelect])

  const determineNumberSelection = () => {
    if (tab === 'aics')
      return codeSelections?.reduce((acc, val) => val ? acc += 1 : acc, 0)
  }

  const RenderAICTableData = () => (<>
    <thead>
      <tr>
        <th><input type='checkbox' checked={codeHeaderSelect} onChange={e => setCodeHeaderSelect(e.target.checked)}/></th>
        <th>doc id</th>
        <th>generated for uuid</th>
        <th>generated for suid</th>
        <th>date created</th>
        <th>invite code</th>
        <th>aic user uuid</th>
        <th>date aic used</th>
      </tr>
    </thead>
    <tbody>
      {codes?.map((data,i) => (
        <tr
          key={`table_row=${i}`}
          style={{ backgroundColor: codeSelections[i] && 'rgba(255,255,255,0.1)'}}
        >
          <td><input type='checkbox' checked={codeSelections[i]} onChange={e => setCodeSelections(selArr => selArr.map((sel,idx) => idx === i ? e.target.checked : sel))}/></td>
          <td>{data?.id}</td>
          <td>{data?.creator_uuid}</td>
          <td>{data?.creator_suid}</td>
          <td>{data?.dateCreated}</td>
          <td
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onClick={async _ => {
              // modern browsers (https, user gesture)
              await navigator.clipboard.writeText(data?.inviteCode)
              emitNotificationEvent('Copied!', 'Copied invite code to clipboard.', <CopySVG/>, theme._p_green)
            }}
          >
            <CopySVG style={{ height: 12, width: 12, fill: theme.textino }}/>
            {data?.inviteCode}
          </td>
          <td>{data?.inviteCodeUsedBy_uuid}</td>
          <td>{data?.dateAICUsed}</td>
        </tr>
      ))}
    </tbody>
  </>)

  return (<>
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto minmax(0,1fr)'
    }}>
      <TabSection
        tabs={[{ text: 'Admin App Invite Codes', selection: 'aics' }]}
        header={'Application Management Tools'}
        subHeader={'Early Access Manager'}
        initSelection={'aics'}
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
          <div>
            <Button
              text={'Select All'}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              onClick={_ => tab === 'aics' ? setCodeSelections(prev => prev.map(_ => true)) || setCodeHeaderSelect(true) : undefined}
            />
            <Button
              text={'Unselect All'}
              height={'40px'}
              width={'85px'}
              borderRadius={'0px'}
              backgroundColor={theme.deepSpaceBay}
              borderColor={theme.atmosphericBay}
              onClick={_ => tab === 'aics' ? setCodeSelections(prev => prev.map(_ => false)) || setCodeHeaderSelect(false) : undefined}
            />

            <div style={{ height: 6, width: 6, backgroundColor: theme.ashBay, margin: '0 5px' }}/>
          
            <Button
              text={'Generate AIC'}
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
                    <li>Additional application invite codes are needed for early application access.</li>
                  </ul>
                  <div>Action</div>
                  <ul>
                    <li>Generates an application invite code (aic).</li>
                  </ul>
                </div>
              }
              onClick={() => {
                const REQ_BODY = { action: 'generate' }
                SESSION_SOCKET.emit('mod-panel-action#aic', REQ_BODY, ({ success }) => {
                  if (success)
                  {
                    emitNotificationEvent('Success!', 'Invite codes successfully generated.', <ShieldSVG/>, theme._p_green)
                    handleDataFetch()
                  }
                  else
                  { emitNotificationEvent('Error', 'Failed to generate invite code(s).', <ShieldSVG/>, theme._p_red) }
                })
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
              color={theme._p_textino}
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
              case 'aics': return RenderAICTableData()
              }
            })()}
          </table>
        </DataTableWrapper>
      </section>
    </div>
  </>)
}

AMT_EarlyAccessManager.displayName = 'AMT | Early-Access Manager Panel'
AMT_EarlyAccessManager.propTypes = {
  tab: PropTypes.string,
  setTab: PropTypes.func
}
