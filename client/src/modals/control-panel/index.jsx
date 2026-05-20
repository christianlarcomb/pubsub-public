// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Essential Imports
import React, { useContext, useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext, css, keyframes } from 'styled-components'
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
import XSVG from '../../assets/svgs/x.svg?react'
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
import { emitNotificationEvent, emitModalPopEvent, emitter } from '../../components/event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

// Mobile floating nav — keep bar height, sheet top, and scroll padding aligned
const CONTROL_PANEL_MOBILE_NAV_HEIGHT_PX = 66
const CONTROL_PANEL_DESKTOP_NAV_HEIGHT_PX = 58

const ControlPanelContainer = styled.div`
  display: grid;
  grid-template-rows: ${CONTROL_PANEL_DESKTOP_NAV_HEIGHT_PX}px minmax(0, 1fr);
  grid-template-columns: ${({ $desktopMenuOpen }) => $desktopMenuOpen ? '220px minmax(0, 1fr)' : '0 minmax(0, 1fr)'};
  position: relative;
  height: calc(100vh - 100px);
  width: calc(100vw - 100px);
  overflow: hidden;
  transition: grid-template-columns 0.2s ease;
  background-color: ${props => props.theme.liteSpaceBay};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: flex;
    height: 100%;
    min-height: 0;
    max-height: 100%;
    width: 100vw;
    flex-direction: column;
    background: ${props => props.theme.void};
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    -moz-user-select: none;
    -ms-user-select: none;
    user-select: none;
  }
`

const mobileSheetDropIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(-12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`

const mobileItemFadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`

const DesktopSelectionContainer = styled.div`
  grid-row: 2;
  grid-column: 1;
  height: 100%;
  min-height: 0;
  min-width: 0;
  width: 100%;
  background-color: ${props => props.theme.liteSpaceBay};
  border-width: 1px;
  border-style: solid;
  border-color: transparent;
  padding: ${({ $open }) => $open ? '10px' : '0'};
  box-sizing: border-box;
  color: ${props => props.theme?.textino};
  overflow: hidden;
  z-index: 999;
  opacity: ${({ $open }) => $open ? 1 : 0};
  pointer-events: ${({ $open }) => $open ? 'auto' : 'none'};
  transition: opacity 0.2s ease, padding 0.2s ease;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: none;
  }
`

const ContentContainer = styled.div`
  grid-row: 2;
  grid-column: 2;
  height: 100%;
  width: 100%;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  background-color: ${props => props.theme.liteSpaceBay};

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    grid-row: auto;
    grid-column: auto;
    margin-left: 0;
    margin-top: 0;
    height: 100%;
    width: 100%;
    min-height: 0;
    max-height: 100%;
    position: relative;
    z-index: 0;
    box-sizing: border-box;
    overflow-x: hidden;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-y;
    background-color: ${props => props.theme.void};
  }
`

const DesktopNavBar = styled.div`
  grid-row: 1;
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  height: ${CONTROL_PANEL_DESKTOP_NAV_HEIGHT_PX}px;
  min-height: ${CONTROL_PANEL_DESKTOP_NAV_HEIGHT_PX}px;
  padding: 8px;
  box-sizing: border-box;
  color: ${props => props.theme?.textino};
  background-color: ${props => props.theme.liteSpaceBay};
  z-index: 1001;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: none;
  }
`

const DesktopCloseButton = styled.button`
  height: 100%;
  width: 42px;
  flex: 0 0 42px;
  display: grid;
  place-items: center;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 100%;
  background: ${props => `${props.theme.atmosphericBay}F0`};
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  color: ${props => props.theme.textino};
  cursor: pointer;
  padding: 0;
  margin-left: auto;

  &:hover {
    background: ${props => props.theme.liteSpaceBay};
  }

  svg {
    height: 14px;
    width: 14px;
    fill: currentColor;
  }
`

const DesktopMenuButton = styled.button`
  height: 100%;
  width: 42px;
  flex: 0 0 42px;
  display: grid;
  place-items: center;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 100%;
  background: ${props => `${props.theme.atmosphericBay}F0`};
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  color: ${props => props.theme.textino};
  cursor: pointer;
  padding: 0;

  &:hover {
    background: ${props => props.theme.liteSpaceBay};
  }

  svg {
    height: 14px;
    width: 14px;
    fill: currentColor;
  }
`

const DesktopTitle = styled.div`
  width: auto;
  max-width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 100%;
  padding: 0 18px;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 999px;
  background: ${props => `${props.theme.atmosphericBay}F0`};
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  box-sizing: border-box;
  line-height: 1.1;
  color: ${props => props.theme.textino};
`

const DesktopTitlePrimary = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: flex-start;
  min-width: 0;
  font-size: 15px;
  font-weight: 420;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const MobileNavBar = styled.div`
  display: none;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    display: flex;
    align-items: center;
    gap: 5px;
    height: ${CONTROL_PANEL_MOBILE_NAV_HEIGHT_PX}px;
    min-height: ${CONTROL_PANEL_MOBILE_NAV_HEIGHT_PX}px;
    padding: 8px 72px 8px 8px;
    box-sizing: border-box;
    color: ${props => props.theme?.textino};
    background-color: ${props => props.$menuOpen ? props.theme.void : 'transparent'};
    transition: background-color 0.2s ease;
    pointer-events: none;
    z-index: 1001;
  }
`

const MobileMenuButton = styled.button`
  height: 100%;
  width: 50px;
  flex: 0 0 50px;
  display: grid;
  place-items: center;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 100%;
  background: ${props => `${props.theme.atmosphericBay}F0`};
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  color: ${props => props.theme.textino};
  cursor: pointer;
  padding: 0;
  pointer-events: auto;

  &:hover {
    background: ${props => props.theme.liteSpaceBay};
  }

  svg {
    height: 14px;
    width: 14px;
    fill: currentColor;
  }
`

const MobileMenuIcon = styled.span`
  display: flex;
  flex-direction: column;
  gap: 4px;
`

const MobileMenuBar = styled.span`
  display: block;
  width: 13px;
  height: 1.5px;
  border-radius: 999px;
  background: currentColor;
`

const DesktopGroupButton = styled.button`
  width: 100%;
  border: 0;
  background: transparent;
  border-radius: 16px;
  color: ${props => props.$guardian ? props?.theme?._p_blue : props.theme?.textino};
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 50px;
  box-sizing: border-box;
  padding: 4px 6px;
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${props => `${props.theme.liteSpaceBay}80`};
  }

  svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
    transform: rotate(${props => props.$open ? '270deg' : '180deg'});
    transition: transform 0.2s ease;
  }
`

const DesktopGroupItems = styled.div`
  display: ${props => props.$open ? 'block' : 'none'};
`

const MobileTitle = styled.div`
  width: auto;
  max-width: 100%;
  min-width: 0;
  flex: 0 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 100%;
  padding: 0 18px;
  border: 1px solid ${props => props.theme.ashBay};
  border-radius: 999px;
  background: ${props => `${props.theme.atmosphericBay}F0`};
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
  box-sizing: border-box;
  line-height: 1.1;
  pointer-events: auto;
  color: ${props => props.theme.textino};
`

const MobileTitlePrimary = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: flex-start;
  min-width: 0;
  font-size: 15px;
  font-weight: 420;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

const MobileTitleArrow = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.45;
  flex-shrink: 0;

  svg {
    width: 9px;
    height: 9px;
    fill: currentColor;
    transform: rotate(180deg);
  }
`

const MobileSheet = styled.div`
  display: none;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    position: absolute;
    top: ${CONTROL_PANEL_MOBILE_NAV_HEIGHT_PX}px;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    padding: 18px 20px 24px;
    background: ${props => props.theme.void};
    backdrop-filter: blur(28px) saturate(150%);
    -webkit-backdrop-filter: blur(28px) saturate(150%);
    color: ${props => props.theme?.textino};
    overflow-y: auto;
    opacity: ${({ $open }) => $open ? 1 : 0};
    visibility: ${({ $open }) => $open ? 'visible' : 'hidden'};
    pointer-events: ${({ $open }) => $open ? 'auto' : 'none'};
    transform: ${({ $open }) => $open ? 'translateY(0)' : 'translateY(-12px)'};
    transition: opacity 0.24s ease, transform 0.24s ease, visibility 0.24s ease;
    ${({ $open }) => $open && css`
      animation: ${mobileSheetDropIn} 0.28s ease both;
    `}
  }
`

const MobileTopicSection = styled.div`
  display: flex;
  flex-direction: column;
`

const ModerationAccessDivider = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 10px 0;
  color: ${props => props.theme?._p_blue};

  &::before,
  &::after {
    content: '';
    height: 1px;
    flex: 1;
    border-radius: 99px;
    background: currentColor;
    opacity: 0.45;
  }

  svg {
    width: 15px;
    height: 15px;
    flex: 0 0 15px;
    fill: currentColor;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    margin: 14px 0 10px;
  }
`

const MobileTopLevelButton = styled.button`
  width: 100%;
  border: 0;
  background: transparent;
  color: ${props => props.$guardian ? props.theme?._p_blue : props.theme?.textino};
  padding: 14px 0;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 16px;
  font-weight: 460;
  cursor: pointer;
  opacity: ${({ $menuOpen }) => $menuOpen ? 1 : 0};
  ${({ $menuOpen, $delay = 0 }) => $menuOpen && css`
    animation: ${mobileItemFadeIn} 0.28s ease both;
    animation-delay: ${$delay}ms;
  `}

  &:hover {
    background: ${props => `${props.theme.liteSpaceBay}55`};
    border-radius: 12px;
  }
`

const MobileTopicIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transform: rotate(${({ $open }) => $open ? '90deg' : '0deg'});
  transition: transform 0.2s ease;

  svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
    transform: rotate(180deg);
  }
`

const MobileTopicItems = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 2px 0 14px;
  max-height: ${({ $open }) => $open ? '360px' : '0'};
  opacity: ${({ $open }) => $open ? 1 : 0};
  overflow: hidden;
  transition: max-height 0.26s ease, opacity 0.22s ease;
`

const MobileTopicItem = styled.button`
  width: 100%;
  border: 0;
  background: ${({ $active, theme }) => ($active ? `${theme.liteSpaceBay}B0` : 'transparent')};
  color: ${props => props.theme.textino};
  text-align: left;
  padding: 10px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 15px;
  opacity: ${({ $open }) => $open ? 1 : 0};
  ${({ $open, $delay = 0 }) => $open && css`
    animation: ${mobileItemFadeIn} 0.24s ease both;
    animation-delay: ${$delay}ms;
  `}

  &:hover {
    background: ${({ $active, theme }) => ($active ? `${theme.liteSpaceBay}D0` : `${theme.liteSpaceBay}70`)};
  }

  svg {
    height: 16px;
    width: 16px;
    min-width: 16px;
    fill: currentColor;
  }
`

export default
function ControlPanelModal (props) {
  const theme = useContext(ThemeContext)

  // Navigation state
  const [panel, setPanel] = useState(props?.panel)
  const [tab, setTab] = useState(props?.tab)
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [expandedDesktopGroupId, setExpandedDesktopGroupId] = useState(null)
  const [expandedMobileGroupId, setExpandedMobileGroupId] = useState(null)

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

  const GUARDIAN_VIEW_DEBUG_ENABLED = false // enable this to see the guardian view regardless of permissions level
  const isGuardian = GUARDIAN_VIEW_DEBUG_ENABLED || userState.permissionsLevel > 0
  
  const mobileNavigationGroups = [
    {
      id: 'account',
      label: 'Account',
      items: [
        { id: 'account-customization', label: 'Customization', panel: 'account', tab: 'customization', Icon: IDSVG },
        { id: 'account-credentials', label: 'Credentials', panel: 'account', tab: 'credentials', Icon: IDSVG },
        { id: 'account-security', label: 'Security', panel: 'account', tab: 'security', Icon: IDSVG },
        { id: 'account-devices', label: 'Devices', panel: 'account', tab: 'devices', Icon: IDSVG }
      ]
    },
    {
      id: 'preferences',
      label: 'Preferences',
      items: [
        { id: 'preferences-appearance', label: 'Appearance', panel: 'preferences', tab: 'appearance', Icon: PreferencesSVG },
        { id: 'preferences-search', label: 'Search', panel: 'preferences', tab: 'search', Icon: PreferencesSVG },
        { id: 'preferences-accessibility', label: 'Accessibility', panel: 'preferences', tab: 'accessability', Icon: PreferencesSVG },
        { id: 'preferences-modes', label: 'Modes', panel: 'preferences', tab: 'modes', Icon: PreferencesSVG },
        { id: 'preferences-language', label: 'Language', panel: 'preferences', tab: 'language', Icon: PreferencesSVG }
      ]
    },
    {
      id: 'shop',
      label: 'Shop',
      items: [
        { id: 'shop-passes', label: 'Passes', panel: 'shop', tab: 'passes', Icon: ShopSVG },
        { id: 'shop-bits', label: 'Bits', panel: 'shop', tab: 'bits', Icon: ShopSVG },
        { id: 'shop-redeem', label: 'Redeem', panel: 'shop', tab: 'redeem', Icon: ShopSVG }
      ]
    },
    {
      id: 'orders',
      label: 'Orders',
      items: [
        { id: 'orders-purchased', label: 'Purchased', panel: 'orders', tab: 'purchased', Icon: DollarSignSVG },
        { id: 'orders-sold', label: 'Sold', panel: 'orders', tab: 'sold', Icon: DollarSignSVG }
      ]
    },
    ...(isGuardian ? [
      {
        id: 'amt-data-manager',
        label: 'Data Manager',
        guardian: true,
        items: [
          { id: 'amt-data-users', label: 'Users', panel: 'amt-data_manager', tab: 'users', Icon: ShieldSVG },
          { id: 'amt-data-content', label: 'Content', panel: 'amt-data_manager', tab: 'content', Icon: ShieldSVG }
        ]
      },
      {
        id: 'amt-feedback-manager',
        label: 'Feedback Manager',
        guardian: true,
        items: [
          { id: 'amt-feedback-reports', label: 'Reports', panel: 'amt-feedback_manager', tab: 'reports', Icon: ShieldSVG },
          { id: 'amt-feedback-suggestions', label: 'Suggestions', panel: 'amt-feedback_manager', tab: 'suggestions', Icon: ShieldSVG }
        ]
      },
      {
        id: 'amt-early-access-manager',
        label: 'Early Access Manager',
        guardian: true,
        items: [
          { id: 'amt-early-access-aics', label: 'Admin App Invite Codes', panel: 'amt-early_access_manager', tab: 'aics', Icon: ShieldSVG }
        ]
      }
    ] : [])
  ]
  const mobileNavigationItems = mobileNavigationGroups.flatMap(group => group.items)
  const activeNavigationItem = mobileNavigationItems.find(item => item.panel === panel && item.tab === tab)
    || mobileNavigationItems.find(item => item.panel === panel)
  const activeNavigationGroup = mobileNavigationGroups.find(group => group.items.some(item => item.panel === panel && item.tab === tab))
    || mobileNavigationGroups.find(group => group.items.some(item => item.panel === panel))
  const activeGroupId = activeNavigationGroup?.id

  const handlePanelSelect = ({ panel: nextPanel, tab: nextTab }) => {
    setPanel(nextPanel)
    setTab(nextTab)
    setMobileOpen(false)
    setExpandedMobileGroupId(null)
  }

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

  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow
    const originalDocumentOverflow = document.documentElement.style.overflow

    if (mobileOpen) {
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
    }

    return () => {
      document.body.style.overflow = originalBodyOverflow
      document.documentElement.style.overflow = originalDocumentOverflow
    }
  }, [mobileOpen])

  useEffect(() => {
    emitter.emit('control_panel.mobile_menu_open', mobileOpen)
    return () => {
      emitter.emit('control_panel.mobile_menu_open', false)
    }
  }, [mobileOpen])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900 && mobileOpen) {
        setMobileOpen(false)
        setExpandedMobileGroupId(null)
      }
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [mobileOpen])

  useEffect(() => {
    setExpandedDesktopGroupId(activeGroupId)
  }, [activeGroupId])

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

  // # Defining Rendered Containers
  const RenderNavigationButton = (item) => {
    const Icon = item.Icon
    const isActive = panel === item.panel && tab === item.tab

    return (
      <Button
        key={item.id}
        tooltipPlacement={'right'}
        contents={<>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', padding: '0 10px' }}>
            <Icon style={{
              fill: theme?.textino,
              height: 16,
              width: 16,
              flexShrink: '0'
            }}/>

            <div style={{ marginRight: 'auto', marginLeft: '15px', fontSize: 14, color: theme?.textino, textAlign: 'left' }}>
              {item.label}
            </div>

            <AngleSVG style={{
              margin: 'auto 0',
              height: 12,
              fill: theme?.textino,
              transform: 'rotate(180deg)',
              flexShrink: '0',
              opacity: isActive ? 1 : 0.6
            }}/>
          </div>
        </>}
        onClick={() => handlePanelSelect(item)}
        sx={{
          '& > button': {
            height: 50,
            color: theme?.textino,
            'background-color': 'transparent',
            borderStyle: 'none'
          }
        }}
      />
    )
  }

  const shouldRenderModerationDivider = (group, index) => (
    group.guardian && !mobileNavigationGroups[index - 1]?.guardian
  )

  const RenderModerationDivider = () => (
    <ModerationAccessDivider theme={theme}>
      <ShieldSVG />
    </ModerationAccessDivider>
  )

  const RenderSelectionContainer = () => (
    <DesktopSelectionContainer theme={theme} $open={desktopMenuOpen}>
      <h1 style={{
        margin: '0 0 10px 5px',
        padding: '4px 0',
        fontSize: 22,
        fontWeight: 400
      }}>
        Settings
      </h1>
      <section style={{
        overflowY: 'scroll',
        height: 'calc(100% - 50px)',
        margin: '0 -10px',
        padding: '0 10px',
        color: theme?.textino,
        fill: theme?.textino
      }}>
        {mobileNavigationGroups.map((group, index) => {
          const showModerationDivider = shouldRenderModerationDivider(group, index)

          return (
            <React.Fragment key={group.id}>
              {index > 0 && !showModerationDivider && (
                <div style={{
                  height: 1,
                  width: '100%',
                  backgroundColor: theme?.ashBay,
                  borderRadius: '100px',
                  margin: '4px 0'
                }}/>
              )}
              {showModerationDivider && RenderModerationDivider()}
              <DesktopGroupButton
                theme={theme}
                $guardian={group.guardian}
                $open={expandedDesktopGroupId === group.id}
                onClick={() => setExpandedDesktopGroupId(current => current === group.id ? null : group.id)}
              >
                <span>{group.label}</span>
                <AngleSVG />
              </DesktopGroupButton>
              <DesktopGroupItems $open={expandedDesktopGroupId === group.id}>
                {group.items.map(RenderNavigationButton)}
              </DesktopGroupItems>
            </React.Fragment>
          )
        })}
      </section>
    </DesktopSelectionContainer>
  )

  const RenderContentContainer = () => (
    <ContentContainer>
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
        case 'amt-data_manager':         return <AMT_DataManager {...{tab, setTab}} isAdminUser={userState?.permissionsLevel === 2}/>
        case 'amt-feedback_manager':     return <AMT_FeedbackManager {...{tab, setTab}}/>
        case 'amt-early_access_manager': return <AMT_EarlyAccessManager {...{tab, setTab}}/>
        }
      })()}
    </ContentContainer>
  )

  const RenderDesktopNavigation = () => (
    <DesktopNavBar theme={theme}>
      <DesktopMenuButton
        onClick={() => setDesktopMenuOpen(current => !current)}
        aria-label={desktopMenuOpen ? 'Hide control panel menu' : 'Show control panel menu'}
      >
        {desktopMenuOpen ? <AngleSVG /> : (
          <MobileMenuIcon>
            <MobileMenuBar />
            <MobileMenuBar />
          </MobileMenuIcon>
        )}
      </DesktopMenuButton>
      <DesktopTitle>
        <DesktopTitlePrimary>
          <span>{activeNavigationGroup?.label || 'Control Panel'}</span>
          <MobileTitleArrow>
            <AngleSVG />
          </MobileTitleArrow>
          <span>{activeNavigationItem?.label || 'Settings'}</span>
        </DesktopTitlePrimary>
      </DesktopTitle>
      <DesktopCloseButton onClick={() => emitModalPopEvent()} aria-label='Close control panel'>
        <XSVG />
      </DesktopCloseButton>
    </DesktopNavBar>
  )

  const RenderMobileNavigation = () => (
    <>
      <MobileNavBar theme={theme} $menuOpen={mobileOpen}>
        <MobileMenuButton
          onClick={() => setMobileOpen(current => {
            const next = !current
            if (!next) setExpandedMobileGroupId(null)
            if (next) setExpandedMobileGroupId(activeGroupId)
            return next
          })}
          aria-label={mobileOpen ? 'Close control panel menu' : 'Open control panel menu'}
        >
          {mobileOpen ? <XSVG /> : (
            <MobileMenuIcon>
              <MobileMenuBar />
              <MobileMenuBar />
            </MobileMenuIcon>
          )}
        </MobileMenuButton>
        {!mobileOpen && (
          <MobileTitle>
            <MobileTitlePrimary>
              <span>{activeNavigationGroup?.label || 'Control Panel'}</span>
              <MobileTitleArrow>
                <AngleSVG />
              </MobileTitleArrow>
              <span>{activeNavigationItem?.label || 'Settings'}</span>
            </MobileTitlePrimary>
          </MobileTitle>
        )}
      </MobileNavBar>

      <MobileSheet $open={mobileOpen} theme={theme}>
        {mobileNavigationGroups.map((group, index) => {
          const isExpanded = expandedMobileGroupId === group.id
          const showModerationDivider = shouldRenderModerationDivider(group, index)

          return (
            <React.Fragment key={group.id}>
              {showModerationDivider && RenderModerationDivider()}
              <MobileTopicSection>
                <MobileTopLevelButton
                  theme={theme}
                  onClick={() => setExpandedMobileGroupId(current => current === group.id ? null : group.id)}
                  $guardian={group.guardian}
                  $menuOpen={mobileOpen}
                  $delay={index * 45}
                >
                  <span>{group.label}</span>
                  <MobileTopicIndicator $open={isExpanded}>
                    <AngleSVG />
                  </MobileTopicIndicator>
                </MobileTopLevelButton>
                <MobileTopicItems $open={isExpanded}>
                  {group.items.map((item, itemIndex) => {
                    const Icon = item.Icon

                    return (
                      <MobileTopicItem
                        key={item.id}
                        onClick={() => handlePanelSelect(item)}
                        $active={panel === item.panel && tab === item.tab}
                        $open={isExpanded}
                        $delay={itemIndex * 40}
                      >
                        <Icon />
                        <span>{item.label}</span>
                      </MobileTopicItem>
                    )
                  })}
                </MobileTopicItems>
              </MobileTopicSection>
            </React.Fragment>
          )
        })}
      </MobileSheet>
    </>
  )

  return (
    <>
      <ControlPanelContainer $desktopMenuOpen={desktopMenuOpen}>
        {RenderDesktopNavigation()}
        {RenderMobileNavigation()}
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
  tab: 'customization'
}

ControlPanelModal.modalConfig = {
  mobileFullscreen: true,
  mobileTransparentChrome: true
}
