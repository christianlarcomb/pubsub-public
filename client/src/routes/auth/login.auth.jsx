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

import React, { useContext, useRef, useState } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import styled, { ThemeContext } from 'styled-components'
import Long from 'long'

import Form from '../../components/core-components/form.component.jsx'
import Field from '../../components/core-components/field.component.jsx'
import Emblem from '../../components/core-components/emblem.component.jsx'
import Button from '../../components/core-components/button.component.jsx'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'
import { fetchSelfUserData, updateInternalReduxStates } from '../../state_management/watchdogs/UserReduxStateWatchdog.js'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'

/* SVG Imports */
import SignInSVG from '../../assets/svgs/sign-in.svg?react'
import ArrowLeftSVG from '../../assets/svgs/arrow-left.svg?react'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import SuccessSVG from '../../assets/svgs/check.svg?react'
import ComputerSVG from '../../assets/svgs/computer.svg?react'
import ModeIdSVG from '../../assets/svgs/mode-id.svg?react'
import { useJwt } from '../../state_management/contexts/JwtContextProvider.js'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { clearAllCookies, setAuthCookie } from '../../scripts/authCookies.js'

const SignInSVGStyled = styled(SignInSVG)`
  fill: white;
  height: 35px;
`

const ModeIdSVGStyled = styled(ModeIdSVG)`
  fill: white;
  height: 35px;
`

const DeviceList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`

const DeviceRow = styled.div`
  align-items: center;
  background: ${props => props.$selected ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)'};
  border: 1px solid ${props => props.$selected ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)'};
  border-radius: 10px;
  display: flex;
  gap: 8px;
  padding: 8px;
`

const DeviceIconBox = styled.div`
  align-items: center;
  display: flex;
  flex: 0 0 28px;
  height: 28px;
  justify-content: center;
  width: 28px;

  svg {
    fill: white;
    height: 20px;
    width: 20px;
  }
`

const DeviceInfo = styled.div`
  color: white;
  flex: 1;
  min-width: 0;
`

const DeviceName = styled.div`
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const DeviceDate = styled.div`
  color: rgba(255,255,255,0.68);
  font-size: 11px;
  margin-top: 2px;
`

const DeviceToggleButton = styled.button`
  background: ${props => props.$selected ? props.theme._p_purple : 'rgba(255,255,255,0.12)'};
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 999px;
  color: white;
  cursor: pointer;
  flex: 0 0 auto;
  font-size: 11px;
  padding: 6px 8px;
`

const PhoneDeviceSVG = props => (
  <svg viewBox='0 0 24 24' {...props}>
    <path d='M7 2h10c1.1 0 2 .9 2 2v16c0 1.1-.9 2-2 2H7c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2zm0 3v14h10V5H7zm4 15h2v1h-2v-1z'/>
  </svg>
)

/* This is an Implementation Component */
export default
function SignInAccountPortal (props) {
  const theme = useContext(ThemeContext)
  const { updateSjwt, updateAjwt } = useJwt()

  // Login stage: 0 = credentials, 1 = MFA method selection, 2 = MFA code input
  const [stage, setStage] = useState(0)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoginSubmitting, setIsLoginSubmitting] = useState(false)
  const isLoginSubmittingRef = useRef(false)
  
  // 2FA state
  const [mfaChallengeId, setMfaChallengeId] = useState(null)
  const [availableMfaMethods, setAvailableMfaMethods] = useState([])
  const [selectedMfaMethod, setSelectedMfaMethod] = useState(null)
  const [mfaCode, setMfaCode] = useState('')
  const [deviceLimitChallengeId, setDeviceLimitChallengeId] = useState(null)
  const [deviceLimitDevices, setDeviceLimitDevices] = useState([])
  const [selectedDeviceSuids, setSelectedDeviceSuids] = useState([])
  const [deviceLimitReturnStage, setDeviceLimitReturnStage] = useState(0)
  const [isSubmittingDevices, setIsSubmittingDevices] = useState(false)

  const { setUserState, clearUserState } = useUserReduxState()
  const { setPreferencesState, clearPreferencesState } = usePreferencesReduxState()

  const navigate = useNavigate()

  const clearDeviceLimitState = () => {
    setDeviceLimitChallengeId(null)
    setDeviceLimitDevices([])
    setSelectedDeviceSuids([])
    setIsSubmittingDevices(false)
  }

  const handleDeviceLimitResponse = (err, returnStage) => {
    const payload = err?.response?.data?.['PubSub Response']?.payload
    if (err?.response?.status !== 409 || !payload?.requiresDeviceDisconnect) return false

    setDeviceLimitChallengeId(payload.deviceLimitChallengeId)
    setDeviceLimitDevices(payload.devices || [])
    setSelectedDeviceSuids([])
    setDeviceLimitReturnStage(returnStage)
    setStage(3)
    return true
  }

  const toggleDeviceForRelease = (suid) => {
    const normalizedSuid = String(suid || '')
    setSelectedDeviceSuids(prev => prev.includes(normalizedSuid)
      ? prev.filter(value => value !== normalizedSuid)
      : [...prev, normalizedSuid])
  }

  const formatDeviceDate = (dateEpoch) => {
    const n = Number(dateEpoch)
    if (!Number.isFinite(n) || n <= 0) return 'Recent session'
    return `Last seen ${new Date(n).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  }

  const handleSubmitDevicesAndLogin = async () => {
    if (selectedDeviceSuids.length === 0) {
      return emitNotificationEvent('Error', 'Select at least one device to disconnect.', <ErrorNotifySVG/>, 'red')
    }

    setIsSubmittingDevices(true)
    const connection_uri = buildApiUrl('core', '/api/v1/core/access/login/release-devices')

    try {
      const result = await axios.post(connection_uri, {
        deviceLimitChallengeId,
        suids: selectedDeviceSuids
      })
      clearDeviceLimitState()
      await handleSuccessfulLogin(result)
    } catch (err) {
      if (handleDeviceLimitResponse(err, 3)) return

      const response = err?.response?.data['PubSub Response']?.header?.message || 'Failed to disconnect selected devices.'
      emitNotificationEvent('Error', response, <ErrorNotifySVG/>, 'red')
    } finally {
      setIsSubmittingDevices(false)
    }
  }

  const handleSuccessfulLogin = async (result) => {
    // 1) Parse response
    const { payload } = result.data['PubSub Response']
    const [sjwt, ajwt] = payload
    const uuid = (sjwt?.ids?.uuid?.low && new Long(sjwt?.ids?.uuid?.low, sjwt?.ids?.uuid?.high, sjwt?.ids?.uuid?.unsigned).toString()) || sjwt?.ids?.uuid
    const suid = (sjwt?.ids?.suid?.low && new Long(sjwt?.ids?.suid?.low, sjwt?.ids?.suid?.high, sjwt?.ids?.suid?.unsigned).toString()) || sjwt?.ids?.suid
    const metaEpoch = Number(process.env.REACT_APP_META_EPOCH) || 0

    // 2) Figure expiration dates from server-projected epochs (reflects 3d or 30d)
    const ajwtExpDate = new Date(ajwt?.projectedExpirationEpoch + metaEpoch || (Date.now() + 60 * 60 * 1000))
    const sjwtExpDate = new Date(sjwt?.projectedExpirationEpoch + metaEpoch || (Date.now() + 3 * 24 * 60 * 60 * 1000))

    // Clear old cookies to prevent stale/invalid cookies
    localStorage.clear()
    clearAllCookies()
    clearUserState()
    clearPreferencesState()

    // 3) Set application cookies
    // NOTE: THESE ARE USED BY SESSION SOCKET ON CONNECTION - IT WILL GET PASSED ALONG
    setAuthCookie({ name: 'ajwt', value: ajwt.token, expires: ajwtExpDate })
    setAuthCookie({ name: 'sjwt', value: sjwt.token, expires: sjwtExpDate })
    setAuthCookie({ name: 'uuid', value: uuid, expires: sjwtExpDate })
    setAuthCookie({ name: 'suid', value: suid, expires: sjwtExpDate })
    // Update context
    updateSjwt(sjwt.token)
    updateAjwt(ajwt.token)

    // 4) Establish socket connection
    const isSessionConnected = await SESSION_SOCKET?.connect()
    if (!isSessionConnected) {
      const connectError = SESSION_SOCKET?.lastConnectError || ''
      const message = connectError === 'Connection Limit Exceeded'
        ? 'Device limit reached. Please disconnect another device before logging in.'
        : connectError === 'Invalid Session Batch'
          ? 'This session is no longer valid. Please try logging in again.'
          : 'Failed to connect to Session. Is Live mode enabled?'

      // Alert user
      emitNotificationEvent('Error', message, <ErrorNotifySVG/>, 'red')

      // Clear old cookies to prevent stale/invalid cookies
      localStorage.clear()
      clearAllCookies()
      clearUserState()
      clearPreferencesState()

      // Exit further processing
      return
    }

    // 5) Fetch self-data
    // fetch updated self-doc
    const updatedData = await fetchSelfUserData()
    // update internal store
    await updateInternalReduxStates({
      data: updatedData,
      cancelled: false,
      setUserState: setUserState,
      setUserPref: setPreferencesState
    })
    
    // 6) Redirect navigation & emit notification
    navigate('/app')
    emitNotificationEvent('Login Success!', 'Welcome back!', <SuccessSVG/>, 'green')
  }

  const handleLoginSubmit = async () => {
    if (isLoginSubmittingRef.current) return

    // Ignoring due to invalid fields
    if (email.length === 0 || password.length === 0) {
      return emitNotificationEvent('Login Error', `Empty ${!email ? 'email' : ''} ${!email && !password ? '/' : ''} ${!password ? 'password' : ''} provided...`, <ErrorNotifySVG/>, 'red')
    }

    isLoginSubmittingRef.current = true
    setIsLoginSubmitting(true)

    const form = {
      data: {
        email,
        password
      }
    }

    // Construct connection URI for Core request on account login
    const connection_uri = buildApiUrl('core', '/api/v1/core/access/login')

    const req_header = {
      headers: { context: 'login' }
    }

    try {
      const result = await axios.post(connection_uri, form, req_header)
      
      // Check if 2FA is required (202 status)
      if (result.status === 202) {
        const { payload } = result.data['PubSub Response']
        if (payload?.requires2FA) {
          setMfaChallengeId(payload.challengeId)
          setAvailableMfaMethods(payload.availableMethods || [])
          setStage(1)
          return
        }
      }

      // Normal login success
      await handleSuccessfulLogin(result)
    } catch (err) {
      if (handleDeviceLimitResponse(err, 0)) return

      // Check if it's a 202 response (axios treats 202 as error in some cases)
      if (err?.response?.status === 202) {
        const { payload } = err.response.data['PubSub Response']
        if (payload?.requires2FA) {
          setMfaChallengeId(payload.challengeId)
          setAvailableMfaMethods(payload.availableMethods || [])
          setStage(1)
          return
        }
      }

      // Fetch response message
      const response = err?.response?.data['PubSub Response']?.header?.message || 'Something went wrong. Try again later.'
      emitNotificationEvent('Error', response, <ErrorNotifySVG/>, 'red')
    } finally {
      isLoginSubmittingRef.current = false
      setIsLoginSubmitting(false)
    }
  }

  const handleMfaMethodSelect = async (method) => {
    setSelectedMfaMethod(method)
    
    // If email is selected, request OTP
    if (method === 'email') {
      const connection_uri = buildApiUrl('core', '/api/v1/core/2fa/login/email')

      try {
        await axios.post(connection_uri, { challengeId: mfaChallengeId })
        emitNotificationEvent('Email Sent', 'Check your email for the verification code.', <SuccessSVG/>, 'green')
        setStage(2)
      } catch (err) {
        const response = err?.response?.data['PubSub Response']?.header?.message || 'Failed to send email OTP.'
        emitNotificationEvent('Error', response, <ErrorNotifySVG/>, 'red')
      }
    } else {
      // TOTP - just show code input
      // Backup codes not supported initially
      setStage(2)
    }
  }

  const handleMfaCodeSubmit = async () => {
    if (mfaCode.length === 0) {
      return emitNotificationEvent('Error', 'Please enter your verification code.', <ErrorNotifySVG/>, 'red')
    }

    const connection_uri = buildApiUrl('core', '/api/v1/core/access/login')

    const form = {
      data: {},
      mfaAuth: {
        challengeId: mfaChallengeId,
        code: mfaCode,
        type: selectedMfaMethod
      }
    }

    const req_header = {
      headers: { context: 'login' }
    }

    try {
      const result = await axios.post(connection_uri, form, req_header)
      await handleSuccessfulLogin(result)
    } catch (err) {
      if (handleDeviceLimitResponse(err, 2)) return

      const response = err?.response?.data['PubSub Response']?.header?.message || 'Invalid verification code. Please try again.'
      emitNotificationEvent('Error', response, <ErrorNotifySVG/>, 'red')
    }
  }

  const renderStage1 = () => (
    <Form
      sx={{
        borderRadius: 10,
        backgroundColor: '#000000c1',
        borderStyle: 'none',
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '275px !important'
      }}
    >
      <div style={{ color: 'white', fontWeight: 300, fontSize: 20, textAlign: 'center' }}>
        Welcome back!
      </div>

      <div style={{ height: 20 }}/>

      <form
        autoComplete='on'
        onSubmit={e => {
          e.preventDefault()
          handleLoginSubmit()
        }}
      >
        <Field
          maxCharCount ={50}
          displayCharCount={false}
          initText =""
          inputType="email"
          required ={true}
          title ={'Email'}
          name='email'
          autoComplete='email'
          stateMirror={state => setEmail(state)}
          sx={{
            marginBottom: '15px !important'
          }}
        />

        <Field
          maxCharCount ={50}
          displayCharCount={false}
          initText =""
          inputType="password"
          required ={true}
          title ={'Password'}
          name='password'
          autoComplete='current-password'
          stateMirror={state => setPassword(state)}
        />

        <div style={{ marginTop: 2, fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>
          <span
            role='button'
            tabIndex={0}
            onClick={() => navigate('/login/recovery')}
            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && navigate('/login/recovery')}
            style={{ textDecoration: 'underline', cursor: 'pointer', color: 'white' }}
          >
            Forgot your password?
          </span>
        </div>

        <div style={{ height: 25 }}/>

        <Button
          text={isLoginSubmitting ? 'Logging In...' : 'Log In'}
          type={'submit'}
          backgroundColor={theme._p_purple}
          disabled={isLoginSubmitting}
        />

        <div style={{ marginTop: 6, fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>
          <span style={{ opacity: 0.55 }}>Don&apos;t have an account?</span>{' '}
          <span
            role='button'
            tabIndex={0}
            onClick={() => navigate('/register')}
            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && navigate('/register')}
            style={{ textDecoration: 'underline', cursor: 'pointer', color: 'white' }}
          >
            Register
          </span>
        </div>
      </form>

    </Form>
  )

  const renderStage2 = () => (
    <Form
      sx={{
        borderRadius: 10,
        backgroundColor: '#000000c1',
        borderStyle: 'none',
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '275px !important'
      }}
    >
      <Button
        onClick={() => {
          setStage(0)
          setMfaChallengeId(null)
          setAvailableMfaMethods([])
          setSelectedMfaMethod(null)
        }}
        contents={<ArrowLeftSVG style={{ fill: 'white', width: 16, height: 16 }}/>}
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

      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Emblem
          props={props}
          icon={<SignInSVGStyled/>}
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
        <span style={{ color: 'white', fontWeight: 600, marginLeft: 7 }}>2FA Verification</span>
      </div>

      <div style={{ height: 10 }}/>

      <div style={{ color: 'white', marginBottom: 15 }}>
        Select a verification method:
      </div>

      {availableMfaMethods.includes('email') && (
        <Button
          text={'Email Code'}
          onClick={() => handleMfaMethodSelect('email')}
          backgroundColor={theme.atmosphericBay}
        />
      )}

      {availableMfaMethods.includes('totp') && (
        <Button
          text={'Authenticator App'}
          onClick={() => handleMfaMethodSelect('totp')}
          backgroundColor={theme.atmosphericBay}
        />
      )}

    </Form>
  )

  const renderStage3 = () => (
    <Form
      sx={{
        borderRadius: 10,
        backgroundColor: '#000000c1',
        borderStyle: 'none',
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '275px !important'
      }}
    >
      <Button
        onClick={() => {
          setStage(1)
          setMfaCode('')
        }}
        contents={<ArrowLeftSVG style={{ fill: 'white', width: 16, height: 16 }}/>}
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

      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Emblem
          props={props}
          icon={<SignInSVGStyled/>}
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
        <span style={{ color: 'white', fontWeight: 600, marginLeft: 7 }}>Enter Code</span>
      </div>

      <div style={{ height: 10 }}/>

      <div style={{ color: 'white', marginBottom: 15 }}>
        {selectedMfaMethod === 'email' && 'Enter the code sent to your email'}
        {selectedMfaMethod === 'totp' && 'Enter the code from your authenticator app'}
        {/* Backup codes not supported initially
        {selectedMfaMethod === 'backup' && 'Enter your backup code'}
        */}
      </div>

      <Field
        maxCharCount={10}
        displayCharCount={true}
        initText="Verification Code"
        inputType="text"
        required={true}
        title={'Code'}
        stateMirror={state => setMfaCode(state)}
      />

      <div style={{ height: 15 }}/>

      <Button
        text={'Verify'}
        onClick={handleMfaCodeSubmit}
        backgroundColor={theme.atmosphericBay}
      />

    </Form>
  )

  const renderStage4 = () => (
    <Form
      sx={{
        borderRadius: 10,
        backgroundColor: '#000000c1',
        borderStyle: 'none',
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '360px !important'
      }}
    >
      <Button
        onClick={() => {
          const nextStage = deviceLimitReturnStage
          clearDeviceLimitState()
          setStage(nextStage)
        }}
        contents={<ArrowLeftSVG style={{ fill: 'white', width: 16, height: 16 }}/>}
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

      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Emblem
          props={props}
          icon={<ModeIdSVGStyled/>}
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
        <span style={{ color: 'white', fontWeight: 600, marginLeft: 7 }}>Device limit reached</span>
      </div>

      <div style={{ height: 10 }}/>

      <div style={{ color: 'rgba(255,255,255,0.78)', fontSize: 13, marginBottom: 15 }}>
        Select stale devices to disconnect, then continue signing in on this device.
      </div>

      <DeviceList>
        {deviceLimitDevices.map(device => {
          const suid = String(device?.suid || '')
          const selected = selectedDeviceSuids.includes(suid)
          const isMobile = device?.deviceClass === 'mobile'

          return (
            <DeviceRow key={suid} $selected={selected}>
              <DeviceIconBox>
                {isMobile ? <PhoneDeviceSVG/> : <ComputerSVG/>}
              </DeviceIconBox>
              <DeviceInfo>
                <DeviceName>{device?.deviceName || 'Unknown device'}</DeviceName>
                <DeviceDate>{formatDeviceDate(device?.dateEpoch)}</DeviceDate>
              </DeviceInfo>
              <DeviceToggleButton
                type='button'
                $selected={selected}
                onClick={() => toggleDeviceForRelease(suid)}
              >
                {selected ? 'Selected' : 'Disconnect'}
              </DeviceToggleButton>
            </DeviceRow>
          )
        })}
      </DeviceList>

      <div style={{ height: 15 }}/>

      <Button
        text={isSubmittingDevices ? 'Submitting...' : 'Submit and Login'}
        onClick={handleSubmitDevicesAndLogin}
        backgroundColor={theme.atmosphericBay}
        disabled={selectedDeviceSuids.length === 0 || isSubmittingDevices}
      />

    </Form>
  )

  if (stage === 0) return renderStage1()
  if (stage === 1) return renderStage2()
  if (stage === 2) return renderStage3()
  if (stage === 3) return renderStage4()
  
  return renderStage1()
}
