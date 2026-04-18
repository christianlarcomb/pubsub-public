// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Essential Imports
import React, { useContext, useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'
import axios from 'axios'
import { LogErr, LogInfo } from '../../_ps_modules_/LogMessage_t.js'

// Core Components
import Button from '../../components/core-components/button.component.jsx'

// Profile Selection SVGs
import IDSVG from '../../assets/svgs/mode-id.svg?react'
import PreferencesSVG from '../../assets/svgs/preferences.svg?react'
import ShopSVG from '../../assets/svgs/shop.svg?react'
import DollarSignSVG from '../../assets/svgs/dollar-sign.svg?react'
// App Management SVGs
import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
// Background + Misc SVGs
import AngleSVG from '../../assets/svgs/angle-left.svg?react'
// Redux Imports
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'

// Sub-Panel Views
// Default Permission Viewable
import AccountPanel from './panels/account.panel.jsx'
import PreferencesPanel from './panels/preferences.panel.jsx'
import ShopPanel from './panels/shop.panel.jsx'
import OrdersPanel from './panels/orders.panel.jsx'
// Moderator Viewable
import AMT_DataManager from './panels/application-management-tools/data-manager.panel.jsx'
import AMT_FeedbackManager from './panels/application-management-tools/feedback-manager.panel.jsx'
import AMT_EarlyAccessManager from './panels/application-management-tools/early_access-manager.panel.jsx'

import { getCookie } from '../../scripts/authCookies.js'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'


const ControlPanelContainer = styled.div`
  display: flex;
  position: relative;
  height: calc(100vh - 100px);
  width: calc(100vw - 100px);
  overflow: hidden;
`

export default
function ControlPanelModal (props) {
  const theme = useContext(ThemeContext)

  // Navigation state
  const [panel, setPanel] = useState(props?.panel)
  const [tab, setTab] = useState(props?.tab)

  const { userState, setUserState } = useUserReduxState()
  const { preferencesState, setPreferencesState } = usePreferencesReduxState()
  const [imageBlobs, setImageBlobs] = useState({
    primaryImageBlob: null,
    secondaryImageBlob: null
  })
  // Leveraged for state/change algo
  const userStateRef = useRef(userState)
  const userPrefRef = useRef(preferencesState)
  const imageBlobsRef = useRef(imageBlobs)
  // Pre-change State Serialized
  const preUserStateAvatarSerialized = JSON.stringify({ primaryImagePath: userState.primaryImagePath })
  const preUserStateBannerSerialized = JSON.stringify({ secondaryImagePath: userState.secondaryImagePath })
  const preUserStateColorsSerialized = JSON.stringify({ nameColor: userState.nameColor, primaryColor: userState.primaryColor, secondaryColor: userState.secondaryColor })
  const preUserPrefSerialized = JSON.stringify(preferencesState)
  // Change detected variables
  let userStateAvatarChangeDetected = false
  let userStateBannerChangeDetected = false
  let userStateColorsChangeDetected = false
  let userStateChangeDetected = false
  let userPrefChangeDetected = false

  // # Defining Request Handler(s)
  const handleDataUpdateRequest = async () => {
    const AUTH_TOKEN = getCookie('ajwt')

    const API_URI = buildApiUrl('core', '/api/v1/core/update')
    const REQ_HDRS = {
      context: 'user',
      authorization: `Bearer ${AUTH_TOKEN}`
    }

    let updates = [
      {
        updateRequired: userStateAvatarChangeDetected,
        location: 'media.avatar',
        config: { avatarCdnPath: userStateRef.current.primaryImagePath },
        file: { key: 'primaryImage', data: imageBlobsRef?.current?.primaryImageBlob }
      },
      {
        updateRequired: userStateBannerChangeDetected,
        location: 'media.banner',
        config: { bannerCdnPath: userStateRef.current.secondaryImagePath },
        file: { key: 'secondaryImage', data: imageBlobsRef?.current?.secondaryImageBlob }
      },
      {
        updateRequired: userStateColorsChangeDetected,
        location: 'media.colors',
        config: {
          primaryColorHex: userStateRef.current.primaryColor,
          secondaryColorHex: userStateRef.current.secondaryColor,
          nameColorHex: userStateRef.current.nameColor
        }
      },
      {
        updateRequired: userPrefChangeDetected,
        location: 'preferences',
        config: userPrefRef.current
      }
    ]
    updates = updates.filter(obj => obj.updateRequired) // Removing objects where updates are not required

    // Iterate over possible avatar, banner, color changes
    const promises = []
    for (const update of updates) {
      const REQ_BODY = {
        location: update.location,
        update: update.config
      }
      const updateConfigBlob = new Blob([JSON.stringify(REQ_BODY)], { type: 'application/json' })
      const FORM_DATA = new FormData()
      FORM_DATA.append('config', updateConfigBlob)
      FORM_DATA.append(update?.file?.key, update?.file?.data)

      // Pushing axios calls as promises
      promises.push(
        axios({
          method: 'post',
          url: API_URI,
          data: FORM_DATA,
          headers: REQ_HDRS
        })
      )
    }

    // Perform the requests concurrently
    const results = await Promise.allSettled(promises)

    let idx = 0
    // Iterate over results and handle application state
    for (const result of results) {
      const isSuccess = result.status === 'fulfilled'
      const location = updates[idx++].location

      const succ_msg = isSuccess && result.value.data['PubSub Response']?.header?.message
      // const err_msg = !isSuccess && result?.reason?.response?.data['PubSub Response']?.header?.message
      const errors = !isSuccess && result?.reason?.response?.data['PubSub Response']?.errors

      // If something went wrong, report it out
      if (isSuccess) {
        LogInfo('Client', 'control-panel.view.jsx', `Success: ${succ_msg}.`)
        // Set state accordingly
        switch (location) {
        case 'preferences': return setPreferencesState(userPrefRef.current)
        case 'media.avatar': return setUserState(userStateRef.current)
        case 'media.banner': return setUserState(userStateRef.current)
        case 'media.colors': return setUserState(userStateRef.current)
        }
        setUserState({ isDataNeededStale: true })
      } else {
        LogErr('Client', 'control-panel.view.jsx', `Something went wrong. Resetting state.`, errors)
        emitNotificationEvent('Uh oh!', `Could not update: ${errors}`, undefined, 'red')
        // Restore location on failure
        switch (location) {
        case 'preferences': setPreferencesState(JSON.parse(preUserPrefSerialized)); break
        case 'media.avatar': setUserState(JSON.parse(preUserStateAvatarSerialized)); break
        case 'media.banner': setUserState(JSON.parse(preUserStateBannerSerialized)); break
        case 'media.colors': setUserState(JSON.parse(preUserStateColorsSerialized)); break
        }
      }
    }
  }

  // Update refs on change
  useEffect(() => {
    userStateRef.current = userState
    userPrefRef.current = preferencesState
    imageBlobsRef.current = imageBlobs
  }, [userState, preferencesState, imageBlobs])

  // # Defining DOM State Management
  // Update API dependent on isChangeDetected
  useEffect(() => {
    // On panel close: - Serialize the user states
    //                 - Determine if changes made
    //                 - Update User Model if so .
    return () => {
      const postUserStateAvatarSerialized = JSON.stringify({ primaryImagePath: userStateRef.current.primaryImagePath })
      const postUserStateBannerSerialized = JSON.stringify({ secondaryImagePath: userStateRef.current.secondaryImagePath })
      const postUserStateColorsSerialized = JSON.stringify({ nameColor: userStateRef.current.nameColor, primaryColor: userStateRef.current.primaryColor, secondaryColor: userStateRef.current.secondaryColor })
      const postUserPrefSerialized = JSON.stringify(userPrefRef.current)

      // If the pre does not match post state for either states (user state, user preferences)
      userStateAvatarChangeDetected = preUserStateAvatarSerialized !== postUserStateAvatarSerialized
      userStateBannerChangeDetected = preUserStateBannerSerialized !== postUserStateBannerSerialized
      userStateColorsChangeDetected = preUserStateColorsSerialized !== postUserStateColorsSerialized
      userStateChangeDetected = userStateAvatarChangeDetected || userStateBannerChangeDetected || userStateColorsChangeDetected

      userPrefChangeDetected = preUserPrefSerialized !== postUserPrefSerialized
      const isChangeDetected = userStateChangeDetected || userPrefChangeDetected

      // On close, if a change is detected, update the backend
      if (isChangeDetected) {
        // Communicate to Core the user data updates
        // - Depending on the success - keep the update state or restore previous state on the client
        // - Do not forget to update local storage!
        handleDataUpdateRequest()
      }
    }
  }, [])

  const RenderApplicationManagementTools = () => {
    // preventing non-guardian views
    const isGuardian = userState.permissionsLevel > 0
    if (!isGuardian) return <></>

    // assume gaurdian (mod/admin) and render
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{
            height: 1,
            width: '100%',
            backgroundColor: theme?.ashBay,
            borderRadius: '100px',
            margin: '25px 0'
          }}/>

          <ShieldSVG style={{
            fill: theme?.textino,
            width: 15,
            padding: 5,
            opacity: 0.2,
            flexShrink: '0'
          }}/>

          <div style={{
            height: 1,
            width: '100%',
            backgroundColor: theme?.ashBay,
            borderRadius: '100px',
            margin: '25px 0'
          }}/>
        </div>

        <div style={{ fontSize: 18, margin: 6, fontWeight: 600, color: 'green' }}>App Management Tools</div>

        <Button
          tooltipPlacement={'right'}
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <ShieldSVG style={{
                fill: theme?.textino,
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14, color: theme?.textino, textAlign: 'left' }}>
                Data Manager
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                fill: theme?.textino,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('amt-data_manager'); setTab('users') } }
          sx={{
            '& > button': {
              height: 48,
              color: theme?.textino,
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />

        <Button
          tooltipPlacement={'right'}
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <ShieldSVG style={{
                fill: theme?.textino,
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14, color: theme?.textino, textAlign: 'left' }}>
                Feedback Manager
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                fill: theme?.textino,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('amt-feedback_manager'); setTab('reports') } }
          sx={{
            '& > button': {
              height: 48,
              color: theme?.textino,
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />

        <Button
          tooltipPlacement={'right'}
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <ShieldSVG style={{
                fill: theme?.textino,
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14, color: theme?.textino, textAlign: 'left' }}>
                Early Access Manager
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                fill: theme?.textino,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('amt-early_access_manager'); setTab('aics') } }
          sx={{
            '& > button': {
              height: 48,
              color: theme?.textino,
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />
      </>
    )
  }

  // # Defining Rendered Containers
  const RenderSelectionContainer = () => (
    <div style={{
      height: 'calc(100% - 22px)',
      borderRadius: 0,
      width: 180,
      backgroundColor: theme.liteSpaceBay,
      backdropFilter: 'blur(20px) saturate(200%)',
      borderWidth: 1,
      borderStyle: 'solid',
      borderColor: theme.liteSpaceBay,
      position: 'absolute',
      padding: '10px',
      color: theme?.textino,
      overflowY: 'hidden',
      zIndex: 999
    }}>
      <div style={{
        height: 50,
        width: '100%',
        display: 'flex',
        alignItems: 'end'
      }}>
        <h1 style={{
          margin: '0 0 0 5px',
          padding: '4px 0',
          fontSize: 22
        }}>
          Settings
        </h1>
      </div>
      <section style={{
        overflowY: 'scroll',
        height: 'calc(100% - 50px)',
        margin: '0 -10px',
        padding: '0 10px',
        color: theme?.textino,
        fill: theme?.textino
      }}>
        <div style={{ height: 20, width: '100%' }}/>
        <div style={{ fontSize: 18, margin: 6, fontWeight: 600 }}>Account</div>
        <Button
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <IDSVG style={{
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14 }}>
                Profile
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('account'); setTab('customization') } }
          sx={{
            '& > button': {
              color: theme?.textino,
              height: '48px',
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />
        <Button
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <PreferencesSVG style={{
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14 }}>
                Preferences
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('preferences'); setTab('appearance') } }
          sx={{
            '& > button': {
              height: 48,
              color: theme?.textino,
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />

        <div style={{
          height: 1,
          width: '100%',
          backgroundColor: theme?.ashBay,
          borderRadius: '100px',
          margin: '25px 0'
        }}/>

        <div style={{ fontSize: 18, margin: 6, fontWeight: 600 }}>Marketplace</div>
        <Button
          tooltipPlacement={'right'}
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <ShopSVG style={{
                fill: theme?.textino,
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14, color: theme?.textino }}>
                <span>Shop</span>
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                fill: theme?.textino,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('shop'); setTab('access') } }
          sx={{
            '& > button': {
              height: 48,
              color: theme?.textino,
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />
        <Button
          tooltipPlacement={'right'}
          contents={<>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
              <DollarSignSVG style={{
                fill: theme?.textino,
                height: 16,
                width: 16,
                flexShrink: '0'
              }}/>

              <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14, color: theme?.textino }}>
                <span>Orders</span>
              </div>

              <AngleSVG style={{
                margin: 'auto 0',
                height: 12,
                fill: theme?.textino,
                transform: 'rotate(180deg)',
                flexShrink: '0'
              }}/>
            </div>
          </>}
          onClick={() => { setPanel('orders'); setTab('purchased') } }
          sx={{
            '& > button': {
              height: 48,
              color: theme?.textino,
              'background-color': theme.liteSpaceBay,
              'border-radius': 0,
              borderStyle: 'none'
            }
          }}
        />

        {RenderApplicationManagementTools()}
      </section>
    </div>
  )

  const RenderContentContainer = () => (
    <div style={{
      height: '100%',
      width: '100%',
      marginLeft: '200px',
      borderRadius: 0
    }}>
      {/* Default Permission Views */}
      {(() => {
        switch (panel) {
        case 'account':     return <AccountPanel {...{tab, setTab}} {...{userState, setUserState, setImageBlobs }}/>
        case 'preferences': return <PreferencesPanel {...{tab, setTab}} {...{ preferencesState, setPreferencesState }}/>
        case 'shop':        return <ShopPanel {...{panel, tab, setTab}}/>
        case 'orders':      return <OrdersPanel {...{tab, setTab}}/>
        }
      })()}

      {/* Moderator Views */}
      {(() => {
        switch (panel) {
        case 'amt-data_manager':         return <AMT_DataManager {...{tab, setTab}}/>
        case 'amt-feedback_manager':     return <AMT_FeedbackManager {...{tab, setTab}}/>
        case 'amt-early_access_manager': return <AMT_EarlyAccessManager {...{tab, setTab}}/>
        }
      })()}
    </div>
  )

  return (
    <>
      <ControlPanelContainer>
        {RenderSelectionContainer()}
        {RenderContentContainer()}
      </ControlPanelContainer>
    </>
  )
}

ControlPanelModal.propTypes = {
  panel: PropTypes.string,
  tab: PropTypes.string
}
ControlPanelModal.defaultProps = {
  panel: 'account',
  tab: 'profile'
}
