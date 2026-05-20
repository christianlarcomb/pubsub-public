// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useMemo } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { Link, useNavigate } from 'react-router-dom'
import { Portal } from 'react-portal'
import axios from 'axios'

import Button from '../../components/core-components/button.component.jsx'
import ProfileCard from '../../components/core-components/profile-card.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'
import {
  UserProfileBitsWatchRow,
  UserProfileSocialRow,
  resolveSocialCountsFromUserState
} from '../../components/core-components/user-profile-secondary-stats.component.jsx'
import ControlPanelModal from '../../modals/control-panel/index.jsx'
import { emitModalPushEvent } from '../../components/event-components/index.jsx'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { clearAllCookies, getCookie } from '../../scripts/authCookies.js'
import { clearLocalStorage } from '../../scripts/global.js'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { useMobileRouteFrame } from '../../components/core-components/mobile-route-frame.component.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

import AppLogoAccessMode from '../../components/core-components/app-logo-access-mode.component.jsx'
import PencilSVG from '../../assets/svgs/pencil.svg?react'
import PreferencesSVG from '../../assets/svgs/preferences.svg?react'
import ShopSVG from '../../assets/svgs/shop.svg?react'
import ExitSVG from '../../assets/svgs/exit.svg?react'

const Container = styled.div`
  height: 100%;
  width: 100%;
  padding: 52px 16px 16px;
  display: flex;
  justify-content: center;
  box-sizing: border-box;
`

const HomeShell = styled.div`
  width: min(720px, 100%);
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 5px;
  color: ${props => props.theme.textino};
`

const ProfileCardFrame = styled.div`
  position: relative;
  width: 100%;
`

const CustomizeIcon = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;

  & > svg {
    width: 18px;
    height: 18px;
    fill: ${props => props.theme.textino};
  }
`

const ActionStack = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0;
  margin-top: auto;
  padding-bottom: 4px;
`

const ActionDivider = styled.div`
  width: 100%;
  height: 1px;
  align-self: center;
  background-color: ${props => props.theme.ashBay};
`

const ActionContents = styled.div`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 9px;
  padding: 0 2px;
  box-sizing: border-box;
  color: ${props => props.theme.textino};
  font-weight: 650;
`

const MetaInfo = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 10px 0 2px;
  font-size: 10px;
  text-align: center;
  font-weight: 400;

  & > span:nth-child(1) { font-size: 11px; opacity: 0.3; }
  & > span:nth-child(2) { font-size: 9px; opacity: 0.2; margin-top: 4px; }
  & > span:nth-child(3) { font-size: 12px; margin-top: 4px; }
  & a { color: ${props => props.theme.textino}; }
`

const NavBarContainer = styled.div`
  display: flex;
  height: 100%;
  width: calc(100% - 20px);
  justify-content: space-between;
  align-items: center;
  padding: 0 10px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    display: none;
  }
`

export default
function HomeView () {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  const { activeRouteKey } = useMobileRouteFrame()
  const { userState, clearUserState } = useUserReduxState()
  const { clearPreferencesState } = usePreferencesReduxState()
  const orgName = process.env.REACT_APP_ORG_NAME || 'PubSub Global Inc.'
  const { followersFormatted, followingFormatted } = useMemo(
    () => resolveSocialCountsFromUserState({
      followers: userState?.followers,
      following: userState?.following,
      social: userState?.social,
      relationships: userState?.relationships,
      profile: userState?.profile
    }),
    [
      userState?.followers,
      userState?.following,
      userState?.social,
      userState?.relationships,
      userState?.profile
    ]
  )

  const logoutServerSide = async () => {
    const sjwt = getCookie('sjwt')
    if (!sjwt) return

    const uri = buildApiUrl('core', '/api/v1/core/access/logout')
    try {
      await axios.post(uri, undefined, { headers: { Authorization: `Bearer ${sjwt}`, context: 'logout' } })
    } catch {}
  }

  const logout = () => {
    navigate('/login', { replace: true })

    // Delay cookie cleanup so socket unmounts can still read auth state.
    logoutServerSide()
    setTimeout(() => clearAllCookies(), 0)
    clearLocalStorage()

    clearUserState()
    clearPreferencesState()
  }

  return (<>
    <Container>
      <HomeShell theme={theme}>
        <ProfileCardFrame>
          <ProfileCard
            {...userState}
            sx={{
              height: '170px',
              width: '100%',
              boxSizing: 'border-box'
            }}
          />
          <Button
            contents={<CustomizeIcon theme={theme}><PencilSVG/></CustomizeIcon>}
            width={'36px'}
            height={'36px'}
            borderRadius={'100%'}
            backgroundColor={theme.atmosphericBay}
            borderColor={theme.ashBay}
            tooltipContents={'Customize Profile'}
            tooltipPlacement={'bottom'}
            onClick={() => emitModalPushEvent(<ControlPanelModal panel='account' tab='customization'/>)}
            position={'absolute'}
            sx={{
              top: '10px',
              right: '10px',
              zIndex: 2,
              '& > button': {
                margin: '0 !important',
                padding: 0,
                boxSizing: 'border-box',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.55), 0 1px 3px rgba(0, 0, 0, 0.45)'
              }
            }}
          />
        </ProfileCardFrame>

        <UserProfileSocialRow
          followersFormatted={followersFormatted}
          followingFormatted={followingFormatted}
        />
        <UserProfileBitsWatchRow bits={userState?.bits} watchSeconds={userState?.watchSeconds}/>

        <ActionStack>
          <Button
            text={'Preferences'}
            contents={
              <ActionContents theme={theme}>
                <PreferencesSVG style={{ height: 16, width: 16, fill: theme.textino }}/>
                <span>Preferences</span>
              </ActionContents>
            }
            width={'100%'}
            height={'50px'}
            margin={'0'}
            borderRadius={'10px'}
            backgroundColor={'rgba(0,0,0,0)'}
            borderColor={theme.ashBay}
            onClick={() => emitModalPushEvent(<ControlPanelModal panel='preferences' tab='appearance'/>)}
          />
          <ActionDivider theme={theme}/>
          <Button
            text={'Shop'}
            contents={
              <ActionContents theme={theme}>
                <ShopSVG style={{ height: 16, width: 16, fill: theme.textino }}/>
                <span>Shop</span>
              </ActionContents>
            }
            width={'100%'}
            height={'50px'}
            margin={'0'}
            borderRadius={'10px'}
            backgroundColor={'rgba(0,0,0,0)'}
            borderColor={theme.ashBay}
            onClick={() => emitModalPushEvent(<ControlPanelModal panel='shop' tab='passes'/>)}
          />
          <ActionDivider theme={theme}/>
          <Button
            text={'LogOut'}
            contents={
              <ActionContents theme={theme}>
                <ExitSVG style={{ height: 16, width: 16, fill: theme.textino }}/>
                <span>LogOut</span>
              </ActionContents>
            }
            width={'100%'}
            height={'50px'}
            margin={'0'}
            borderRadius={'10px'}
            backgroundColor={'rgba(0,0,0,0)'}
            borderColor={theme.ashBay}
            onClick={logout}
          />
          <MetaInfo theme={theme}>
            <span>{`Host | ${orgName}`}</span>
            <span>Copyright © 2026 PubSub Global Inc. All rights reserved.</span>
            <span style={{ display: 'flex', gap: 3, fontWeight: 300 }}>
              <Link to={'/about'} target='_blank' rel='noopener noreferrer' style={{ fontWeight: 400 }}>About</Link>
              •
              <Link to={'/contact'} target='_blank' rel='noopener noreferrer' style={{ fontWeight: 400 }}>Contact</Link>
              •
              <Link to={'/legal'} target='_blank' rel='noopener noreferrer' style={{ fontWeight: 400 }}>Legal</Link>
            </span>
          </MetaInfo>
        </ActionStack>
      </HomeShell>
    </Container>

    {activeRouteKey === 'home' && <Portal node={document && document.getElementById('navbar-portal-landing')}>
      <NavBarContainer>
        <Button
          sx={{
            '& > button': {
              height: 40,
              backgroundColor: theme.atmosphericBay,
              margin: 0,
              borderStyle: 'none !important'
            }
          }}
          borderRadius={'8px'}
          contents={<AppLogoAccessMode height={22} fill={theme.textino} labelFontSize={12}/>}
          tooltipContents={'Home Page'}
          onClick={() => { navigate('/', { replace: false }) }}
        />
        <UserBox {...userState} tooltipContents={'Profile'}/>
      </NavBarContainer>
    </Portal>}
  </>)
}
