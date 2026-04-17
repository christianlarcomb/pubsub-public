// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useState, useContext, useMemo } from 'react'
import PropTypes from 'prop-types'
import { ThemeContext } from 'styled-components'
import ProfileCard from '../../../components/core-components/profile-card.component.jsx'
import TabSelection from '../../../components/core-components/tab.component.jsx'
import DotImageSelector from '../../../components/core-components/dot-image-selector.component.jsx'
import DotColorPicker from '../../../components/core-components/dot-colorpicker.component.jsx'
import Button from '../../../components/core-components/button.component.jsx'
import Form from '../../../components/core-components/form.component.jsx'
import { emitModalPushEvent } from '../../../components/event-components/index.jsx'
import PasswordResetModal from './account.helpers/password-reset.modal.jsx'
import Enable2FATotpModal from './account.helpers/enable-2fa-totp.modal.jsx'
import Enable2FAEmailModal from './account.helpers/enable-2fa-email.modal.jsx'
import Disable2FAModal from './account.helpers/disable-2fa.modal.jsx'

import IdeaSVG from '../../../assets/svgs/bulb.svg?react'
import SuccessSVG from '../../../assets/svgs/check.svg?react'
// Views
import TabSection from './tab-section.panel.jsx'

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

export default
function AccountPanel ({
  tab, setTab,

  userState,
  setUserState,
  setImageBlobs
}) {
  const theme = useContext(ThemeContext)

  const [profileImageTab, setProfileImageTab] = useState('avatar')
  const [profileColorTab, setProfileColorTab] = useState('name')

  // (moved to modals)

  // Historically Uploaded Images
  const ReversedHUIPrimaryArray = useMemo(() => {
    return [...userState?.uploadedPrimaryImageSet].reverse()
  }, [userState?.uploadedPrimaryImageSet])

  const ReversedHUISecondaryArray = useMemo(() => {
    return [...userState?.uploadedSecondaryImageSet].reverse()
  }, [userState?.uploadedSecondaryImageSet])

  const CustomizationTab = () => (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '45% 1px 55%',
      gap: 30,
      color: theme?.textino,
      height: '100%'
    }}>
      {/* Left Panel */}
      <div style={{ margin: 'auto 0 auto auto' }}>
        <section style={{ margin: '10px 0', lineHeight: 1.2 }}>
          <div style={{
            fontSize: 18,
            fontWeight: 600
          }}>Profile Customization</div>
          <div style={{ opacity: 0.5 }}>Profile Card</div>
        </section>
        <ProfileCard { ...userState } />
      </div>
      <div style={{ width: '1px', height: '30%', margin: 'auto 0', backgroundColor: theme.ashBay+'40' }}/>

      {/* Right Panel */}
      <div style={{ margin: 'auto auto auto 0', padding: '20px 0' }}>
        <div style={{ width: 300 }}>
          {/* Profile Images */}
          <section style={{ marginBottom: 30, lineHeight: 1.2 }}>
            <div style={{ fontSize: 17 }}>Profile Images</div>
            <div style={{ fontSize: 14, opacity: 0.5 }}>Images | Recent & Uploaded</div>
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
                'grid-template-rows': '55px 55px 55px',
                button: { borderRadius: '0 !important' }
              }}
            />
          </section>

          {/* Profile Colors */}
          <section style={{ marginBottom: 30, lineHeight: 1.2 }}>
            <div style={{ fontSize: 17 }}>Profile Colors</div>
            <TabSelection
              tabs={['Name', 'Card Top', 'Card Bottom']}
              stateMirror={ setProfileColorTab }
              initTab={'name'}
            />
            <DotColorPicker
              sx={{
                button: { borderRadius: '0 !important' },
                'grid-template-rows': '55px 55px 55px',
                'grid-template-columns': '1fr 1fr 1fr 1fr 1fr',
                gap: 6
              }}
              stateMirror={(colors) => {
                switch (profileColorTab) {
                case 'name': return setUserState({ nameColor: colors[0] })
                case 'card top': return setUserState({ primaryColor: colors[0] })
                case 'card bottom': return setUserState({ secondaryColor: colors[0] })
                }
              }}
              colorTuples={[
                [theme._p_purple],
                [theme._p_pink],
                [theme._p_clubhouse_green],
                [theme._p_tan],
                [theme._p_maroon],
                ['#ffffff'],
                [theme._p_salmon],
                [theme._p_mustard],
                [theme._p_red],
                [theme._s_maroon],
                [theme._p_gray]
              ]}
            />
          </section>
        </div>
      </div>
    </div>
  )

  const CredentialsTab = () => (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '45% 1px 55%',
      gap: 30,
      color: theme?.textino,
      height: '100%'
    }}>
      {/* Left Panel - Credentials Overview (no security recommendations here) */}
      <div style={{ margin: 'auto 0 auto auto' }}>
        <section style={{ margin: '10px 0', lineHeight: 1.2 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Recommendations</div>
          <Form
            sx={{
              margin: '10px 0',
              borderRadius: 0,
              borderWidth: 1,
              backgroundColor: theme.atmosphericBay,
              borderColor: theme.ashBay,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 10, alignItems: 'center' }}>
              <div style={{ height: 40, width: 40, borderRadius: 0, backgroundColor: theme._p_orange, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <IdeaSVG style={{ height: 21, fill: 'white', marginTop: 1 }} />
              </div>
              <div>Reset password every 6 mo.</div>
            </div>
          </Form>
        </section>
      </div>
      
      <div style={{ width: '1px', height: '30%', margin: 'auto 0', backgroundColor: theme.ashBay+'40' }}/>

      {/* Right Panel */}
      <div style={{ margin: 'auto auto auto 0', padding: '20px 0' }}>
        {/* Password Reset */}
        <section style={{ marginBottom: 15, lineHeight: 1.2 }}>
          <div style={{ fontSize: 17 }}>Password Reset</div>
          <div style={{ fontSize: 14, opacity: 0.3 }}>Begin the password reset process.</div>
          <Button
            text={'Reset Password'}
            onClick={() => emitModalPushEvent(<PasswordResetModal/>)}
            sx={{
              margin: '5px 0',
              '& > button': {
                height: 52,
                width: '175px',
                borderRadius: 0,
                backgroundColor: theme.atmosphericBay,
                borderColor: theme.ashBay,
                color: theme.textino,
                borderWidth: 1
              }
            }}
          />
        </section>

      </div>
    </div>
  )

  const SecurityTab = () => {
    // all 2FA flows handled via modals now

    return (
      <div style={{
        display: 'grid',
        gridTemplateColumns: '45% 1px 55%',
        gap: 30,
        color: theme?.textino,
        height: '100%'
      }}>
        {/* Left Panel */}
        <div style={{ margin: 'auto 0 auto auto' }}>
          <section style={{ margin: '10px 0', lineHeight: 1.2 }}>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Recommendations</div>
            <Form
              sx={{
                margin: '10px 0',
                borderRadius: 0,
                borderWidth: 1,
                backgroundColor: theme.atmosphericBay,
                borderColor: theme.ashBay,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 10, alignItems: 'center' }}>
                <div style={{ height: 40, width: 40, borderRadius: 0, backgroundColor: userState?.is2faTotpEnabled ? theme._p_green : theme._p_orange, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {userState?.is2faTotpEnabled ? (
                    <SuccessSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  ) : (
                    <IdeaSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  )}
                </div>
                <div>{userState?.is2faTotpEnabled ? 'Authenticator App Enabled' : 'Enable Authenticator App'}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 10, alignItems: 'center' }}>
                <div style={{ height: 40, width: 40, borderRadius: 0, backgroundColor: userState?.is2faEmailEnabled ? theme._p_green : theme._p_orange, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {userState?.is2faEmailEnabled ? (
                    <SuccessSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  ) : (
                    <IdeaSVG style={{ height: 17, fill: 'white', marginTop: 1 }} />
                  )}
                </div>
                <div>{userState?.is2faEmailEnabled ? 'Email 2FA Enabled' : 'Enable Email 2FA'}</div>
              </div>

              {/* Backup codes not supported initially
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 10, alignItems: 'center' }}>
                <div style={{ height: 40, width: 40, borderRadius: 0, backgroundColor: theme._p_orange, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IdeaSVG style={{ height: 21, fill: 'white', marginTop: 1 }} />
                </div>
                <div>Save/Print Recovery Tokens</div>
              </div>
              */}
            </Form>
          </section>
        </div>

        <div style={{ width: '1px', height: '30%', margin: 'auto 0', backgroundColor: theme.ashBay+'40' }}/>

        {/* Right Panel */}
        <div style={{ margin: 'auto auto auto 0', padding: '20px 0' }}>
          <div style={{ marginBottom: 20, lineHeight: 1.2 }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>Multi-Factor Authentication</div>
            <div style={{ fontSize: 14, opacity: 0.3 }}>Protect your account with an additional layer of security.</div>
          </div>

          {/* Authenticator App */}
          <section style={{ marginBottom: 20, lineHeight: 1.2 }}>
            <div style={{ fontSize: 16 }}>Authenticator App</div>
            <div style={{ fontSize: 14, opacity: 0.3 }}>Use Microsoft/Google Authenticator</div>
            <Button
              text={userState?.is2faTotpEnabled ? 'Disable' : 'Enable Authenticator App'}
              onClick={userState?.is2faTotpEnabled ? () => emitModalPushEvent(<Disable2FAModal method="totp" />) : () => emitModalPushEvent(<Enable2FATotpModal/>)}
              sx={{
                margin: '5px 0',
                '& > button': {
                  height: 52,
                  width: '220px',
                  borderRadius: 0,
                  backgroundColor: theme.atmosphericBay,
                  borderColor: userState?.is2faTotpEnabled ? theme._p_red : theme.ashBay,
                  color: theme.textino,
                  borderWidth: '0 0 4px 0'
                }
              }}
            />
            {false && null}
          </section>

          {/* Email 2FA */}
          <section style={{ marginBottom: 20, lineHeight: 1.2 }}>
            <div style={{ fontSize: 17 }}>Email 2FA</div>
            <div style={{ fontSize: 14, opacity: 0.3 }}>Receive a 6-digit code by email</div>
            <Button
              text={userState?.is2faEmailEnabled ? 'Disable' : 'Enable Email 2FA'}
              onClick={userState?.is2faEmailEnabled ? () => emitModalPushEvent(<Disable2FAModal method="email" />) : () => emitModalPushEvent(<Enable2FAEmailModal/>)}
              sx={{
                margin: '5px 0',
                '& > button': {
                  height: 52,
                  width: '220px',
                  borderRadius: 0,
                  backgroundColor: theme.atmosphericBay,
                  borderColor: userState?.is2faEmailEnabled ? theme._p_red : theme.ashBay,
                  color: theme.textino,
                  borderWidth: '0 0 4px 0'
                }
              }}
            />
            {false && null}
          </section>
        </div>
      </div>
    )
  }

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto 1fr'
    }}>
      {/* Header Section */}
      <TabSection
        tabs={[
          { text: 'Customization', selection: 'customization' },
          { text: 'Credentials', selection: 'credentials' },
          { text: 'Security', selection: 'security' },
        ]}
        onSelect={setTab}
        header={'Account'}
        subHeader={'Profile'}
        initSelection={'customization'}
      />

      {/* Content Section */}
      <section style={{ height: '100%' }}>
        {(() => {
          switch (tab) {
          case 'customization': return CustomizationTab()
          case 'credentials': return CredentialsTab()
          case 'security': return SecurityTab()
          }
        })()}
      </section>
    </div>
  )
}

AccountPanel.displayName = 'Account Panel'
AccountPanel.propTypes = {
  tab: PropTypes.string,
  setTab: PropTypes.func,

  userState: PropTypes.object,
  setUserState: PropTypes.func,
  setImageBlobs: PropTypes.func
}
AccountPanel.defaultProps = {
  userState: undefined,
  setUserState: () => {},
  setImageBlobs: () => {}
}
