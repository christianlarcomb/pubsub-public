// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Sign-In_Account-Portal
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext, useState, useRef } from 'react'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import styled, { ThemeContext } from 'styled-components'

import ProfileCard from '../../components/core-components/profile-card.component.jsx'
import Form from '../../components/core-components/form.component.jsx'
import Field from '../../components/core-components/field.component.jsx'
import Emblem from '../../components/core-components/emblem.component.jsx'
import Button from '../../components/core-components/button.component.jsx'
import DotColorPicker from '../../components/core-components/dot-colorpicker.component.jsx'
import DotImageSelector from '../../components/core-components/dot-image-selector.component.jsx'
import TabSelection from '../../components/core-components/tab.component.jsx'
import HCaptcha from '@hcaptcha/react-hcaptcha'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'

import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { fetchSelfUserData, updateInternalReduxStates } from '../../state_management/watchdogs/UserReduxStateWatchdog.js'

/* SVG Imports */
import SignUpSVG from '../../assets/svgs/sign-up.svg?react'
import XSVG from '../../assets/svgs/x.svg?react'
import Checkbox from '../../components/core-components/checkbox.component.jsx'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import SuccessSVG from '../../assets/svgs/check.svg?react'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { clearAllCookies, setAuthCookie } from '../../scripts/authCookies.js'
/* ENUMERATIONS */
const HCAPTCHA_STAT_PROMPT = 0
const HCAPTCHA_STAT_PENDING = 1
const HCAPTCHA_STAT_COMPLETE = 2
const PAGE_GET_INFO = 0
const PAGE_VERIFY_EMAIL = 1
const PAGE_HCAPTCHA = 2

/* STYLED COMPS */
const SectionStyle = styled.div`
  color:      white;
  text-align: center;

  & > div:nth-child(1)
  {
    font-size:     20px;
    margin-bottom: 10px;
  }
`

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

/* This is an Implementation Component */
export default
function SignUpAccountPortal (props) {
  const theme = useContext(ThemeContext)
  /* Page State for Rendering Panels */
  const [page, setPage] = useState(PAGE_GET_INFO)
  /* Credentials Fields */
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [inviteCode, setInviteCode] = useState()
  /* Personilization Fields */
  const [profileImage, setProfileImage] = useState(DEFAULT_IMAGES.primary[0])
  const [profileBanner, setProfileBanner] = useState(DEFAULT_IMAGES.secondary[0])
  const [primaryColor, setPrimaryColor] = useState('#3f777b')
  const [secondaryColor, setSecondaryColor] = useState('#303030')
  const [nameColor, setNameColor] = useState('#ffffff')
  /* Meta Checks */
  const [is18Plus, setIs18Plus] = useState(false)
  const [tosAgreed, setTosAgreed] = useState(false)
  /* Field Validity Checks */
  const [usernameValid, setUsernameValid] = useState(false)
  const [emailValid, setEmailValid] = useState(false)
  const [passwordValid, setPasswordValid] = useState(false)
  const [inviteCodeValid, setInviteCodeValid] = useState()
  /* Tab Selections */
  const [profileImageTab, setProfileImageTab] = useState('avatar')
  const [profileColorTab, setProfileColorTab] = useState('name')
  const [hCaptchaStatus, setHCaptchaStatus] = useState(0)
  const captchaRef = useRef(null)

  /* Email verification (signup) */
  const [emailCode, setEmailCode] = useState('')
  const [emailVerificationLoading, setEmailVerificationLoading] = useState(false)
  const [emailCreationCode, setEmailCreationCode] = useState('')

  const navigate = useNavigate()

  const { setUserStateAwait, clearUserState } = useUserReduxState()
  const { setPreferencesStateAwait, clearPreferencesState } = usePreferencesReduxState()

  const RenderInfoPanel = () => (
    <Form
      sx={{
        borderRadius: 0,
        backgroundColor: theme.liteSpaceBay,
        borderColor: theme.atmosphericBay,
        borderWidth: 2,
        display: 'block',
        position: 'relative',
        padding: 12,
        minwidth: '250px !important',
        '-webkit-user-select': 'none',
        '-ms-user-select': 'none',
        'user-select': 'none'
      }}
    >
      {/* Return Button */}
      <Button
        onClick={() => navigate('/account-portal/')}
        contents={<XSVG style={{ fill: 'white', height: 17 }}/>}
        sx={{
          position: 'absolute',
          top: 0,
          right: 0,
          height: 45,
          width: 45,
          margin: 2,
          '& > button': {
            background: 'none',
            borderStyle: 'none',
            height: 45,
            width: 45,
            borderRadius: '100% !important'
          }
        }}
      />
      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Emblem
          props={props}
          icon={<SignUpSVG style={{ fill: 'white', height: 35 }}/>}
          margin={0}
          sx={{
            margin: '0 !important',
            height: 28,
            width: 28,
            svg: {
              height: 16,
              width: 16
            },
            '& > div': {
              height: 28,
              width: 28,
              background: 'none'
            }
          }}
        />
        <span style={{ color: 'white', fontWeight: 600, marginLeft: 7 }}>Sign-up</span>
      </div>

      {/* Content Split */}
      <div style={{ height: 10 }}/>

      {/* Content */}
      <div style={{
        display: 'grid',
        gap: 10,
        height: '650px !important',
        gridTemplateColumns: 'auto 300px'
      }}>
        {/* Demo Card */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <ProfileCard
            nameColor={nameColor}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}

            primaryImagePath={profileImage}
            secondaryImagePath={profileBanner}

            username={username !== '' ? username : 'Username...'}
            title='Newcomer'
            bio='Exploring PubSub!'

            isVerified={false}
          />
        </div>
        {/* Inputs */}
        <div style={{
          overflowX: 'hidden',
          overflowY: 'scroll',
          maxHeight: '600px',
          padding: '0 15px',
          width: '315px !important',
          marginRight: -12
        }}>
          {/* Fields */}
          <section>
            <h1 style={{ color: 'white', fontSize: 20, marginTop: 0 }}>Credentials</h1>
            <Field
              maxCharCount={50}
              displayCharCount={true}
              initText="Email"
              required={true}
              title={'Email'}
              stateMirror={setEmail}
              isRegexMatched={setEmailValid}
              regexCheck={/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/}
            />

            <Field
              maxCharCount={20}
              displayCharCount={true}
              initText="Username"
              required={true}
              title={'Username'}
              stateMirror={setUsername}
              isRegexMatched={setUsernameValid}
              regexCheck={/^[a-zA-Z0-9]{1,20}$/}
            />

            <div style={{
              margin: '-22px 0 15px 0',
              fontSize: 12,
              opacity: 0.5,
              paddingLeft: 8
            }}>
              <div style={{ fontSize: 14 }}>Requirements:</div>
              <ul style={{ paddingLeft: 15, margin: '0 0 0 4px' }}>
                <li>Characters: a-z, A-Z, 0-9</li>
                <li>Min Length: 1</li>
                <li>Max Length: 20</li>
              </ul>
            </div>

            <Field
              maxCharCount={50}
              displayCharCount={true}
              initText="Password"
              inputType="password"
              required={true}
              title={'Password'}
              stateMirror={setPassword}
              isRegexMatched={setPasswordValid}
              regexCheck={/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/}
            />

            <div style={{
              margin: '-22px 0 15px 0',
              fontSize: 12,
              opacity: 0.5,
              paddingLeft: 8
            }}>
              <div style={{ fontSize: 14 }}>Requirements:</div>
              <ul style={{ paddingLeft: 15, margin: '0 0 0 4px' }}>
                <li>Min 6 characters</li>
                <li>At least 1 uppercase</li>
                <li>At least 1 lowercase</li>
                <li>1 number</li>
                <li>1 special character: @$!%*?&)(</li>
              </ul>
            </div>
          </section>

          <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.15)', margin: '25px 0' }}/>

          {/* Profile Customization */}
          <section>
            <h1 style={{ color: 'white', fontSize: 20, marginTop: 25 }}>Personalize</h1>
            <h2 style={{ color: 'white', fontSize: 16, fontWeight: 500 }}>Image Selection</h2>
            <TabSelection
              key={'acc-creation-image-tab-selector'}
              tabs={['Avatar', 'Banner']}
              stateMirror={ setProfileImageTab }
              initTab={'avatar'}
            />
            <DotImageSelector
              state={profileImage}
              key={'acc-creation-image-tab-picker'}
              sx={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}
              images={profileImageTab === 'avatar' ? DEFAULT_IMAGES.primary : DEFAULT_IMAGES.secondary }
              stateMirror={image => {
                switch (profileImageTab) {
                case 'avatar': return setProfileImage(image)
                case 'banner': return setProfileBanner(image)
                }
              }}
            />
            <h2 style={{ color: 'white', fontSize: 16, fontWeight: 500 }}>Color Selection</h2>
            <TabSelection
              key={'acc-creation-color-tab-selector'}
              tabs={['Name', 'Card Top', 'Card Bottom']}
              stateMirror={ setProfileColorTab }
              initTab={'name'}
            />
            <DotColorPicker
              stateMirror={colorTup => {
                switch (profileColorTab) {
                case 'name': return setNameColor(colorTup[0])
                case 'card top': return setPrimaryColor(colorTup[0])
                case 'card bottom': return setSecondaryColor(colorTup[0])
                }
              }}
              key={'acc-creation-color-picker'}
              sx={{
                gridTemplateColumns: '1fr 1fr 1fr 1fr'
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

          <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.15)', margin: '25px 0' }}/>

          <h1 style={{ color: 'white', fontSize: 20, marginTop: 0, marginBottom: 4 }}>Member Invite</h1>
          <h2 style={{ color: 'white', fontSize: 14, marginTop: 0, opacity: 0.5, fontWeight: 500 }}>Peer Invite Code</h2>
          <section>
            <Field
              maxCharCount={17}
              displayCharCount={true}
              initText="XXXXXXXX-XXXXXXXX"
              regexCheck={/^[a-zA-Z0-9]{8}-[a-zA-Z0-9]{8}$/}
              isRegexMatched={setInviteCodeValid}
              stateMirror={setInviteCode}
            />
          </section>

          <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.15)', margin: '25px 0' }}/>

          <h1 style={{ color: 'white', fontSize: 20, marginTop: 0 }}>Age Attestation</h1>
          <section style={{ height: 30, display: 'flex', color: 'white', margin: '10px 0', alignItems: 'center' }}>
            <Checkbox
              sx={{ marginRight: '7px !important' }}
              isToggled={is18Plus}
              onClick={_=>setIs18Plus(_=>!_)}
            />
            <span>
              I attest that I am 18 years of age or older.
            </span>
          </section>

          <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.15)', margin: '25px 0' }}/>

          <h1 style={{ color: 'white', fontSize: 20, marginTop: 0 }}>Legal</h1>
          <section style={{ height: 30, display: 'flex', color: 'white', margin: '10px 0', alignItems: 'center' }}>
            <Checkbox
              sx={{ marginRight: '7px !important' }}
              isToggled={tosAgreed}
              onClick={_=>setTosAgreed(_=>!_)}
            />
            <span>
              Agree to our <Link
                to='/legal'
                target='_blank'
                style={{
                  color: theme._p_blue,
                  textDecoration: 'none'
                }}
              >
                Terms of Service
              </Link>
            </span>
          </section>

          <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.15)', margin: '25px 0' }}/>

          <Button
            text={'Sign-up'}
            onClick={async () => {
              // Defining essential checks
              const credentialsValid = emailValid && usernameValid && passwordValid

              // Check for errors
              const errors = []
              switch (true) {
              case !credentialsValid: errors.push('Invalid credentials provided!'); break
              case !tosAgreed: errors.push('Terms and Conditions must be accepted before account creation!'); break
              case !is18Plus: errors.push('New users must be 18+ years of age!'); break
              case !inviteCodeValid: errors.push('Invalid invite code provided!'); break
              }

              // Handle errors accordingly
              switch (errors.length) {
              case 1: return emitNotificationEvent('Whoops!', errors[0], <ErrorNotifySVG/>, 'red')
              case errors.length > 1: return emitNotificationEvent('Whoops!', 'Multiple errors detected! Please check all fields are valid and checked!', <ErrorNotifySVG/>, 'red')
              default: {
                // Check for Playwright Mode
                if (process.env.REACT_APP_PLAYWRIGHT_MODE === 'true') {
                  // Bypass email verification and proceed directly to hCaptcha (which will also be bypassed)
                  setHCaptchaStatus(HCAPTCHA_STAT_PROMPT)
                  setPage(PAGE_HCAPTCHA)
                  return
                }

                // Initiate email verification step
                try {
                  const REQ_URI = buildApiUrl('core', '/api/v1/core/verify/email')
                  const REQ_HDR = { headers: { context: 'send' } }

                  const res = await axios.post(REQ_URI, { email }, REQ_HDR)
                  const ok = res?.status >= 200 && res?.status < 300

                  if (ok) {
                    emitNotificationEvent('Verification', 'If the email is valid, a verification code was sent.', <SuccessSVG/>, 'green')
                    setPage(PAGE_VERIFY_EMAIL)
                  } else {
                    emitNotificationEvent('Verification', 'Failed to send verification email. Try again later.', <ErrorNotifySVG/>, 'red')
                  }
                } catch (err) {
                  const message = err?.response?.data?.['PubSub Response']?.header?.message || 'Failed to send verification email. Try again later.'
                  emitNotificationEvent('Verification', message, <ErrorNotifySVG/>, 'red')
                }
              }
              }
            }}
            sx={{
              '& > button': {
                backgroundColor: `${theme.atmosphericBay} !important`,
                borderStyle: 'none',
                borderRadius: '0px !important',
                height: 55,
                '&:hover': {
                  filter: 'brightness(100%)',
                  backgroundColor: `${theme._p_purple} !important`
                },
                '&:active': {
                  filter: 'brightness(90%)'
                }
              }
            }}
          />
        </div>
      </div>
    </Form>
  )

  const RenderHCaptchaPanel = () => {
    const handleCaptchaOnVerify = async token => {
      // Set to pending while attempting
      setHCaptchaStatus(HCAPTCHA_STAT_PENDING)
      const {
        REACT_APP_PLAYWRIGHT_MODE
      } = process.env

      // In Playwright Mode, use a dummy token if one wasn't provided (though hCaptcha component might be skipped/mocked)
      // But here we are inside onVerify, or we might trigger this manually.
      // If we are in PW mode, we might want to trigger the API call even without a real token.
      const effectiveToken = REACT_APP_PLAYWRIGHT_MODE === 'true' ? 'mock-hcaptcha-token' : token

      const API_URI = buildApiUrl('core', '/api/v1/core/create')
      const HEADERS = {
        context: 'user',
        'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY,
        'hCaptcha-Response': effectiveToken,
        'Content-type': 'multipart/form-data'
      }
      const REQ_BODY = {
        meta: {
          inviteCode,
          emailCreationCode,
          is18Plus: true, // Frontend validates this before allowing request
          tosAgreed: true // Frontend validates this before allowing request
        },
        user: {
          identifier: { username }, // Remainder of identifier is set to defaults initially
          media: { // Colors/Photos Required
            avatarCdnPath: profileImage,
            bannerCdnPath: profileBanner,
            colors: {
              primaryColorHex: primaryColor,
              secondaryColorHex: secondaryColor,
              nameColorHex: nameColor
            }
          }, // Email/Password Required
          secured: {
            credentials: { email, password }
          }
        }
      }

      const userBlob = new Blob([JSON.stringify(REQ_BODY)], { type: 'application/json' })

      const FORM_DATA = new FormData()
      FORM_DATA.append('config', userBlob)
      FORM_DATA.append('primaryImage', null)
      FORM_DATA.append('secondaryImage', null)
      try {
        // Communicate with Core node
        const response = await axios({
          method: 'post',
          url: API_URI,
          data: FORM_DATA,
          headers: HEADERS
        })
        const { data } = response
        const { payload } = data['PubSub Response'] || {}
        const { user } = payload || {}
        const ajwt = user?.secured?.ajwt?.token
        const sjwt = user?.secured?.sjwt?.token
        const uuid = user?.secured?.sjwt?.ids?.uuid
        const suid = user?.secured?.sjwt?.ids?.suid

        // 2) Figure expiration dates
        const ajwtExpDate = new Date()
        const sjwtExpDate = new Date()
        ajwtExpDate.setTime(ajwtExpDate.getTime() + 60 * 60 * 1000) // expires in 1 hr
        sjwtExpDate.setTime(sjwtExpDate.getTime() + 3 * 24 * 60 * 60 * 1000) // expires in 3 days

        // Clear any stale local auth/session state before establishing the new account session.
        localStorage.clear()
        clearAllCookies()
        clearUserState()
        clearPreferencesState()

        // Update cookie storage
        setAuthCookie({ name: 'ajwt', value: ajwt, expires: ajwtExpDate })
        setAuthCookie({ name: 'sjwt', value: sjwt, expires: sjwtExpDate })
        setAuthCookie({ name: 'uuid', value: uuid, expires: sjwtExpDate })
        setAuthCookie({ name: 'suid', value: suid, expires: sjwtExpDate })

        // Mirror sign-in: the new account is only considered ready once Session connects
        // and self-data hydrates successfully.
        const isSessionConnected = await SESSION_SOCKET?.connect()
        if (!isSessionConnected) {
          emitNotificationEvent('Error', 'Failed to connect to Session. Is Live mode enabled?', <ErrorNotifySVG/>, 'red')
          localStorage.clear()
          clearAllCookies()
          clearUserState()
          clearPreferencesState()
          setHCaptchaStatus(HCAPTCHA_STAT_PROMPT)
          setPage(PAGE_GET_INFO)
          return
        }

        const updatedData = await fetchSelfUserData()
        await updateInternalReduxStates({
          data: updatedData,
          setUserState: setUserStateAwait,
          setUserPref: setPreferencesStateAwait
        })

        // Note: Slight delay to ensure browser cookies are present and hydrated before navigation.
        setTimeout(() => {
          navigate('/app')
          emitNotificationEvent('Welcome to PubSub.', 'Have fun!', <SuccessSVG/>, 'green')
        }, 500)

      } catch (err) {
        setHCaptchaStatus(HCAPTCHA_STAT_PROMPT) // Resetting hCaptcha state
        setPage(PAGE_GET_INFO) // returning to info
        emitNotificationEvent('Uh oh!', `Error: ${err?.response?.data['PubSub Response']?.header?.message}`, <ErrorNotifySVG/>, 'red')
      }
    }

    const renderStatPrompt = () => (
      <SectionStyle>
        <div>Captcha</div>

        <div
          style={{
            fontSize: 14,
            opacity: 0.5,
            marginBottom: 15
          }}
        >
          Let&apos;s make sure that you are not a robot!
        </div>

        <div>
          {process.env.REACT_APP_PLAYWRIGHT_MODE === 'true' ? (
            <Button
              text={'Complete Sign Up (Test Mode)'}
              onClick={() => handleCaptchaOnVerify('mock-token')}
              sx={{
                '& > button': {
                  backgroundColor: `${theme.atmosphericBay} !important`,
                  borderStyle: 'none',
                  borderRadius: '0px !important',
                  height: 55,
                  width: '100%'
                }
              }}
            />
          ) : (
            <HCaptcha
              languageOverride={'eng'}
              ref={captchaRef}
              sitekey={process.env.REACT_APP_HCAPTCHA_SITE_KEY}
              onLoad={() => captchaRef.current.execute()}
              onVerify={token => handleCaptchaOnVerify(token)}
              onClose={() => {
                setUserResponseData(undefined)
                setHCaptchaStatus(HCAPTCHA_STAT_PROMPT)
              }}
              onError={() => {
                setUserResponseData(undefined)
                setHCaptchaStatus(HCAPTCHA_STAT_PROMPT)
              }}
              onExpire={() => {
                setUserResponseData(undefined)
                setHCaptchaStatus(HCAPTCHA_STAT_PROMPT)
              }}
            />
          )}
        </div>
      </SectionStyle>
    )

    const renderStatPending = () => (
      <SectionStyle>
        <div>Captcha</div>

        <div
          style={{
            fontSize: 14,
            opacity: 0.5,
            marginBottom: 15
          }}
        >
          Processing your request...
        </div>

        <div>
          Give us one moment to get things sorted...
        </div>
      </SectionStyle>
    )

    return (
      <Form
        sx={{
          borderRadius: 0,
          backgroundColor: theme.deepSpaceBay,
          borderColor: theme.atmosphericBay,
          borderWidth: 2,
          display: 'block',
          position: 'relative',
          padding: 12,
          minwidth: '250px !important',
          '-webkit-user-select': 'none',
          '-ms-user-select': 'none',
          'user-select': 'none'
        }}
      >
        {
          (() => {
            switch (hCaptchaStatus) {
            case HCAPTCHA_STAT_PROMPT: return renderStatPrompt()
            case HCAPTCHA_STAT_PENDING: return renderStatPending()
            case HCAPTCHA_STAT_COMPLETE: return renderStatPending()
            default: return renderStatPrompt()
            }
          })()
        }
      </Form>
    )
  }

  const RenderVerifyEmailPanel = () => {
    const sendCode = async () => {
      if (!emailValid) {
        return emitNotificationEvent('Verification', 'Please provide a valid email before requesting a code.', <ErrorNotifySVG/>, 'red')
      }
      try {
        setEmailVerificationLoading(true)
        const REQ_URI = buildApiUrl('core', '/api/v1/core/verify/email')
        const REQ_HDR = { headers: { context: 'send' } }
        const res = await axios.post(REQ_URI, { email }, REQ_HDR)
        const ok = res?.status >= 200 && res?.status < 300
        if (ok) {
          emitNotificationEvent('Verification', 'If the email is valid, a verification code was sent.', <SuccessSVG/>, 'green')
        } else {
          emitNotificationEvent('Verification', 'Failed to send verification email. Try again later.', <ErrorNotifySVG/>, 'red')
        }
      } catch (err) {
        const message = err?.response?.data?.['PubSub Response']?.header?.message || 'Failed to send verification email. Try again later.'
        emitNotificationEvent('Verification', message, <ErrorNotifySVG/>, 'red')
      } finally {
        setEmailVerificationLoading(false)
      }
    }

    const verifyCode = async () => {
      const codeTrim = emailCode.trim().toUpperCase()
      const codeRegex = /^[1-9A-Z]{6}$/
      if (!codeRegex.test(codeTrim)) {
        emitNotificationEvent('Verification', 'Code must be 6 characters (1-9, A-Z, e.g., 1A2B3C)', <ErrorNotifySVG/>, 'red')
        return
      }
      try {
        setEmailVerificationLoading(true)
        const REQ_URI = buildApiUrl('core', '/api/v1/core/verify/email')
        const REQ_HDR = { headers: { context: 'verify' } }
        const res = await axios.post(REQ_URI, { email, code: codeTrim }, REQ_HDR)
        const ok = res?.status >= 200 && res?.status < 300
        const accountCreationCode = res?.data?.['PubSub Response']?.payload?.accountCreationCode
        if (ok && accountCreationCode) {
          setEmailCreationCode(accountCreationCode)
          emitNotificationEvent('Verification', 'Email verified. Complete captcha to finish sign-up.', <SuccessSVG/>, 'green')
          setPage(PAGE_HCAPTCHA)
        } else {
          emitNotificationEvent('Verification', 'Invalid or expired verification code.', <ErrorNotifySVG/>, 'red')
        }
      } catch (err) {
        const message = err?.response?.data?.['PubSub Response']?.header?.message || 'Invalid or expired verification code.'
        emitNotificationEvent('Verification', message, <ErrorNotifySVG/>, 'red')
      } finally {
        setEmailVerificationLoading(false)
      }
    }

    return (
      <Form
        sx={{
          borderRadius: 0,
          backgroundColor: theme.deepSpaceBay,
          borderColor: theme.atmosphericBay,
          borderWidth: 2,
          display: 'block',
          position: 'relative',
          padding: 12,
          minwidth: '250px !important',
          '-webkit-user-select': 'none',
          '-ms-user-select': 'none',
          'user-select': 'none'
        }}
      >
        <SectionStyle>
          <div>Email Verification</div>
          <div
            style={{
              maxWidth: 300,
              fontSize: 14,
              opacity: 0.5,
              marginBottom: 20
            }}
          >
            We&apos;ve sent a code to <span style={{ opacity: 0.9 }}>{email || 'your email'}</span>. Enter it below to continue.
          </div>

          <div style={{ maxWidth: 360, margin: '0 auto', textAlign: 'left' }}>
            <Field
              maxCharCount={6}
              initText={'1A2B3C'}
              title={'Verification Code'}
              stateMirror={setEmailCode}
            />
            <div
              style={{
                fontSize: 12,
                opacity: 0.6,
                marginTop: 6
              }}
            >
              Didn&apos;t get the code?{' '}
              <span
                onClick={emailVerificationLoading ? undefined : sendCode}
                style={{
                  color: theme._p_purple,
                  cursor: emailVerificationLoading ? 'default' : 'pointer',
                  textDecoration: 'underline'
                }}
              >
                Click here to send again.
              </span>
            </div>
            <div style={{ marginTop: 14 }}>
              <Button
                text={'Verify'}
                onClick={verifyCode}
                sx={{
                  '& > button': {
                    height: 48,
                    borderRadius: '0 !important',
                    backgroundColor: `${theme._p_purple} !important`,
                    borderStyle: 'none',
                    width: '100%'
                  }
                }}
              />
            </div>
          </div>
        </SectionStyle>
      </Form>
    )
  }

  return (<>
    {(() => {
      switch (page) {
      case PAGE_GET_INFO: return RenderInfoPanel()
      case PAGE_VERIFY_EMAIL: return RenderVerifyEmailPanel()
      case PAGE_HCAPTCHA: return RenderHCaptchaPanel()
      }
    })()}
  </>)
}
