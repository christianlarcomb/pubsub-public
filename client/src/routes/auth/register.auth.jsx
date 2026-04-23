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
import styled, { ThemeContext, keyframes } from 'styled-components'

import ProfileCard from '../../components/core-components/profile-card.component.jsx'
import Form from '../../components/core-components/form.component.jsx'
import Field from '../../components/core-components/field.component.jsx'
import Button from '../../components/core-components/button.component.jsx'
import DotColorPicker from '../../components/core-components/color-picker.component.jsx'
import DotImageSelector from '../../components/core-components/dot-image-selector.component.jsx'
import TabSelection from '../../components/core-components/tab.component.jsx'
import HCaptcha from '@hcaptcha/react-hcaptcha'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'

import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { fetchSelfUserData, updateInternalReduxStates } from '../../state_management/watchdogs/UserReduxStateWatchdog.js'

/* SVG Imports */
import Checkbox from '../../components/core-components/checkbox.component.jsx'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import SuccessSVG from '../../assets/svgs/check.svg?react'
import ArrowLeftSVG from '../../assets/svgs/arrow-left.svg?react'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { clearAllCookies, setAuthCookie } from '../../scripts/authCookies.js'
/* ENUMERATIONS */
const HCAPTCHA_STAT_PROMPT = 0
const HCAPTCHA_STAT_PENDING = 1
const HCAPTCHA_STAT_COMPLETE = 2
const PAGE_GET_INFO = 0
const PAGE_VERIFY_EMAIL = 1
const PAGE_HCAPTCHA = 2

const purpleWave = keyframes`
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`

const AnimatedWaveTitle = styled.h1`
  margin: 0 0 20px 0;
  text-align: center;
  font-weight: 200;
  font-size: 30px;
  line-height: 1.1;
  background: linear-gradient(
    120deg,
    ${({ theme }) => theme._p_purple},
    ${({ theme }) => theme._p_pink},
    ${({ theme }) => theme._p_purple}
  );
  background-size: 220% 220%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: ${purpleWave} 4s ease-in-out infinite;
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
function SignUpAccountPortal () {
  const theme = useContext(ThemeContext)
  /* Page State for Rendering Panels */
  const [page, setPage] = useState(PAGE_GET_INFO)
  /* Credentials Fields */
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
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
  const [registerSection, setRegisterSection] = useState('design')
  const [hCaptchaStatus, setHCaptchaStatus] = useState(0)
  const captchaRef = useRef(null)

  /* Email verification (signup) */
  const [emailCode, setEmailCode] = useState('')
  const [emailVerificationLoading, setEmailVerificationLoading] = useState(false)
  const [emailCreationCode, setEmailCreationCode] = useState('')

  const navigate = useNavigate()

  const { setUserStateAwait, clearUserState } = useUserReduxState()
  const { setPreferencesStateAwait, clearPreferencesState } = usePreferencesReduxState()
  const navButtonBaseColor = theme.liteSpaceBay
  const passwordsMatch = confirmPassword !== '' && confirmPassword === password
  const credentialsStepValid = emailValid && usernameValid && passwordValid && passwordsMatch
  const finalRegisterReady = credentialsStepValid && Boolean(inviteCodeValid) && tosAgreed && is18Plus
  const usernameFailedRegex = username !== '' && !usernameValid
  const passwordFailedRegex = password !== '' && !passwordValid

  const handleNextRegisterSection = () => {
    switch (registerSection) {
    case 'design':
      return setRegisterSection('credentials')
    case 'credentials':
      if (!credentialsStepValid) {
        return emitNotificationEvent('Whoops!', 'Please enter valid credentials before continuing.', <ErrorNotifySVG/>, 'red')
      }
      return setRegisterSection('create')
    default:
      return null
    }
  }

  const handleBackRegisterSection = () => {
    switch (registerSection) {
    case 'credentials':
      return setRegisterSection('design')
    case 'create':
      return setRegisterSection('credentials')
    default:
      return null
    }
  }

  const handleRegisterSubmit = async () => {
    const credentialsValid = emailValid && usernameValid && passwordValid
    const errors = []

    switch (true) {
    case !passwordsMatch: errors.push('Passwords do not match!'); break
    case !credentialsValid: errors.push('Invalid credentials provided!'); break
    case !tosAgreed: errors.push('Terms and Conditions must be accepted before account creation!'); break
    case !is18Plus: errors.push('New users must be 18+ years of age!'); break
    case !inviteCodeValid: errors.push('Invalid invite code provided!'); break
    }

    switch (errors.length) {
    case 1: return emitNotificationEvent('Whoops!', errors[0], <ErrorNotifySVG/>, 'red')
    case errors.length > 1: return emitNotificationEvent('Whoops!', 'Multiple errors detected! Please check all fields are valid and checked!', <ErrorNotifySVG/>, 'red')
    default: {
      if (process.env.REACT_APP_PLAYWRIGHT_MODE === 'true') {
        setHCaptchaStatus(HCAPTCHA_STAT_PROMPT)
        setPage(PAGE_HCAPTCHA)
        return
      }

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
  }

  const RenderInfoPanel = () => (
    <Form
      sx={{
        borderRadius: 10,
        backgroundColor: '#000000c1',
        borderStyle: 'none',
        display: 'block',
        position: 'relative',
        padding: 12,
        margin: '12px',
        width: '275px !important',
        overflowY: 'none',
        '-webkit-user-select': 'none',
        '-ms-user-select': 'none',
        'user-select': 'none'
      }}
    >
      <div style={{ color: 'white', fontWeight: 300, fontSize: 20, textAlign: 'center', marginBottom: 5 }}>
        Create your account
      </div>
      <div style={{ color: 'rgba(255, 255, 255, 0.331)', fontSize: 12, textAlign: 'center', marginBottom: 25 }}>
        Personalize your profile, then finish setup.
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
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

      <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.12)', margin: '20px 0' }} />

      <section
        style={{ display: registerSection === 'design' ? 'block' : 'none' }}
        aria-hidden={registerSection !== 'design'}
      >
        <h1 style={{ color: 'white', fontSize: 19, marginTop: 0, marginBottom: 8, fontWeight: 300, fontSize: 22 }}>1. Design</h1>
        <h2 style={{ color: 'white', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>Image selection</h2>
        <TabSelection
          key={'acc-creation-image-tab-selector'}
          tabs={['Avatar', 'Banner']}
          stateMirror={setProfileImageTab}
          initTab={profileImageTab}
        />
        <DotImageSelector
          state={profileImage}
          key={'acc-creation-image-tab-picker'}
          sx={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}
          images={profileImageTab === 'avatar' ? DEFAULT_IMAGES.primary : DEFAULT_IMAGES.secondary}
          stateMirror={image => {
            switch (profileImageTab) {
            case 'avatar': return setProfileImage(image)
            case 'banner': return setProfileBanner(image)
            }
          }}
        />
        <h2 style={{ color: 'white', fontSize: 14, fontWeight: 500, marginBottom: 8 }}>Color selection</h2>
        <TabSelection
          key={'acc-creation-color-tab-selector'}
          tabs={['Name', 'Card Top', 'Card Bottom']}
          stateMirror={setProfileColorTab}
          initTab={profileColorTab}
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

      <section
        style={{ display: registerSection === 'credentials' ? 'block' : 'none' }}
        aria-hidden={registerSection !== 'credentials'}
      >
        <h1 style={{ color: 'white', fontSize: 19, marginTop: 0, marginBottom: 8, fontWeight: 300, fontSize: 22 }}>2. Credentials</h1>
        <Field
          maxCharCount={50}
          displayCharCount={false}
          initText=""
          required={true}
          title={'Email'}
          stateMirror={setEmail}
          isRegexMatched={setEmailValid}
          regexCheck={/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/}
          sx={{ marginBottom: '10px !important' }}
          name="email"
          autoComplete="email"
        />

        <Field
          maxCharCount={20}
          displayCharCount={false}
          initText=""
          required={true}
          title={'Username'}
          stateMirror={setUsername}
          isRegexMatched={setUsernameValid}
          regexCheck={/^[a-zA-Z0-9]{1,20}$/}
          name="username"
          autoComplete="username"
        />

        {usernameFailedRegex && (
          <div style={{ margin: '2px 0 12px 0', fontSize: 12, opacity: 0.55, paddingLeft: 2 }}>
            <div style={{ fontSize: 13 }}>Username requirements:</div>
            <ul style={{ paddingLeft: 15, margin: '0 0 0 4px' }}>
              <li>Characters: a-z, A-Z, 0-9</li>
              <li>Min Length: 1</li>
              <li>Max Length: 20</li>
            </ul>
          </div>
        )}

        <div style={{ height: 1, width: '15%', backgroundColor: 'rgba(255, 255, 255, 0.093)', margin: '14px auto 12px auto' }} />

        <Field
          maxCharCount={50}
          displayCharCount={false}
          initText=""
          inputType="password"
          required={true}
          title={'Password'}
          stateMirror={setPassword}
          isRegexMatched={setPasswordValid}
          regexCheck={/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/}
          name="password"
          autoComplete="new-password"
        />

        {passwordFailedRegex && (
          <div style={{ margin: '2px 0 12px 0', fontSize: 12, opacity: 0.55, paddingLeft: 2 }}>
            <div style={{ fontSize: 13 }}>Password requirements:</div>
            <ul style={{ paddingLeft: 15, margin: '0 0 0 4px' }}>
              <li>Min 6 characters</li>
              <li>At least 1 uppercase</li>
              <li>At least 1 lowercase</li>
              <li>1 number</li>
              <li>1 special character: @$!%*?&)(</li>
            </ul>
          </div>
        )}

        <Field
          maxCharCount={50}
          displayCharCount={false}
          initText=""
          inputType="password"
          required={true}
          title={'Confirm password'}
          stateMirror={setConfirmPassword}
          name="confirmPassword"
          autoComplete="new-password"
        />

        {confirmPassword !== '' && !passwordsMatch && (
          <div style={{ margin: '2px 0 2px 2px', fontSize: 12, opacity: 0.75, color: '#ff9090' }}>
              Passwords must match.
          </div>
        )}
      </section>

      <section
        style={{ display: registerSection === 'create' ? 'block' : 'none' }}
        aria-hidden={registerSection !== 'create'}
      >
        <h1 style={{ color: 'white', fontSize: 19, marginTop: 0, marginBottom: 8, fontWeight: 300, fontSize: 22 }}>3. Create</h1>
        <Field
          maxCharCount={17}
          displayCharCount={false}
          initText=""
          required={true}
          title={'Invite code'}
          regexCheck={/^[a-zA-Z0-9]{8}-[a-zA-Z0-9]{8}$/}
          isRegexMatched={setInviteCodeValid}
          stateMirror={setInviteCode}
        />

        <div style={{ height: 8 }}/>
        <h2 style={{ color: 'white', fontSize: 13, marginTop: 0, opacity: 0.65, fontWeight: 500 }}>Eligibility</h2>
        <section style={{ minHeight: 30, display: 'flex', color: 'white', margin: '8px 0', alignItems: 'center' }}>
          <Checkbox
            sx={{ marginRight: '7px !important' }}
            isToggled={is18Plus}
            onClick={_=>setIs18Plus(_=>!_)}
          />
          <span style={{ fontSize: 12.5 }}>I attest that I am 18 years of age or older.</span>
        </section>

        <h2 style={{ color: 'white', fontSize: 13, marginTop: 0, opacity: 0.65, fontWeight: 500 }}>Legal</h2>
        <section style={{ minHeight: 30, display: 'flex', color: 'white', margin: '8px 0', alignItems: 'center' }}>
          <Checkbox
            sx={{ marginRight: '7px !important' }}
            isToggled={tosAgreed}
            onClick={_=>setTosAgreed(_=>!_)}
          />
          <span style={{ fontSize: 12.5 }}>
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

      </section>

      {registerSection === 'design' && (
        <Button
          contents={
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'white' }}>
              <span>Next</span>
              <ArrowLeftSVG width={12} height={12} fill='white' stroke='white' style={{ transform: 'rotate(180deg)' }} />
            </div>
          }
          onClick={handleNextRegisterSection}
          backgroundColor={navButtonBaseColor}
          sx={{
            marginTop: 30,
            '& > button': {
              borderStyle: 'none',
              borderRadius: '8px !important',
              height: 42
            }
          }}
        />
      )}

      {(registerSection === 'credentials' || registerSection === 'create') && (
        <div style={{ display: 'flex', gap: 8, marginTop: 30 }}>
          <Button
            contents={
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'white' }}>
                <ArrowLeftSVG width={12} height={12} fill='white' stroke='white' />
                <span>Back</span>
              </div>
            }
            onClick={handleBackRegisterSection}
            backgroundColor={navButtonBaseColor}
            sx={{
              width: '50%',
              marginTop: 0,
              '& > button': {
                borderStyle: 'none',
                borderRadius: '8px !important',
                height: 42
              }
            }}
          />
          {registerSection === 'credentials'
            ? (
              <Button
                contents={
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'white' }}>
                    <span>Next</span>
                    <ArrowLeftSVG width={12} height={12} fill='white' stroke='white' style={{ transform: 'rotate(180deg)' }} />
                  </div>
                }
                onClick={handleNextRegisterSection}
                disabled={!credentialsStepValid}
                backgroundColor={navButtonBaseColor}
                sx={{
                  width: '50%',
                  marginTop: 0,
                  '& > button': {
                    borderStyle: 'none',
                    borderRadius: '8px !important',
                    height: 42,
                    opacity: credentialsStepValid ? 1 : 0.55
                  }
                }}
              />
            )
            : (
              <Button
                text={'Register'}
                onClick={handleRegisterSubmit}
                disabled={!finalRegisterReady}
                backgroundColor={finalRegisterReady ? theme._p_purple : theme.deepSpaceBay}
                sx={{
                  width: '50%',
                  marginTop: 0,
                  '& > button': {
                    borderStyle: 'none',
                    borderRadius: '8px !important',
                    height: 42,
                    opacity: finalRegisterReady ? 1 : 0.55
                  }
                }}
              />
            )}
        </div>
      )}

      <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.12)', margin: '18px 0 14px 0' }} />
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>
        <span style={{ opacity: 0.55 }}>Already have an account?</span>{' '}
        <span
          role='button'
          tabIndex={0}
          onClick={() => navigate('/login')}
          onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && navigate('/login')}
          style={{ textDecoration: 'underline', cursor: 'pointer', color: 'white' }}
        >
          Login
        </span>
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
      <>
        <AnimatedWaveTitle>Almost done!</AnimatedWaveTitle>
        <div style={{ color: 'white', fontWeight: 300, fontSize: 20, textAlign: 'center', marginBottom: 5 }}>
          Captcha verification
        </div>
        <div style={{ color: 'rgba(255, 255, 255, 0.331)', fontSize: 12, textAlign: 'center', marginBottom: 18 }}>
          Let&apos;s make sure that you are not a robot.
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          {process.env.REACT_APP_PLAYWRIGHT_MODE === 'true' ? (
            <Button
              text={'Complete Register (Test Mode)'}
              onClick={() => handleCaptchaOnVerify('mock-token')}
              backgroundColor={theme._p_purple}
              borderStyle='none'
              borderRadius='8px'
              height='42px'
            />
          ) : (
            <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
              <HCaptcha
                languageOverride={'eng'}
                theme='dark'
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
            </div>
          )}
        </div>
      </>
    )

    const renderStatPending = () => (
      <>
        <div style={{ color: 'white', fontWeight: 300, fontSize: 20, textAlign: 'center', marginBottom: 5 }}>
          Captcha verification
        </div>
        <div style={{ color: 'rgba(255, 255, 255, 0.331)', fontSize: 12, textAlign: 'center', marginBottom: 18 }}>
          Processing your request...
        </div>

        <div style={{ height: 1, width: '100%', backgroundColor: 'rgba(255,255,255,0.12)', margin: '0 0 16px 0' }} />
        <div style={{ color: 'rgba(255,255,255,0.72)', textAlign: 'center', fontSize: 13 }}>
          Give us one moment to get things sorted...
        </div>
      </>
    )

    return (
      <Form
        sx={{
          borderRadius: 10,
          backgroundColor: '#000000c1',
          borderStyle: 'none',
          display: 'block',
          position: 'relative',
          padding: 12,
          width: '360px !important',
          maxWidth: '92vw',
          maxHeight: '80vh',
          overflowY: 'none',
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
    const cancelVerification = () => {
      setEmailCode('')
      setEmailCreationCode('')
      setEmailVerificationLoading(false)
      setRegisterSection('design')
      setPage(PAGE_GET_INFO)
    }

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
        emitNotificationEvent('Verification', 'Invalid verification code structure. Please try again.', <ErrorNotifySVG/>, 'red')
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
          emitNotificationEvent('Verification', 'Email verified. Complete captcha to finish registration.', <SuccessSVG/>, 'green')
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
          borderRadius: 10,
          backgroundColor: '#000000c1',
          borderStyle: 'none',
          display: 'block',
          position: 'relative',
          padding: 12,
          width: '275px !important',
          maxWidth: '92vw',
          maxHeight: '80vh',
          overflowY: 'none',
          '-webkit-user-select': 'none',
          '-ms-user-select': 'none',
          'user-select': 'none'
        }}
      >
        <div style={{ color: 'white', fontWeight: 300, fontSize: 20, textAlign: 'center', marginBottom: 5 }}>
          Email verification
        </div>
        <div style={{ color: 'rgba(255, 255, 255, 0.331)', fontSize: 12, textAlign: 'center', marginBottom: 30 }}>
          We&apos;ve sent a code to <span style={{ color: 'rgba(255,255,255,0.8)' }}>{email || 'your email'}</span>. Enter it below to continue.
        </div>

        <div style={{ maxWidth: 360, margin: '0 auto', textAlign: 'left' }}>
          <Field
            maxCharCount={6}
            initText={''}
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
                color: theme._p_blue,
                cursor: emailVerificationLoading ? 'default' : 'pointer',
                textDecoration: 'underline'
              }}
            >
              Send again.
            </span>
          </div>
          <div style={{ marginTop: 30, display: 'flex', gap: 8 }}>
            <Button
              text={'Cancel'}
              onClick={cancelVerification}
              backgroundColor={theme.liteSpaceBay}
              borderStyle='none'
              borderRadius='8px'
              height='42px'
              sx={{ width: '50%', marginTop: 0 }}
            />
            <Button
              text={'Verify'}
              onClick={verifyCode}
              backgroundColor={theme._p_purple}
              borderStyle='none'
              borderRadius='8px'
              height='42px'
              sx={{ width: '50%', marginTop: 0 }}
            />
          </div>
        </div>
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
