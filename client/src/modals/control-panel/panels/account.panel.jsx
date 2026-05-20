// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useState, useContext, useEffect, useMemo } from 'react'
import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import styled, { ThemeContext } from 'styled-components'
import ProfileCard from '../../../components/core-components/profile-card.component.jsx'
import TabSelection from '../../../components/core-components/tab.component.jsx'
import DotImageSelector from '../../../components/core-components/dot-image-selector.component.jsx'
import ColorPicker from '../../../components/core-components/color_picker.component.jsx'
import Button from '../../../components/core-components/button.component.jsx'
import { emitModalPopAllEvent, emitModalPushEvent, emitNotificationEvent } from '../../../components/event-components/index.jsx'
import PasswordResetModal from './account.helpers/password-reset.modal.jsx'
import Enable2FATotpModal from './account.helpers/enable-2fa-totp.modal.jsx'
import Enable2FAEmailModal from './account.helpers/enable-2fa-email.modal.jsx'
import Disable2FAModal from './account.helpers/disable-2fa.modal.jsx'
import { SESSION_SOCKET } from '../../../state_management/managers/SocketStateManager.js'
import useUserReduxState from '../../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../../state_management/hooks/usePreferencesReduxState.js'
import { DemoDevices } from '../../../misc/demo_data/data.js'
import { clearAllCookies } from '../../../scripts/authCookies.js'
import { clearLocalStorage } from '../../../scripts/global.js'

import IdeaSVG from '../../../assets/svgs/bulb.svg?react'
import SuccessSVG from '../../../assets/svgs/check.svg?react'
import ErrorNotifySVG from '../../../assets/svgs/error.notify.svg?react'
import ComputerSVG from '../../../assets/svgs/computer.svg?react'
import PhoneDeviceSVG from '../../../assets/svgs/phone.svg?react'
import {
  MOBILE_VIEWPORT_MEDIA_QUERY,
  DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY
} from '../../../constants/viewport.constants.js'

const DEFAULT_IMAGES = {
  primary: [
    '/profile_defaults/primary/0.25x@astronaught.png',
    '/profile_defaults/primary/0.25x@chameleon.png',
    '/profile_defaults/primary/0.25x@coffee.png',
    '/profile_defaults/primary/0.25x@cyberpunk.png',
    '/profile_defaults/primary/0.25x@golden.png',
    '/profile_defaults/primary/0.25x@warrior.png',
    '/profile_defaults/primary/0.25x@night.png',
    '/profile_defaults/primary/0.25x@proud.png'
  ],
  secondary: [
    '/profile_defaults/secondary/0.5x@boat.png',
    '/profile_defaults/secondary/0.5x@cybercity.png',
    '/profile_defaults/secondary/0.5x@lights.png',
    '/profile_defaults/secondary/0.5x@marble.png',
    '/profile_defaults/secondary/0.5x@paint.png',
    '/profile_defaults/secondary/0.5x@photo.png',
    '/profile_defaults/secondary/0.5x@sky.png',
    '/profile_defaults/secondary/0.5x@vancity.png'
  ]
}

const DEMO_DEVICES_MODE = false

const ResponsivePanelGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(160px, 0.42fr) 1px minmax(0, 0.58fr);
  gap: 24px;
  color: ${props => props.theme?.textino};
  height: 100%;
  margin: 0 auto;
  max-width: 760px;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;

  @media ${DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY} {
    grid-template-columns: 1fr;
    gap: 18px;
    height: auto;
    min-height: 100%;
    box-sizing: border-box;
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding: 58px 14px 32px;
    overflow-y: auto;
  }
`

const ResponsivePanelColumn = styled.div`
  margin: ${props => props.$align === 'left' ? 'auto 0 auto auto' : 'auto auto auto 0'};
  padding: ${props => props.$padded ? '20px 0' : '0'};
  min-width: 0;
  width: 100%;

  @media ${DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY} {
    margin: 0;
    padding: ${props => props.$padded ? '8px 0 0' : '0'};
    width: 100%;
  }
`

const ResponsiveDivider = styled.div`
  width: 1px;
  height: 30%;
  margin: auto 0;
  background-color: ${props => props.theme.ashBay + '40'};

  @media ${DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY} {
    display: none;
  }
`

const SettingsColumn = styled.div`
  width: 300px;

  @media ${DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY} {
    width: 100%;
    max-width: 360px;
    margin: 0 auto;
  }
`

const AccountContentSection = styled.section`
  height: 100%;

  @media ${DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY} {
    min-height: 0;
    overflow-y: auto;
  }
`

const ProfilePreviewWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  margin-top: 15px;
`

const ProfilePreviewLabel = styled.div`
  color: ${props => props.theme?.textino};
  font-size: 12px;
  opacity: 0.42;
  text-align: center;
`

const CenteredControlSection = styled.section`
  margin-bottom: 30px;
  line-height: 1.2;
  display: flex;
  flex-direction: column;
  align-items: left;
`

const AccountSurfaceCard = styled.div`
  margin: 10px 0;
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 20px;
  background-color: ${props => props.theme.deepSpaceBay};
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  max-width: 100%;
  min-width: 0;
`

const RecommendationRow = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  align-items: center;
  min-width: 0;

  > div:last-child {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`

const RecommendationIcon = styled.div`
  height: 40px;
  width: 40px;
  border-radius: 12px;
  background-color: ${props => props.$color};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`

const AccountActionSection = styled.section`
  margin-bottom: 20px;
  line-height: 1.2;
`

const DeviceList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  min-width: 0;
`

const DeviceRow = styled.div`
  align-items: center;
  background: ${props => props.theme.deepSpaceBay};
  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 14px;
  display: flex;
  gap: 10px;
  padding: 10px;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;

  @media ${DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY} {
    align-items: flex-start;
    flex-wrap: wrap;
  }
`

const DeviceIconBox = styled.div`
  align-items: center;
  display: flex;
  flex: 0 0 30px;
  height: 30px;
  justify-content: center;
  width: 30px;

  svg {
    fill: ${props => props.theme.textino};
    height: 21px;
    width: 21px;
  }
`

const DeviceInfo = styled.div`
  flex: 1;
  min-width: 0;
`

const DeviceName = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;

  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`

const CurrentDeviceBadge = styled.span`
  border: 1px solid ${props => props.theme._p_purple};
  border-radius: 999px;
  color: ${props => props.theme.textino};
  flex: 0 0 auto;
  font-size: 10px;
  font-weight: 500;
  padding: 2px 7px;
`

const DeviceMeta = styled.div`
  font-size: 12px;
  opacity: 0.58;
`

const DeviceNote = styled.div`
  color: ${props => props.theme._p_orange};
  font-size: 12px;
  line-height: 1.2;
  margin-top: 4px;
`

const DeviceDisconnectButton = styled.button`
  background: ${props => props.theme.deepSpaceBay};
  border: 1px solid ${props => props.theme._p_red};
  border-radius: 999px;
  color: ${props => props.theme.textino};
  cursor: pointer;
  flex: 0 0 auto;
  font-size: 12px;
  padding: 7px 10px;
  max-width: 100%;

  &:disabled {
    border-color: ${props => props.theme.ashBay};
    cursor: not-allowed;
    opacity: 0.42;
  }
`

export default
function AccountPanel ({
  tab,

  userState,
  setUserState,
  setImageBlobs
}) {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  const { clearUserState } = useUserReduxState()
  const { clearPreferencesState } = usePreferencesReduxState()
  const accountActionButtonSx = (borderColor, width = '220px') => ({
    margin: '5px 0',
    '& > button': {
      height: 46,
      width,
      borderRadius: 10,
      backgroundColor: theme.deepSpaceBay,
      borderColor,
      color: theme.textino,
      borderStyle: 'solid',
      borderWidth: 1,
      fontSize: 13
    }
  })

  const [profileImageTab, setProfileImageTab] = useState('avatar')
  const [profileColorTab, setProfileColorTab] = useState('name')
  const [devices, setDevices] = useState([])
  const [isLoadingDevices, setIsLoadingDevices] = useState(false)
  const [disconnectingSuids, setDisconnectingSuids] = useState([])

  // (moved to modals)

  // Historically Uploaded Images
  const ReversedHUIPrimaryArray = useMemo(() => {
    return [...userState?.uploadedPrimaryImageSet].reverse()
  }, [userState?.uploadedPrimaryImageSet])

  const ReversedHUISecondaryArray = useMemo(() => {
    return [...userState?.uploadedSecondaryImageSet].reverse()
  }, [userState?.uploadedSecondaryImageSet])

  const formatDeviceDate = (dateEpoch) => {
    const n = Number(dateEpoch)
    if (!Number.isFinite(n) || n <= 0) return 'Recent session'
    return `Last seen ${new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  }

  const cleanupCurrentDeviceSession = () => {
    navigate('/login', { replace: true })
    emitModalPopAllEvent()
    setTimeout(() => clearAllCookies(), 0)
    clearLocalStorage()
    clearUserState()
    clearPreferencesState()
  }

  const fetchDevices = () => {
    if (DEMO_DEVICES_MODE) {
      const [firstDevice, ...remainingDevices] = DemoDevices
      setDevices([
        { ...firstDevice, suid: String(userState?.suid || firstDevice.suid) },
        ...remainingDevices
      ])
      return
    }

    if (!SESSION_SOCKET?.socket?.connected) {
      setDevices([])
      emitNotificationEvent('Error', 'Session is not connected.', <ErrorNotifySVG/>, 'red')
      return
    }

    setIsLoadingDevices(true)
    SESSION_SOCKET?.emit('fetch#devices', {}, (ack) => {
      setIsLoadingDevices(false)
      if (ack?.success) {
        setDevices(ack?.data || [])
        return
      }

      setDevices([])
      emitNotificationEvent('Error', ack?.message || 'Failed to load devices.', <ErrorNotifySVG/>, 'red')
    })
  }

  const disconnectDevice = (suid) => {
    const normalizedSuid = String(suid || '')
    if (!normalizedSuid) return
    const isCurrentDevice = String(userState?.suid || '') === normalizedSuid

    if (DEMO_DEVICES_MODE) {
      setDevices(prev => prev.filter(device => String(device?.suid || '') !== normalizedSuid))
      if (isCurrentDevice) cleanupCurrentDeviceSession()
      return
    }

    setDisconnectingSuids(prev => [...prev, normalizedSuid])
    SESSION_SOCKET?.emit('disconnect#devices', { suids: [normalizedSuid] }, (ack) => {
      setDisconnectingSuids(prev => prev.filter(value => value !== normalizedSuid))
      if (!ack?.success) {
        emitNotificationEvent('Error', ack?.message || 'Failed to disconnect device.', <ErrorNotifySVG/>, 'red')
        return
      }

      setDevices(prev => prev.filter(device => String(device?.suid || '') !== normalizedSuid))
      emitNotificationEvent('Device Disconnected', 'The selected device was disconnected.', <SuccessSVG/>, 'green')
      if (ack?.data?.includesCurrentSession || isCurrentDevice) cleanupCurrentDeviceSession()
    })
  }

  useEffect(() => {
    if (tab !== 'devices') return
    fetchDevices()
  }, [tab])

  useEffect(() => {
    const handleDevicesUpdated = (payload = {}) => {
      if (tab !== 'devices') return
      if (Array.isArray(payload?.devices)) {
        setDevices(payload.devices)
        return
      }
      fetchDevices()
    }

    SESSION_SOCKET?.on('devices#updated', handleDevicesUpdated)

    return () => {
      SESSION_SOCKET?.off('devices#updated', handleDevicesUpdated)
    }
  }, [tab])

  const CustomizationTab = () => (
    <ResponsivePanelGrid theme={theme}>
      {/* Left Panel */}
      <ResponsivePanelColumn $align='left'>
        <ProfilePreviewWrap>
          <ProfileCard { ...userState } />
          <ProfilePreviewLabel theme={theme}>Preview</ProfilePreviewLabel>
        </ProfilePreviewWrap>
      </ResponsivePanelColumn>
      <ResponsiveDivider theme={theme}/>

      {/* Right Panel */}
      <ResponsivePanelColumn $padded>
        <SettingsColumn>
          {/* Profile Images */}
          <section style={{ marginBottom: 30, lineHeight: 1.2 }}>
            <div style={{ fontSize: 17 }}>Images</div>
            <TabSelection
              tabs={['Avatar', 'Banner']}
              stateMirror={ setProfileImageTab }
              initTab={'avatar'}
            />
            <DotImageSelector
              modes={{ upload: true }}
              images={profileImageTab === 'avatar' ? [...ReversedHUIPrimaryArray, ...DEFAULT_IMAGES?.primary] : [...ReversedHUISecondaryArray, ...DEFAULT_IMAGES?.secondary] }
              stateMirror={image => {
                // Determining if string or blob
                const isImageString = typeof image === 'string'

                // Updating path state based on pre-existing path string or Blob URL
                switch (profileImageTab) {
                case 'avatar':
                  setUserState({ primaryImagePath: isImageString ? image : URL.createObjectURL(image) })
                  !isImageString && setImageBlobs(prev => ({ ...prev, primaryImageBlob: image }))
                  break
                case 'banner':
                  setUserState({ secondaryImagePath: isImageString ? image : URL.createObjectURL(image) })
                  !isImageString && setImageBlobs(prev => ({ ...prev, secondaryImageBlob: image }))
                }
              }}
              sx={{
                'grid-template-rows': '55px 55px 55px'
              }}
            />
          </section>

          {/* Profile Colors */}
          <CenteredControlSection>
            <div style={{ fontSize: 17 }}>Colors</div>
            <TabSelection
              tabs={['Name', 'Card Top', 'Card Bottom']}
              stateMirror={ setProfileColorTab }
              initTab={'name'}
            />
            <ColorPicker
              sx={{
                margin: '6px auto 0'
              }}
              stateMirror={(colors) => {
                switch (profileColorTab) {
                case 'name': return setUserState({ nameColor: colors[0] })
                case 'card top': return setUserState({ primaryColor: colors[0] })
                case 'card bottom': return setUserState({ secondaryColor: colors[0] })
                }
              }}
            />
          </CenteredControlSection>
        </SettingsColumn>
      </ResponsivePanelColumn>
    </ResponsivePanelGrid>
  )

  const CredentialsTab = () => (
    <ResponsivePanelGrid theme={theme}>
      {/* Left Panel - Credentials Overview (no security recommendations here) */}
      <ResponsivePanelColumn $align='left'>
        <section style={{ margin: '10px 0', lineHeight: 1.2 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Recommendations</div>
          <AccountSurfaceCard theme={theme}>
            <RecommendationRow>
              <RecommendationIcon $color={theme._p_orange}>
                <IdeaSVG style={{ height: 21, fill: 'white', marginTop: 1 }} />
              </RecommendationIcon>
              <div>Reset password every 6 mo.</div>
            </RecommendationRow>
          </AccountSurfaceCard>
        </section>
      </ResponsivePanelColumn>
      
      <ResponsiveDivider theme={theme}/>

      {/* Right Panel */}
      <ResponsivePanelColumn $padded>
        {/* Password Reset */}
        <AccountActionSection>
          <div style={{ fontSize: 17 }}>Password Reset</div>
          <div style={{ fontSize: 14, opacity: 0.58 }}>Begin the password reset process.</div>
          <Button
            text={'Reset Password'}
            onClick={() => emitModalPushEvent(<PasswordResetModal/>)}
            sx={accountActionButtonSx(theme._p_purple, '175px')}
          />
        </AccountActionSection>

      </ResponsivePanelColumn>
    </ResponsivePanelGrid>
  )

  const SecurityTab = () => {
    // all 2FA flows handled via modals now

    return (
      <ResponsivePanelGrid theme={theme}>
        {/* Left Panel */}
        <ResponsivePanelColumn $align='left'>
          <section style={{ margin: '10px 0', lineHeight: 1.2 }}>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Recommendations</div>
            <AccountSurfaceCard theme={theme}>
              <RecommendationRow>
                <RecommendationIcon $color={userState?.is2faTotpEnabled ? theme._p_green : theme._p_orange}>
                  {userState?.is2faTotpEnabled ? (
                    <SuccessSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  ) : (
                    <IdeaSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  )}
                </RecommendationIcon>
                <div>{userState?.is2faTotpEnabled ? 'Authenticator App Enabled' : 'Enable Authenticator App'}</div>
              </RecommendationRow>

              <RecommendationRow>
                <RecommendationIcon $color={userState?.is2faEmailEnabled ? theme._p_green : theme._p_orange}>
                  {userState?.is2faEmailEnabled ? (
                    <SuccessSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  ) : (
                    <IdeaSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  )}
                </RecommendationIcon>
                <div>{userState?.is2faEmailEnabled ? 'Email 2FA Enabled' : 'Enable Email 2FA'}</div>
              </RecommendationRow>

            </AccountSurfaceCard>
          </section>
        </ResponsivePanelColumn>

        <ResponsiveDivider theme={theme}/>

        {/* Right Panel */}
        <ResponsivePanelColumn $padded>
          <div style={{ marginBottom: 20, lineHeight: 1.2 }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>Multi-Factor Authentication</div>
            <div style={{ fontSize: 14, opacity: 0.58 }}>Protect your account with an additional layer of security.</div>
          </div>

          {/* Authenticator App */}
          <AccountActionSection>
            <div style={{ fontSize: 16 }}>Authenticator App</div>
            <div style={{ fontSize: 14, opacity: 0.58 }}>Use Microsoft/Google Authenticator</div>
            <Button
              text={userState?.is2faTotpEnabled ? 'Disable' : 'Enable Authenticator App'}
              onClick={userState?.is2faTotpEnabled ? () => emitModalPushEvent(<Disable2FAModal method="totp" />) : () => emitModalPushEvent(<Enable2FATotpModal/>)}
              sx={accountActionButtonSx(userState?.is2faTotpEnabled ? theme._p_red : theme._p_purple)}
            />
            {false && null}
          </AccountActionSection>

          {/* Email 2FA */}
          <AccountActionSection>
            <div style={{ fontSize: 17 }}>Email 2FA</div>
            <div style={{ fontSize: 14, opacity: 0.58 }}>Receive a 6-digit code by email</div>
            <Button
              text={userState?.is2faEmailEnabled ? 'Disable' : 'Enable Email 2FA'}
              onClick={userState?.is2faEmailEnabled ? () => emitModalPushEvent(<Disable2FAModal method="email" />) : () => emitModalPushEvent(<Enable2FAEmailModal/>)}
              sx={accountActionButtonSx(userState?.is2faEmailEnabled ? theme._p_red : theme._p_purple)}
            />
            {false && null}
          </AccountActionSection>
        </ResponsivePanelColumn>
      </ResponsivePanelGrid>
    )
  }

  const DevicesTab = () => (
    <ResponsivePanelGrid theme={theme}>
      <ResponsivePanelColumn $align='left'>
        <section style={{ margin: '10px 0', lineHeight: 1.2 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Active Devices</div>
          <AccountSurfaceCard theme={theme}>
            <RecommendationRow>
              <RecommendationIcon $color={theme._p_purple}>
                <ComputerSVG style={{ height: 20, fill: 'white', marginTop: 1 }} />
              </RecommendationIcon>
              <div>{devices.length} active {devices.length === 1 ? 'device' : 'devices'}</div>
            </RecommendationRow>
          </AccountSurfaceCard>
        </section>
      </ResponsivePanelColumn>

      <ResponsiveDivider theme={theme}/>

      <ResponsivePanelColumn $padded>
        <div style={{ marginBottom: 20, lineHeight: 1.2 }}>
          <div style={{ fontSize: 20, fontWeight: 600 }}>Devices</div>
          <div style={{ fontSize: 14, opacity: 0.58 }}>Review and disconnect active sessions.</div>
        </div>

        <DeviceList>
          {devices.map(device => {
            const suid = String(device?.suid || '')
            const isMobile = device?.deviceClass === 'mobile'
            const isDisconnecting = disconnectingSuids.includes(suid)
            const isCurrentDevice = device?.isCurrentDevice === true || String(userState?.suid || '') === suid

            return (
              <DeviceRow key={suid} theme={theme}>
                <DeviceIconBox theme={theme}>
                  {isMobile ? <PhoneDeviceSVG/> : <ComputerSVG/>}
                </DeviceIconBox>
                <DeviceInfo>
                  <DeviceName>
                    <span>{device?.deviceName || 'Unknown device'}</span>
                    {isCurrentDevice && <CurrentDeviceBadge theme={theme}>This device</CurrentDeviceBadge>}
                  </DeviceName>
                  <DeviceMeta>{formatDeviceDate(device?.dateEpoch || device?.connectedAt)}</DeviceMeta>
                  {isCurrentDevice && (
                    <DeviceNote theme={theme}>
                      WARNING: You will be signed out of this device if you disconnect it.
                    </DeviceNote>
                  )}
                </DeviceInfo>
                <DeviceDisconnectButton
                  type='button'
                  theme={theme}
                  disabled={isDisconnecting}
                  onClick={() => disconnectDevice(suid)}
                >
                  {isDisconnecting ? 'Disconnecting...' : 'Disconnect'}
                </DeviceDisconnectButton>
              </DeviceRow>
            )
          })}
          {!isLoadingDevices && devices.length === 0 && (
            <div style={{ fontSize: 13, opacity: 0.58 }}>No active devices found.</div>
          )}
        </DeviceList>
      </ResponsivePanelColumn>
    </ResponsivePanelGrid>
  )

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto 1fr',
      overflowY: 'auto'
    }}>
      <AccountContentSection>
        {(() => {
          switch (tab) {
          case 'customization': return CustomizationTab()
          case 'credentials': return CredentialsTab()
          case 'security': return SecurityTab()
          case 'devices': return DevicesTab()
          }
        })()}
      </AccountContentSection>
    </div>
  )
}

AccountPanel.displayName = 'Account Panel'
AccountPanel.propTypes = {
  tab: PropTypes.string,

  userState: PropTypes.object,
  setUserState: PropTypes.func,
  setImageBlobs: PropTypes.func
}
AccountPanel.defaultProps = {
  userState: undefined,
  setUserState: () => {},
  setImageBlobs: () => {}
}
