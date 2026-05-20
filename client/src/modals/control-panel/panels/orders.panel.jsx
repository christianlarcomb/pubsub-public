// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

// Views
import Button from '../../../components/core-components/button.component.jsx'

import MiscSVG from '../../../assets/svgs/dots.svg?react'
import CopySVG from '../../../assets/svgs/copy-alt.svg?react'
import OpenBoxSVG from '../../../assets/svgs/open-box.svg?react'
import { emitContextMenuEvent, emitModalPopAllEvent, emitModalPushEvent, emitNotificationEvent } from '../../../components/event-components/index.jsx'

// purchase modals
import BitBundleModal from '../../purchase/bit_bundle.modal.jsx'
import AccessGiftModal from '../../purchase/access_gift.modal.jsx'
import useUserReduxState from '../../../state_management/hooks/useUserReduxState.js'
import { humanReadableIdConvert } from '../../../scripts/global.js'
import { useNavigate } from 'react-router-dom'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../../constants/viewport.constants.js'

const NoOrderContainer = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;

  opacity: 0.2;
`

const NoOrderText = styled.div`
  height: calc(100dvh - 80px);
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
`

const OrdersPanelRoot = styled.div`
  position: relative;
  z-index: 1;
  height: 100%;
  width: 100%;
  display: grid;
  grid-template-rows: auto 1fr;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: 58px;
  }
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

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    align-items: stretch;
    padding: 0 8px;
    gap: 4px;
  }
`

const OrderContent = styled.div`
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

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    width: 100%;
    max-width: none;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    justify-content: stretch;
  }
`

const FieldText = styled.div`

`
const OrderFieldBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    gap: 3px;
  }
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
function OrdersPanel ({ tab }) {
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

  const formatActionLabel = (action) => {
    const passLabels = {
      'tier-1': 'Standard Pass',
      'tier-2': 'Premium Pass',
      'tier-3': 'Pro Pass',
      'tier-4': 'Pro Pass High',
      'tier-5': 'Pro Pass Max',
      'tier-6': 'Pro Pass Beyond'
    }

    if (action?.startsWith('bit_bundle_')) {
      return `Bit Bundle ${action.replace('bit_bundle_', '').toUpperCase()}`
    }

    const passKey = action?.split('_')?.[0]
    if (passLabels[passKey]) {
      if (action.includes('_ads_subs')) return `${passLabels[passKey]} Subscription with Ad Support`
      if (action.includes('_subs')) return `${passLabels[passKey]} Subscription`
      if (action.includes('_gift')) return `${passLabels[passKey]} Gift`
    }

    return splitAndCapitalize(action)
  }

  const reg = tab === 'purchased' ? /_gift|_subs|bit_bundle_|content_purchased/ : /content_sold/

  const detereminedCurrencyOutput = (data) => {
    const isDollar = !!data.pubsub.amount_cents
    const isBits   = !!data.pubsub.amount_bits
    if (isDollar) return '$' + String(Number(data.pubsub.amount_cents/100).toLocaleString())
    if (isBits) return '⦿' + String(Math.abs(data.pubsub.amount_bits)) + ' bits'
  }

  const renderOrders = () => (<>
    <OrderContainer theme={theme}>
      <div ref={listTop} style={{ height: '4px', width: '100%' }}/>

      {transactions
        ?.filter(data => reg?.test(data?.pubsub?.action))
        ?.map(data => (<>
          <OrderDayContainer>
            <OrderContent>
              <OrderFieldBlock>
                <FieldText>{humanReadableIdConvert(data.ouid)}</FieldText>
                <LabelText>Order Id</LabelText>
              </OrderFieldBlock>
              <OrderFieldBlock>
                <FieldText>{formatDateShort(data.pubsub.created_at)}</FieldText>
                <LabelText>Time</LabelText>
              </OrderFieldBlock>
              <OrderFieldBlock>
                <FieldText>{splitAndCapitalize(data.pubsub.status)}</FieldText>
                <LabelText>Status</LabelText>
              </OrderFieldBlock>
              <OrderFieldBlock>
                <FieldText>{detereminedCurrencyOutput(data)}</FieldText>
                <LabelText>Total</LabelText>
              </OrderFieldBlock>
              <OrderFieldBlock>
                <FieldText>{formatActionLabel(data.pubsub.action)}</FieldText>
                <LabelText>Content</LabelText>
              </OrderFieldBlock>
              <OrderFieldBlock>
                <FieldText>x{data.pubsub.qty || 1}</FieldText>
                <LabelText>Qty.</LabelText>
              </OrderFieldBlock>
            </OrderContent>

            <div
              style={{
                backgroundColor: theme.ashBay,
                height: '100%',
                width: 2,
                margin: '0 2px'
              }}
            />

            {/* Only render for gifts, bits, and content orders — not subscriptions */}
            {(data?.pubsub?.action?.includes('_gift') || data?.pubsub?.action?.includes('bit_bundle_') || data?.pubsub?.action?.includes('content_')) ? (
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
                  const isBitsBundle   = data?.pubsub?.action?.includes('bit_bundle_')
                  const isContentOrder = data?.pubsub?.action?.includes('content_')

                  // emit the modal
                  if (isAccessGift) emitModalPushEvent(<AccessGiftModal action={data?.pubsub?.action} content={data?.content} />)
                  if (isBitsBundle) emitModalPushEvent(<BitBundleModal action={data?.pubsub?.action} content={data?.content} />)
                  if (isContentOrder) {
                    // navigate the user to view the content
                    emitModalPopAllEvent()
                    const contentId = humanReadableIdConvert(data?.content?.ids?.content)
                    const contentTypeRoute = data?.content?.type === 'stream' ? 'stream' : 'group'
                    const navStr = `/app/${contentTypeRoute}/${contentId}`
                    data?.content?.ids?.content && navigate(navStr)
                  }
                }}
                tooltipContents={(() => {
                  const isAccessGift   = data?.pubsub?.action?.includes('_gift')
                  const isBitsBundle   = data?.pubsub?.action?.includes('bit_bundle_')
                  const isContentOrder = data?.pubsub?.action?.includes('content_')

                  if (isAccessGift)   return 'Open Order | Access Gift Links'
                  if (isBitsBundle)   return 'Open Order | Bit Balance Update'
                  if (isContentOrder) return 'Open Order | Join Content'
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
      <NoOrderText>No {tab.charAt(0).toUpperCase() + tab.slice(1)} Orders</NoOrderText>
    </NoOrderContainer>
  </>)

  const isDataAvail = transactions?.filter(data => reg?.test(data?.pubsub?.action)).length > 0

  return (
    <OrdersPanelRoot>
      {isDataAvail ? renderOrders() : renderNoOrders()}
    </OrdersPanelRoot>
  )
}

OrdersPanel.displayName = 'Shop Panel'
OrdersPanel.propTypes = {
  tab: PropTypes.string
}