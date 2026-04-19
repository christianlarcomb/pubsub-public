// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useContext, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import axios from 'axios'
import Button from '../../../../components/core-components/button.component.jsx'
import Field from '../../../../components/core-components/field.component.jsx'
import { emitModalPopEvent, emitNotificationEvent } from '../../../../components/event-components/index.jsx'
import { getCookie } from '../../../../scripts/authCookies.js'
import AlertNotifySVG from '../../../../assets/svgs/alert.notify.svg?react'
import ErrorNotifySVG from '../../../../assets/svgs/error.notify.svg?react'
import SuccessNotifySVG from '../../../../assets/svgs/success.notify.svg?react'
import { fetchSelfUserData, updateInternalReduxStates } from '../../../../state_management/watchdogs/UserReduxStateWatchdog.js'
import useUserReduxState from '../../../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../../../state_management/hooks/usePreferencesReduxState.js'
import { buildApiUrl } from '../../../../scripts/buildServiceUrl.js'

const Wrap = styled.div`
  min-height: 200px;
  width: 420px;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
  & > div:nth-child(1) { padding: 20px; text-align: center; }
  & > div:nth-child(2) { font-size: 16px; padding: 0 20px 20px 20px; max-height: 60vh; overflow: auto; display: grid; gap: 20px; }
`

export default function Disable2FAModal({ method }) {
  const theme = useContext(ThemeContext)
  const [loading, setLoading] = useState(false)
  const [password, setPassword] = useState('')
  const { setUserState } = useUserReduxState()
  const { setPreferencesState } = usePreferencesReduxState()

  const api = async ({ path, context, data }) => {
    try {
      setLoading(true)
      const ajwt = getCookie('ajwt')
      const REQ_URI = buildApiUrl('core', path)
      const REQ_HDR = { headers: { context, authorization: `Bearer ${ajwt}` } }
      const res = await axios.post(REQ_URI, data, REQ_HDR)
      return res?.data
    }
    catch (err) {
      const message = err?.response?.data?.['PubSub Response']?.header?.message || 'Failed to disable 2FA. Try again later.'
      emitNotificationEvent('Two-Factor Authentication (2FA)', message, <ErrorNotifySVG />, theme._p_red)
      throw err
    }
    finally { setLoading(false) }
  }

  const handleDisable = async () => {
    const passwordTrim = (password || '').trim()
    if (passwordTrim.length === 0) return emitNotificationEvent('Two-Factor Authentication (2FA)', 'Password is required', <AlertNotifySVG />, theme._p_orange)

    try {
      const data = await api({ 
        path: '/api/v1/core/2fa/remove', 
        context: method, 
        data: { password: passwordTrim } 
      })
      const ok = data?.['PubSub Response']?.header?.status === 'Success'
      if (ok) {
        emitNotificationEvent('Two-Factor Authentication (2FA)', `${method === 'totp' ? 'Authenticator' : 'Email'} 2FA disabled.`, <SuccessNotifySVG />, theme._p_green)
        
        // Refresh user data to update 2FA status
        try {
          const updatedData = await fetchSelfUserData()
          if (!updatedData) throw new Error('Updated user data unavailable after 2FA removal')
          await updateInternalReduxStates({
            data: updatedData,
            cancelled: false,
            setUserState: setUserState,
            setUserPref: setPreferencesState
          })
        } catch (err) {
          console.error('Failed to refresh user data after 2FA removal:', err)
        }
        
        emitModalPopEvent()
      }
    } catch (_err) {
      // Error already handled in api function
    }
  }

  const methodLabel = method === 'totp' ? 'Authenticator App' : 'Email'

  return (
    <Wrap>
      <div>Disable {methodLabel} 2FA</div>
      <div>
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ fontSize: 14, opacity: 0.7 }}>
            Enter your password to confirm disabling {methodLabel} 2FA.
          </div>
          <Field 
            maxCharCount={100} 
            initText={'Password'} 
            inputType="password"
            title={'Password'} 
            stateMirror={setPassword}
            sx={{ 
              '& > div > div:nth-child(2)': { 
                backgroundColor: `${theme.atmosphericBay} !important`, 
                borderColor: `${theme.ashBay} !important`, 
                borderRadius: '0px !important', 
                height: '50px !important' 
              } 
            }} 
          />
          <Button 
            text={loading ? 'Disabling…' : 'Disable'} 
            onClick={handleDisable} 
            sx={{ 
              '& > button': { 
                height: 48, 
                width: '160px', 
                borderRadius: '0 !important', 
                backgroundColor: `${theme.atmosphericBay} !important`, 
                borderStyle: 'none' 
              } 
            }} 
          />
        </div>
      </div>
    </Wrap>
  )
}

