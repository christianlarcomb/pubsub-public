// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'
import Button from '../core-components/button.component.jsx'

// Modals
import ReportSuspendModal from '../../modals/report_suspend.modal.jsx'

// Levels
import Tier0SVG from '../../assets/svgs/access/t0.svg?react'
import Tier1SVG from '../../assets/svgs/access/t1.svg?react'
import Tier2SVG from '../../assets/svgs/access/t2.svg?react'
import Tier3SVG from '../../assets/svgs/access/t3.svg?react'
import Tier4SVG from '../../assets/svgs/access/t4.svg?react'
import Tier5SVG from '../../assets/svgs/access/t5.svg?react'
import Tier6SVG from '../../assets/svgs/access/t6.svg?react'
// Indicators/Badges SVGs
import OriginalPosterSVG from '../../assets/svgs/original_poster.svg?react'
import CardModeratorSVG from '../../assets/svgs/shield-solid.svg?react'
import CommunityMasterSVG from '../../assets/svgs/strategy.svg?react'
import TimedOutSVG from '../../assets/svgs/slowdown.svg?react'
import SuspendedSVG from '../../assets/svgs/alert.notify.svg?react'
// Context Menu SVGs
import FlagSVG from '../../assets/svgs/flag.svg?react'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import ShieldSVG from '../../assets/svgs/shield-solid.svg?react'
// Event Emitter Handlers
import {
  emitNotificationEvent,
  emitContextMenuEvent,
  emitModalPushEvent
} from '../event-components/index.jsx'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'

import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'

const ProfileContainer = styled.div`
  border-radius: 20px;
  background: linear-gradient(${props => props.primaryColor}, ${props => props.secondaryColor});
  padding: 3px;
  height: 190px;
  width: 250px;
  color: white;

  ${props => props.sx}
`

const ProfileWrapper = styled.div`
  background-color: ${props => props.theme.atmosphericBay + 'E0'};
  height: 100%;
  width: 100%;
  border-radius: 18px;
  overflow: hidden;

  display: grid;
  grid-template-rows: 1fr auto;
`

const BannerContainer = styled.div`
  background-color: black;
  border-radius: 0px;
  display: flex;
  justify-content: center;
  align-items: center;
  overflow: hidden;
  position: relative;
`

const ProfileImage = styled.div`
  background-color: #1e1e1e76;
  backdrop-filter: blur(20px) saturate(120%);
  height: 70px;
  width: 70px;
  border-radius: 100%;
  border-style: solid;
  border-color: #000000;
  border-width: 2px;
  filter: drop-shadow(0 3px 0.50rem rgba(12,12,12,0.5));
  overflow: hidden;

  & > img {
    max-width: 100%;
    min-height: 100%;
    object-fit: cover;
  }
`

const BannerImage = styled.div`
  position: absolute;
  height: 100%;
  width: 100%;
  filter: brightness(0.6);
  display: flex;
  justify-content: center;
  align-items: center;
  & > img {
    min-width: 100%;
    min-height: 100%;
    object-fit: cover;
  }
`

const HeaderContainer = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  padding: 5px 0;
  gap: 3px;

  & > div:nth-child(1) {
    display: flex;
    justify-content: center;

    & > div { line-height: 1.15; }
    & > div:nth-child(1) {
      font-size: 16px;
      font-weight: 500;
      position: relative;
      color: ${props => props.nameColor}
    }
  }

  & > div:nth-child(2) {
    display: flex;
    justify-content: center;
    align-items: center;
    margin: 2px 0;
    gap: 3px;
  }
`

export default
function ProfileCard ({
  uuid,
  username,
  primaryImagePath,
  secondaryImagePath,
  nameColor,
  primaryColor,
  secondaryColor,
  accessLevel,
  permissionsLevel,
  attributes,
  sx,
  toggleContextMenu = false
}) {
  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()

  // Used for moderation ability checks
  const { userState } = useUserReduxState()

  const CDN_URI = buildApiOrigin('cdn')

  // Helpful self variables for moderation purposes
  const isSelf = humanReadableIdConvert(userState.uuid) === humanReadableIdConvert(uuid)
  const isSelfModeratorOrAdmin = userState?.permissionsLevel > 0
  const isSelfAdmin = userState?.permissionsLevel === 2

  // Helpful specified user variables
  const isUserModOrAdmin = permissionsLevel > 0
  const isUserSuspended = permissionsLevel < 0

  const constructedContextMenu = []

  const determineContextMenu = () => {
    // Helpful vars

    // Clear array
    constructedContextMenu.length = 0

    // Object definitions
    const safetyOpts = {
      title: 'Safety',
      items: []
    }
    safetyOpts.items.push(
      {
        icon: <FlagSVG style={{ height: 15, width: 15 }}/>,
        text: 'Report User',
        color: theme._p_red,
        callback: () => {
          emitModalPushEvent(<ReportSuspendModal id={uuid} title={'User'} token={'user'}/>)
        }
      }
    )

    const developerOpts = {
      title: 'Developer',
      items: []
    }
    developerOpts.items.push(
      {
        icon: <CopySVG style={{ height: 15, width: 15 }}/>,
        text: 'Copy Credentials',
        callback: async () => {
          await navigator.clipboard.writeText(`{uuid:${uuid},username:${username}}`)
          emitNotificationEvent('Copied', 'User Credentials Copied to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
        }
      }
    )
    
    const moderationOpts = {
      title: 'Community Master',
      items: []
    }
    moderationOpts.items.push(
      {
        icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
        text: `${isUserSuspended ? 'Unsuspend' : 'Suspend'} User`,
        color: theme._p_red,
        callback: () => {
          emitModalPushEvent(
            <ReportSuspendModal
              id={humanReadableIdConvert(uuid)}
              title={`${isUserSuspended ? 'Unsuspend': 'Suspend'} User`}
              type={isUserSuspended ? 'unsuspend': 'suspend'}
              context={'user'}
              sx={{
                outline: `2px solid red`,
                outlineOffset: '0px'
              }}
              durationsMode={!isUserSuspended} // duration not needed for unsuspensions
            />
          )
        }
      }
    )

    // Admin Feature (Promotion/Demotion of Permissions)
    const permissionsLevelValidForPromotionDemotion = permissionsLevel === 0 || permissionsLevel === 1
    isSelfAdmin && permissionsLevelValidForPromotionDemotion && moderationOpts.items.push({
      icon: <ShieldSVG style={{ height: 15, width: 15 }}/>,
      text: `${permissionsLevel === 1 ? 'Demote from Mod' : 'Promote to Mod'}`,
      color: theme._p_red,
      callback: () => {
        // Emit socket event
        const REQ = {
          _id: uuid,
          permLevelToSet: permissionsLevel === 1 ? 0 : 1,
          reasonKeys: [`Admin ${permissionsLevel === 1 ? 'demotion' : 'promotion'}`],
          otherMessage: `Admin ID: ${userState?.uuid}`
        }
        SESSION_SOCKET.emit(`set-perms#user`, REQ, (res) => {
          // Parse Status
          const { success } = res
          emitNotificationEvent(success ? 'Received' : 'Error', success ? `Permission ${permissionsLevel === 1 ? 'demotion' : 'promotion'} successful!` : 'Something went wrong. Try again later', '' , success ? 'green' : 'red')
        })
      }
    })

    // Generic Menu Pushes
    !isSelf && constructedContextMenu.push(safetyOpts)
    preferencesState?.AppConfig_Modes_DeveloperMode && constructedContextMenu.push(developerOpts)
    !isSelf && isSelfModeratorOrAdmin && constructedContextMenu.push(moderationOpts)

    return constructedContextMenu
  }

  return (
    <ProfileContainer
      primaryColor={primaryColor}
      secondaryColor={secondaryColor}
      sx={sx}
      onContextMenu={(e) => {
        if (toggleContextMenu) {
          if (determineContextMenu().length === 0) { return } // nothing to do with self yet

          e.preventDefault()
          emitContextMenuEvent({
            clientPos: {
              clientX: e.clientX,
              clientY: e.clientY
            },
            list: determineContextMenu(),
            show: true
          })
        }
      }}
    >
      <ProfileWrapper theme={theme}>
        <BannerContainer>
          <BannerImage>
            <img src={secondaryImagePath?.startsWith('blob:') ? secondaryImagePath : CDN_URI + secondaryImagePath} alt='Banner Image'/>
          </BannerImage>
          <ProfileImage style={{ borderColor: theme?.atmosphericBay }}>
            <img src={primaryImagePath?.startsWith('blob:') ? primaryImagePath : CDN_URI + primaryImagePath} alt='Profile Image'/>
          </ProfileImage>
        </BannerContainer>

        <HeaderContainer nameColor={nameColor}>
          {/* Username */}
          <div>
            <div>{username}</div>
          </div>
          {/* Profile Attributes */}
          <div>
            {/* Application Moderator or Admin Indicator */}
            { isUserModOrAdmin && (<>
              <Button contents={<CommunityMasterSVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'Community Master'}/>
            </>)}

            {/* Application Suspension Indicator */}
            { isUserSuspended && (<>
              <Button contents={<SuspendedSVG style={{ maxHeight: 15, maxWidth: 15, fill: theme._p_orange }}/>} height={'24px'} width={'24px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'Unavailable'}/>
            </>)}

            {/* Render Access Level */}
            {(() => {
              switch (accessLevel) {
              case -2: return <div/>
              case -1: return <Button contents={<Tier0SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'GUEST'}/>
              case 0: return <Button contents={<Tier1SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'TIER 1'}/>
              case 1: return <Button contents={<Tier2SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'TIER 2'}/>
              case 2: return <Button contents={<Tier3SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'TIER 3'}/>
              case 3: return <Button contents={<Tier4SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'TIER 4'}/>
              case 4: return <Button contents={<Tier5SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'TIER 5'}/>
              case 5: return <Button contents={<Tier6SVG style={{ maxHeight: 15, maxWidth: 15, fill: theme.textino }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'TIER 6'}/>
              }
            })()}

            {/* { (!!attributes?.isOriginalPoster || !!attributes?.isCardModerator || !!attributes?.isSuspended) && (
              <div style={{ width: 1, height: 12, backgroundColor: theme.ashBay }}/>
            )} */}

            {/* (is) Original Poster */}
            { (!!attributes?.isOriginalPoster) && (
              <Button contents={<OriginalPosterSVG style={{ maxHeight: 15, maxWidth: 15, fill: theme._p_orange }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'Original Poster'}/>
            )}

            {/* (is) Moderator */}
            { (!!attributes?.isCardModerator) && (
              <Button contents={<CardModeratorSVG style={{ maxHeight: 15, maxWidth: 15, fill: theme._p_blue }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'Card Moderator'}/>
            )}

            {/* (is) Timed Out from Card */}
            { (!!attributes?.isSuspended) && (
              <Button contents={<TimedOutSVG style={{ maxHeight: 15, maxWidth: 15, fill: theme._p_red }}/>} height={'22px'} width={'22px'} borderRadius={0} padding={0} margin={0} backgroundColor={'rgba(0,0,0,0)'} borderWidth={'0 0 1px 0'} borderColor={theme.ashBay} tooltipContents={'Timed Out'}/>
            )}
          </div>
        </HeaderContainer>
      </ProfileWrapper>
    </ProfileContainer>
  )
}

ProfileCard.propTypes = {
  uuid: PropTypes.string,
  suid: PropTypes.string,

  username: PropTypes.string,

  primaryImagePath: PropTypes.string,
  secondaryImagePath: PropTypes.string,
  nameColor: PropTypes.string,
  primaryColor: PropTypes.string,
  secondaryColor: PropTypes.string,

  attributes: PropTypes.object,

  accessLevel: PropTypes.number,
  permissionsLevel: PropTypes.number,

  toggleContextMenu: PropTypes.bool,

  sx: PropTypes.object
}
ProfileCard.defaultProps = {
  primaryColor: '#ffffff',
  secondaryColor: '#333333',
  nameColor: '#ffffff',

  profileImagePath: '',
  secondaryImagePath: '',

  username: 'Username...',

  attributes: {
    isOriginalPoster: false,
    isCardModerator: false,
    isTimedOut: false
  },

  accessLevel: -1,     // default is guest
  permissionsLevel: 0, // default is default

  isDemo: false,

  sx: {}
}
