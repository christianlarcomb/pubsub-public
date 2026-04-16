// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import Checkbox from '../../../../components/core-components/checkbox.component.jsx'
import { clearAllCookies, getCookie } from '../../../../scripts/authCookies.js'

import Field from '../../../../components/core-components/field.component.jsx'
import Button from '../../../../components/core-components/button.component.jsx'
import { emitModalPopEvent, emitModalPopAllEvent, emitNotificationEvent } from '../../../../components/event-components/index.jsx'
import CheckSVG from '../../../../assets/svgs/check.svg?react'
import ErrorNotifySVG from '../../../../assets/svgs/error.notify.svg?react'
import { buildApiUrl } from '../../../../scripts/buildServiceUrl.js'
const PasswordResetModalWrap = styled.div`
  min-height: 200px;
  width: 380px;

  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;

  h3 { margin: 4px 0; }
  h4 { margin: 4px 0; }
  p, ul { margin: 0; margin-bottom: 16px; }

  & > div:nth-child(1) {
    padding: 20px;
    text-align: center;
  }

  & > div:nth-child(2) {
    font-size: 16px;
    padding: 0 20px 20px 20px;
    max-height: 60vh;
    overflow: auto;
    display: grid;
    gap: 20px;
  }
`

export default function PasswordResetModal() {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()

  const [loading, setLoading] = useState(false)
  const [oldPassword, setOldPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [invalidateSessions, setInvalidateSessions] = useState(true)

  const apiRequest = async ({ url, context, payload }) => {
    try {
      setLoading(true)
      const ajwt = getCookie('ajwt')
      const REQ_URI = buildApiUrl('core', url)
      const REQ_HDR = { headers: { context, authorization: ajwt ? `Bearer ${ajwt}` : undefined } }
      const REQ_BDY = payload || undefined
      const res = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
      return { ok: res.status >= 200 && res.status < 300, status: res.status, body: res.data }
    } catch (err) {
      const status = err?.response?.status || 0
      emitNotificationEvent('Error', err?.response?.data?.['PubSub Response']?.header?.message || 'Something went wrong. Try again later', <ErrorNotifySVG/>, theme._p_red)
      return { ok: false, status, body: err?.response?.data }
    } finally {
      setLoading(false)
    }
  }
  const handleReset = async () => {
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/
    if (!passwordRegex.test(password)) {
      emitNotificationEvent('Error', 'Password does not meet complexity requirements', <ErrorNotifySVG/>, theme._p_red)
      return
    }
    if (password !== confirm) {
      emitNotificationEvent('Error', 'Passwords do not match', <ErrorNotifySVG/>, theme._p_red)
      return
    }
    const { ok } = await apiRequest({
      url: '/api/v1/core/access/reset',
      context: 'reset',
      payload: {
        opts: { invalidateSessions },
        reset: { oldPassword },
        recovery: { email: null, code: null },
        resolve: { newPassword: password }
      }
    })
    if (ok) {
      emitNotificationEvent('Success!', 'Password updated.', <CheckSVG/>, theme._p_green)
      
      if (invalidateSessions) {
        // Pop all modals and then navigate to sign-in
        emitModalPopAllEvent()
        clearAllCookies() // Clear all cookies to ensure complete logout
        navigate('/account-portal/sign-in')
      } else {
        // Only pop the password reset modal
        emitModalPopEvent()
      }
    }
  }

  return (
    <PasswordResetModalWrap>
      <div>Password Reset</div>
      <div>
        <div>Enter your current password and a new password:</div>
        <Field
          maxCharCount={64}
          initText={'Current password...'}
          title={'Current Password'}
          stateMirror={setOldPassword}
          sx={{
            margin: 0,
            '& > div > div:nth-child(1)': { fontSize: '16px !important' },
            '& > div > div:nth-child(2)': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderColor: `${theme.ashBay} !important`,
              borderRadius: '0px !important',
              height: '50px !important'
            }
          }}
        />
        <Field
          maxCharCount={64}
          initText={'New password...'}
          title={'New Password'}
          stateMirror={setPassword}
          sx={{
            margin: 0,
            '& > div > div:nth-child(1)': { fontSize: '16px !important' },
            '& > div > div:nth-child(2)': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderColor: `${theme.ashBay} !important`,
              borderRadius: '0px !important',
              height: '50px !important'
            }
          }}
        />
        <Field
          maxCharCount={64}
          initText={'Confirm password...'}
          title={'Confirm Password'}
          stateMirror={setConfirm}
          sx={{
            margin: 0,
            '& > div > div:nth-child(1)': { fontSize: '16px !important' },
            '& > div > div:nth-child(2)': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderColor: `${theme.ashBay} !important`,
              borderRadius: '0px !important',
              height: '50px !important'
            }
          }}
        />
        <section style={{ height: 30, display: 'flex', color: 'white', margin: '10px 0', alignItems: 'center' }}>
          <Checkbox
            sx={{ marginRight: '7px !important' }}
            isToggled={invalidateSessions}
            onClick={_=>setInvalidateSessions(_=>!_)}
          />
          <span>Invalidate all active user sessions on reset?</span>
        </section>
        <Button
          text={loading ? 'Resetting…' : 'Reset Password'}
          onClick={handleReset}
          sx={{ '& > button': { height: 48, borderRadius: '0 !important', backgroundColor: `${theme.atmosphericBay} !important`, borderStyle: 'none' } }}
        />
      </div>
    </PasswordResetModalWrap>
  )
}


