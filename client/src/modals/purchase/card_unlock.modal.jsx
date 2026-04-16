// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React from 'react'
import styled, { ThemeContext } from 'styled-components'

import Button from '../../components/core-components/button.component.jsx'

import UnlockSVG from '../../assets/svgs/unlock-solid.svg?react'
import { useContext } from 'react'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { emitModalPopAllEvent, emitNotificationEvent } from '../../components/event-components/index.jsx'
import { humanReadableIdConvert } from '../../scripts/global.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { fetchSelfUserData, updateInternalReduxStates } from '../../state_management/watchdogs/UserReduxStateWatchdog.js'

const Container = styled.div`
  min-height: 250px;
  width: 235px;
  padding: 15px;

  display: flex;
  align-items: center;
  flex-direction: column;
`

export default
function CardUnlockModal ({ card }) {
  const theme = useContext(ThemeContext)

  const { userState, setUserState } = useUserReduxState()
  const { setPreferencesState } = usePreferencesReduxState()

  // fetching card ppv info
  const { enabled=false, cost=150 } = card?.preferences?.content?.monetization?.payPerView
  const currentOrbBalance = Number(userState?.orbs)
  const hasValidOrbBalance = Number.isFinite(currentOrbBalance) && currentOrbBalance >= 0
  const formattedCurrentOrbBalance = hasValidOrbBalance ? currentOrbBalance.toLocaleString() : 'Unavailable'
  const formattedNextOrbBalance = hasValidOrbBalance ? Number(currentOrbBalance - cost).toLocaleString() : 'Unavailable'

  return (<>
    <Container>
      <UnlockSVG style={{ margin: '30px 0', height: 50, fill: theme.textino }}/>
      <div style={{ fontSize: 24 }}>Card Unlock</div>
      <div style={{ opacity: 0.5 }}><span>Cost: {Number(cost).toLocaleString()}</span> <span>orbs</span></div>
      <div style={{ opacity: 0.5 }}>Balance after unlock</div>
      <div>{formattedCurrentOrbBalance} → {formattedNextOrbBalance}</div>
      <div style={{ height: 1, width: '100%', backgroundColor: theme.atmosphericBay, marginTop: 35 }}/>
      <div style={{ opacity: 0.2, fontSize: 12, marginTop: 5, textAlign: 'center' }}>Note: Transaction is non-reversable. Refunds are at the descretion of the PubSub team and the content creator.</div>
      
      <Button
        contents={'Order'}
        borderRadius={0}
        margin={'10px 0 0 0'}
        sx={{ width: '100%' }}
        onClick={() => {
          if (!enabled) {
            emitNotificationEvent('Error', 'Card does not set for PPV... how are you seeing this?', '', theme._p_red)
            return
          }

          // has user already ordered the card?
          const trxRef = userState?.transactions?.find(trx => humanReadableIdConvert(trx?.content?.cuid) === humanReadableIdConvert(card?._id))
          const alreadyPurchased = trxRef === 'completed'
          if (alreadyPurchased) {
            emitNotificationEvent('Error', 'You already purchased this content!', '', theme._p_red)
            return
          }
          
          // does user have enough credits to order the content?
          const hasEnoughBalance = userState.orbs >= cost
          if (!hasEnoughBalance) {
            emitNotificationEvent('Error', 'Not enough Orbs to complete order!', '', theme._p_red)
            return
          }

          // all prevention checks passed - perform order
          const action = `card_unlock:${humanReadableIdConvert(card?._id)}`
          SESSION_SOCKET.emit('purchase#content:pubsub', { action }, async (data) => {
            // parse response
            const { message, success=false } = data

            // clear the modal
            emitModalPopAllEvent()

            // emit the notification out
            if (success) {
              // fetch updated self-doc
              const updatedData = await fetchSelfUserData()
              // update internal store
              await updateInternalReduxStates({
                data: updatedData,
                cancelled: false,
                setUserState: setUserState,
                setUserPref: setPreferencesState
              })
              
              // emit notif
              emitNotificationEvent('Success', 'Order complete and content unlocked! Enjoy!', '', theme._p_green)
            } else {
              // emit notif
              emitNotificationEvent('Error', message || 'Something went wrong attempting to purchase the content. Try again later...', '', theme._p_red)
            }
          })
        }}
      />
    </Container>
  </>)
}

CardUnlockModal.propTypes = {
}
