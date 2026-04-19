// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

// Views
import TabSection from './tab-section.panel.jsx'
import Button from '../../../components/core-components/button.component.jsx'

import MiscSVG from '../../../assets/svgs/dots.svg?react'
import CopySVG from '../../../assets/svgs/copy-alt.svg?react'
import OpenBoxSVG from '../../../assets/svgs/open-box.svg?react'
import { emitContextMenuEvent, emitModalPopAllEvent, emitModalPushEvent, emitNotificationEvent } from '../../../components/event-components/index.jsx'

// purchase modals
import OrbBundleModal from '../../purchase/orb_bundle.modal.jsx'
import AccessGiftModal from '../../purchase/access_gift.modal.jsx'
import useUserReduxState from '../../../state_management/hooks/useUserReduxState.js'
import { humanReadableIdConvert } from '../../../scripts/global.js'
import { useNavigate } from 'react-router-dom'

const NoOrderContainer = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;

  opacity: 0.2;
`

const OrderContainer = styled.div`
  height: 100%;
  width: 100%;

  overflow-y: scroll;
  overflow-x: hidden;

  // prevent text highlight
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;

  display: flex;
  gap: 4px;
  flex-direction: column;

  // Styling Orders
  & > div > div {
    background-color: ${props => props.theme.atmosphericBay};
    border-color:     ${props => props.theme.ashBay};
  }
`

const OrderDayContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
`

const OrderCard = styled.div`
  min-height: 35px;
  width: calc(100% - 20px);
  max-width: 600px;
  padding: 6px;
  border-style: solid;
  border-width: 1px;
  
  justify-content: center;
  align-items: center;

  column-gap: 20px;
  display: grid;
  grid-template-columns: auto auto auto auto 1fr minmax(25px, auto);

  font-size: 12px;
`

const FieldText = styled.div`
  
`
const LabelText = styled.div`
opacity: 0.2;
font-size: 12px;
`

function formatDateShort(isoString) {
  const date = new Date(isoString)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export default
function OrdersPanel ({ tab, setTab }) {
  const theme = useContext(ThemeContext)
  const { userState: {transactions=[]} } = useUserReduxState()

  const navigate = useNavigate()

  const listTop    = useRef(null)
  const listBottom = useRef(null)

  const splitAndCapitalize = (str) => {
    const tokens = str?.split('_')
    return tokens
      ?.map(s => s.charAt(0).toUpperCase() + s.slice(1))
      ?.join(' ')
  }

  const reg = tab === 'purchased' ? /_gift|_subs|orb_bundle_|content_purchased/ : /content_sold/

  const detereminedCurrencyOutput = (data) => {
    const isDollar = !!data.pubsub.amount_cents
    const isOrbs   = !!data.pubsub.amount_orbs
    if (isDollar) return '$' + String(Number(data.pubsub.amount_cents/100).toLocaleString())
    if (isOrbs) return '⦿' + String(Math.abs(data.pubsub.amount_orbs)) + ' orbs'
  }

  const renderOrders = () => (<>
    <OrderContainer theme={theme}>
      <div ref={listTop} style={{ height: '4px', width: '100%' }}/>

      {transactions
        ?.filter(data => reg?.test(data?.pubsub?.action))
        ?.map(data => (<>
          <OrderDayContainer>
            <OrderCard>
              <FieldText>{humanReadableIdConvert(data.ouid)}</FieldText>
              <FieldText>{formatDateShort(data.pubsub.created_at)}</FieldText>
              <FieldText>{splitAndCapitalize(data.pubsub.status)}</FieldText>
              <FieldText>{detereminedCurrencyOutput(data)}</FieldText>
              <FieldText>{splitAndCapitalize(data.pubsub.action)}</FieldText>
              <FieldText>x{data.pubsub.qty || 1}</FieldText>

              <LabelText>Order Id</LabelText>
              <LabelText>Time</LabelText>
              <LabelText>Status</LabelText>
              <LabelText>Total</LabelText>
              <LabelText>Content</LabelText>
              <LabelText>Qty.</LabelText>
            </OrderCard>

            <div
              style={{
                backgroundColor: theme.ashBay,
                height: '100%',
                width: 2,
                margin: '0 2px'
              }}
            />

            {/* Only render for gifts, orbs, and content orders — not subscriptions */}
            {(data?.pubsub?.action?.includes('_gift') || data?.pubsub?.action?.includes('orb_bundle_') || data?.pubsub?.action?.includes('content_')) ? (
              <Button
                width={'45px'}
                borderColor={theme.ashBay}
                backgroundColor={theme.atmosphericBay}
                contents={<OpenBoxSVG style={{ width: 15, fill: theme.textino }}/>}
                padding={0}
                margin={0}
                onClick={e => {
                  // no default behavior
                  e.preventDefault()
                  e.stopPropagation()

                  // just show the modal
                  const isAccessGift   = data?.pubsub?.action?.includes('_gift')
                  const isOrbsBundle   = data?.pubsub?.action?.includes('orb_bundle_')
                  const isContentOrder = data?.pubsub?.action?.includes('content_')

                  // emit the modal
                  if (isAccessGift) emitModalPushEvent(<AccessGiftModal action={data?.pubsub?.action} content={data?.content} />)
                  if (isOrbsBundle) emitModalPushEvent(<OrbBundleModal action={data?.pubsub?.action} content={data?.content} />)
                  if (isContentOrder) {
                    // navigate the user to view the content
                    emitModalPopAllEvent()
                    const cardId = humanReadableIdConvert(data?.content?.ids?.card)
                    const navStr = `/app/card/${cardId}`
                    data?.content?.ids?.card && navigate(navStr)
                  }
                }}
                tooltipContents={(() => {
                  const isAccessGift   = data?.pubsub?.action?.includes('_gift')
                  const isOrbsBundle   = data?.pubsub?.action?.includes('orb_bundle_')
                  const isContentOrder = data?.pubsub?.action?.includes('content_')

                  if (isAccessGift)   return 'Open Order | Access Gift Links'
                  if (isOrbsBundle)   return 'Open Order | Orb Balance Update'
                  if (isContentOrder) return 'Open Order | Join Card'
                })()}
              />
            ) :
              <div style={{ height: 50, width: 45, backgroundColor: theme.atmosphericBay+'50' }}/>
            }

            <Button
              width={'45px'}
              borderColor={theme.ashBay}
              backgroundColor={theme.atmosphericBay}
              contents={<MiscSVG style={{ width: 15, fill: theme.textino }}/>}
              padding={0}
              margin={0}
              onClick={e => {
                // Preventing default event actions
                e.preventDefault()
                // Preventing multiple onClick event phases
                // Note: not doing this causes immediate override of bad values on press up
                e.stopPropagation()

                emitContextMenuEvent({
                  clientPos: {
                    clientX: e.clientX,
                    clientY: e.clientY
                  },
                  list: [
                    {
                      title: 'Meta',
                      items: [
                        {
                          icon: <CopySVG style={{ height: 15, width: 15 }}/>,
                          text: 'Copy Order Id',
                          color: theme._p_blue,
                          callback: async () => {
                            await navigator.clipboard.writeText(data.ouid)
                            emitNotificationEvent('Copied', 'Order ID Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
                          }
                        }
                      ]
                    }
                  ],
                  show: true
                })
              }}
              tooltipContents={'Misc. Options'}
            />
          </OrderDayContainer>
        </>))}

      <div ref={listBottom} style={{ height: '4px', width: '100%' }}/>
    </OrderContainer>
  </>)

  const renderNoOrders = () => (<>
    <NoOrderContainer>
      <div>No {tab.charAt(0).toUpperCase() + tab.slice(1)} Orders</div>
    </NoOrderContainer>
  </>)

  const isDataAvail = transactions?.filter(data => reg?.test(data?.pubsub?.action)).length > 0

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto 1fr'
    }}>
      <TabSection
        tabs={[
          { text: 'Purchased', selection: 'purchased' },
          { text: 'Sold', selection: 'sold' }
        ]}
        header={'Marketplace'}
        subHeader={'Orders'}
        initSelection={'purchased'}
        onSelect={setTab}
      />
      {isDataAvail ? renderOrders() : renderNoOrders()}
    </div>
  )
}

OrdersPanel.displayName = 'Shop Panel'
OrdersPanel.propTypes = {
  tab: PropTypes.string,
  setTab: PropTypes.func
}