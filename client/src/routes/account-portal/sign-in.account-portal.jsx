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

import React, { useContext, useState } from 'react'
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
import XSVG from '../../assets/svgs/x.svg?react'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import SuccessSVG from '../../assets/svgs/check.svg?react'
import { useJwt } from '../../state_management/contexts/JwtContextProvider.js'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'
import { clearAllCookies, setAuthCookie } from '../../scripts/authCookies.js'

const SignInSVGStyled = styled(SignInSVG)`
  fill: white;
  height: 35px;
`

/* This is an Implementation Component */
export default
function SignInAccountPortal (props) {
  const theme = useContext(ThemeContext)
  const { updateSjwt, updateAjwt } = useJwt()

  // Login stage: 0 = credentials, 1 = MFA method selection, 2 = MFA code input
  const [stage, setStage] = useState(0)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  
  // 2FA state
  const [mfaChallengeId, setMfaChallengeId] = useState(null)
  const [availableMfaMethods, setAvailableMfaMethods] = useState([])
  const [selectedMfaMethod, setSelectedMfaMethod] = useState(null)
  const [mfaCode, setMfaCode] = useState('')

  const { setUserState, clearUserState } = useUserReduxState()
  const { setPreferencesState, clearPreferencesState } = usePreferencesReduxState()

  const navigate = useNavigate()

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
      // Alert user
      emitNotificationEvent('Error', 'Failed to connect to Session. Is Live mode enabled?', <ErrorNotifySVG/>, 'red')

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
    // Ignoring due to invalid fields
    if (email.length === 0 || password.length === 0) {
      return emitNotificationEvent('Login Error', `Empty ${!email ? 'email' : ''} ${!email && !password ? '/' : ''} ${!password ? 'password' : ''} provided...`, <ErrorNotifySVG/>, 'red')
    }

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
      const response = err?.response?.data['PubSub Response']?.header?.message || 'Invalid verification code. Please try again.'
      emitNotificationEvent('Error', response, <ErrorNotifySVG/>, 'red')
    }
  }

  const renderStage1 = () => (
    <Form
      sx={{
        borderRadius: 0,
        backgroundColor: theme.liteSpaceBay,
        borderColor: theme.atmosphericBay,
        borderWidth: 2,
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '250px !important'
      }}
    >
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
        <span style={{ color: 'white', fontWeight: 600, marginLeft: 7 }}>Sign-in</span>
      </div>

      <div style={{ height: 10 }}/>

      <form
        autoComplete='on'
        onSubmit={e => {
          e.preventDefault()
          handleLoginSubmit()
        }}
      >
        <Field
          maxCharCount ={50}
          displayCharCount={true}
          initText ="Email"
          inputType="email"
          required ={true}
          title ={'Email'}
          name='email'
          autoComplete='email'
          stateMirror={state => setEmail(state)}
        />

        <Field
          maxCharCount ={50}
          displayCharCount={true}
          initText ="Password"
          inputType="password"
          required ={true}
          title ={'Password'}
          footnote ={'Forgot your password?'}
          footnoteLink ={'/account-portal/recovery'}
          name='password'
          autoComplete='current-password'
          stateMirror={state => setPassword(state)}
        />

        <div style={{ height: 15 }}/>

        <Button
          text={'Sign In'}
          type={'submit'}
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
      </form>

    </Form>
  )

  const renderStage2 = () => (
    <Form
      sx={{
        borderRadius: 0,
        backgroundColor: theme.liteSpaceBay,
        borderColor: theme.atmosphericBay,
        borderWidth: 2,
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '250px !important'
      }}
    >
      <Button
        onClick={() => {
          setStage(0)
          setMfaChallengeId(null)
          setAvailableMfaMethods([])
          setSelectedMfaMethod(null)
        }}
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
          sx={{
            '& > button': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderStyle: 'none',
              borderRadius: '0px !important',
              height: 45,
              '&:hover': {
                filter: 'brightness(100%)',
                backgroundColor: `${theme._p_purple} !important`
              }
            }
          }}
        />
      )}

      {availableMfaMethods.includes('totp') && (
        <Button
          text={'Authenticator App'}
          onClick={() => handleMfaMethodSelect('totp')}
          sx={{
            '& > button': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderStyle: 'none',
              borderRadius: '0px !important',
              height: 45,
              '&:hover': {
                filter: 'brightness(100%)',
                backgroundColor: `${theme._p_purple} !important`
              }
            }
          }}
        />
      )}

      {/* Backup codes not supported initially
      {availableMfaMethods.includes('backup') && (
        <Button
          text={'Backup Code'}
          onClick={() => handleMfaMethodSelect('backup')}
          sx={{
            '& > button': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderStyle: 'none',
              borderRadius: '0px !important',
              height: 45,
              '&:hover': {
                filter: 'brightness(100%)',
                backgroundColor: `${theme._p_purple} !important`
              }
            }
          }}
        />
      )}
      */}

    </Form>
  )

  const renderStage3 = () => (
    <Form
      sx={{
        borderRadius: 0,
        backgroundColor: theme.liteSpaceBay,
        borderColor: theme.atmosphericBay,
        borderWidth: 2,
        display: 'block',
        position: 'relative',
        padding: 12,
        width: '250px !important'
      }}
    >
      <Button
        onClick={() => {
          setStage(1)
          setMfaCode('')
        }}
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

    </Form>
  )

  if (stage === 0) return renderStage1()
  if (stage === 1) return renderStage2()
  if (stage === 2) return renderStage3()
  
  return renderStage1()
}
