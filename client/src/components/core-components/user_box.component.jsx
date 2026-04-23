// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'
import Button from './button.component'
import AngleLeftSVG from '../../assets/svgs/angle-left.svg?react'
import { Link, useNavigate } from 'react-router-dom'
import ProfileCard from './profile-card.component'
import axios from 'axios'

import { clearAllCookies, getCookie } from '../../scripts/authCookies.js'
import { clearLocalStorage } from '../../scripts/global.js'
import { buildApiOrigin, buildApiUrl } from '../../scripts/buildServiceUrl.js'

import PreferencesSVG from '../../assets/svgs/preferences.svg?react'
import ExitSVG from '../../assets/svgs/exit.svg?react'
// Profile Selection SVGs
import IDSVG from '../../assets/svgs/mode-id.svg?react'
import ShopSVG from '../../assets/svgs/shop.svg?react'
// Redux Imports
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { emitModalPushEvent } from '../event-components/index.jsx'
import ControlPanelModal from '../../modals/control-panel/index.jsx'
import OrbComponent from '../fun-components/spirit-orb.component.jsx'

const ProfileCardWrapper = styled.div`
  background-color: ${props => props.theme.deepSpaceBay};
  padding: 0px;
  border-radius: 21px;
  margin: 10px;
  border-color: ${props => props.theme.ashBay};
  border-width: 1px;
  border-style: solid;
  overflow: hidden;

  user-select: none;
  -webkit-user-select: none; /* safari, old chrome */
  -moz-user-select: none;    /* old firefox */
  -ms-user-select: none;     /* old edge/ie */
`

const Options = styled.div`
  display: grid;
  grid-template-columns: auto auto auto auto auto;
  justify-content: center;
  align-items: center;
  background-color: ${props => props.theme.atmosphericBay};
`

const MetaInfo = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  background-color: ${props => props.theme.atmosphericBay};
  padding-top: 6px;
  padding-bottom: 2px;
  font-size: 10px;
  text-align: center;

  font-weight: 400;

  & > span:nth-child(1) { font-size: 11px; opacity: 0.3;  }
  & > span:nth-child(2) { font-size: 9px; opacity: 0.2; margin-top: 4px; }
  & > span:nth-child(3) { font-size: 12px; margin-top: 4px; }
`

const OrbInfo = styled.div`
  height: 35px;
  background-color: ${props => props.theme.deepSpaceBay};
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 13px;
  gap: 4px;
  overflow: hidden;
`

const CDN_URI = buildApiOrigin('cdn')

export default
function UserBox ({
  uuid,
  suid,
  username,
  primaryImagePath,
  secondaryImagePath,
  nameColor,
  primaryColor,
  secondaryColor,
  accessLevel,
  permissionsLevel,
  orbs,
  sx = {}
}) {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  const orgName = process.env.REACT_APP_ORG_NAME || 'PubSub Global Inc.'
  const { clearUserState } = useUserReduxState()
  const { clearPreferencesState } = usePreferencesReduxState()

  const logoutServerSide = async () => {
    const sjwt = getCookie('sjwt')
    if (!sjwt) return

    const uri = buildApiUrl('core', '/api/v1/core/access/logout')
    try {
      await axios.post(uri, undefined, { headers: { Authorization: `Bearer ${sjwt}`, context: 'logout' } })
    } catch {}
  }

  const props = {
    uuid,
    suid,
    username,
    primaryImagePath,
    secondaryImagePath,
    nameColor,
    primaryColor,
    secondaryColor,
    accessLevel,
    permissionsLevel,
    orbs
  }
  const formattedOrbCount = Number.isFinite(Number(orbs)) && Number(orbs) >= 0
    ? Number(orbs).toLocaleString()
    : 'Unavailable'

  return (
    <Button
      borderRadius={'999px'}
      sx={{
        height: 40,
        '& > button': {
          overflow: 'hidden',
          color: theme.textino,
          margin: '0',
          height: 40,
          padding: '0 4px',
          width: 'auto'
        },
        width: 'auto',
        ...sx
      }}
      menuContents={
        <ProfileCardWrapper
          theme={theme}
          primaryColor={primaryColor}
        >
          {/* Profile Card */}
          <ProfileCard
            { ...props }
            sx={{
              height: '225px',
              width: '225px'
            }}
          />

          <OrbInfo theme={theme}>
            <OrbComponent size='8px' color={theme._p_purple} sx={{ margin: '0 3px' }} animation='spin'/>
            <span>{formattedOrbCount}</span>
            <div style={{ opacity: 0.3 }}>orbs</div>
          </OrbInfo>

          {/* Company Information */}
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

          {/* Buttons for App Navigation */}
          <Options>
            <Button
              onClick={() => emitModalPushEvent(<ControlPanelModal panel='account' tab='customization'/> )}
              contents={
                <IDSVG
                  style={{
                    height: 16,
                    width: 16,
                    fill: theme?.textino
                  }}
                />}
              sx={{
                '& > button': {
                  width: 35,
                  height: 35,
                  borderRadius: '0 !important',
                  borderStyle: 'none',
                  backgroundColor: theme.atmosphericBay,
                  margin: 0
                }
              }}
              tooltipContents={'Profile'}
            />
            <Button
              onClick={() => emitModalPushEvent(<ControlPanelModal panel='preferences' tab='appearance'/> )}
              contents={
                <PreferencesSVG
                  style={{
                    height: 18,
                    width: 18,
                    fill: theme?.textino
                  }}
                />}
              sx={{
                '& > button': {
                  width: 35,
                  height: 35,
                  borderRadius: '0 !important',
                  borderStyle: 'none',
                  backgroundColor: theme.atmosphericBay,
                  margin: 0
                }
              }}
              tooltipContents={'Preferences'}
            />
            <Button
              onClick={() => emitModalPushEvent(<ControlPanelModal panel='shop' tab='access'/> )}
              contents={
                <ShopSVG
                  style={{
                    height: 16,
                    width: 16,
                    fill: theme?.textino
                  }}
                />}
              sx={{
                '& > button': {
                  width: 35,
                  height: 35,
                  borderRadius: '0 !important',
                  borderStyle: 'none',
                  backgroundColor: theme.atmosphericBay,
                  margin: 0
                }
              }}
              tooltipContents={'Shop'}
            />
            <Button
              onClick={() => {
                // UI render
                navigate('/login', { replace: true })

                // State management

                // delay by a tick to allow for component unmount processing
                // which use cookie data for graceful disconnects of sockets
                logoutServerSide()
                setTimeout(() => clearAllCookies(), 0) 
                clearLocalStorage()

                clearUserState()
                clearPreferencesState()
              }}
              contents={
                <ExitSVG
                  style={{
                    height: 18,
                    width: 18,
                    fill: theme?.textino
                  }}
                />
              }
              sx={{
                '& > button': {
                  width: 35,
                  height: 35,
                  borderRadius: '0 !important',
                  borderStyle: 'none',
                  backgroundColor: theme.atmosphericBay,
                  margin: 0
                }
              }}
              tooltipContents={'Logout'}
            />
          </Options>
        </ProfileCardWrapper>
      }
      menuOptions={{ placement: 'top' }}
      contents={
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <div style={{ position: 'relative' }}>
            <div style={{
              height: 30,
              width: 30,
              backgroundColor: theme.atmosphericBay,
              borderRadius: '999px',
              marginRight: '8px',
              overflow: 'hidden',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center'
            }}>
              <img src={primaryImagePath?.startsWith('blob:') ? primaryImagePath : CDN_URI + primaryImagePath} alt='Prof. Img.' style={{ minHeight: '100%', minWidth: '100%', objectFit: 'cover' }}/>
            </div>
          </div>

          <div
            style={{
              float: 'left',
              textAlign: 'left',
              marginRight: 5
            }}
          >
            <div style={{
              fontSize: 12
            }}>
              { username !== '' ? username : 'Username...'}
            </div>
            <div style={{
              fontSize: 10.5,
              opacity: 0.5
            }}>
              Menu
            </div>
          </div>

          <div>
            <AngleLeftSVG style={{
              height: 12,
              transform: 'rotate(180deg)',
              fill: theme.textino + '80',
              margin: '2px 7px 0 5px'
            }}/>
          </div>
        </div>
      }
    >
    </Button>
  )
}

UserBox.displayName = 'User Selection Box'
UserBox.propTypes = {
  uuid: PropTypes.string,
  suid: PropTypes.string,

  username: PropTypes.string,

  primaryImagePath: PropTypes.string,
  secondaryImagePath: PropTypes.string,

  nameColor: PropTypes.string,
  primaryColor: PropTypes.string,
  secondaryColor: PropTypes.string,

  accessLevel: PropTypes.number,
  permissionsLevel: PropTypes.number,

  orbs: PropTypes.number,

  sx: PropTypes.object
}
UserBox.defaultProps = {
  sx: {}
}
