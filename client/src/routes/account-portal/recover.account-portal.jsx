// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Recover_Account-Portal
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext, useState } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'
import styled, { ThemeContext } from 'styled-components'

import Form from '../../components/core-components/form.component.jsx'
import Field from '../../components/core-components/field.component.jsx'
import Emblem from '../../components/core-components/emblem.component.jsx'
import Button from '../../components/core-components/button.component.jsx'
import { emitNotificationEvent } from '../../components/event-components/index.jsx'
import BulbSVG from '../../assets/svgs/bulb.svg?react'
import GrinSVG from '../../assets/svgs/grin.svg?react'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'
import Checkbox from '../../components/core-components/checkbox.component.jsx'
import { buildApiUrl } from '../../scripts/buildServiceUrl.js'

/* SVG Imports */
import SafetySVG from '../../assets/svgs/shield-check.svg?react'
import XSVG from '../../assets/svgs/x.svg?react'
const SafetySVGStyled = styled(SafetySVG)`
  fill: white;
  height: 35px;
`

/* This is an Implementation Component */
export default
function RecoverAccountPortal (props) {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()

  const [page, setPage] = useState(0)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [invalidateSessions, setInvalidateSessions] = useState(true)

  const apiRequest = async ({ context, data }) => {
    try {
      setLoading(true)
      const REQ_URI = buildApiUrl('core', '/api/v1/core/access/recovery')
      const REQ_HDR = { headers: { context } }
      const REQ_BDY = { data }

      const res = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
      const isOk = res.status >= 200 && res.status < 300
      return { ok: isOk, status: res.status, body: res.data }
    } catch (err) {
      const status = err?.response?.status || 0
      return { ok: false, status, body: err?.response?.data }
    } finally {
      setLoading(false)
    }
  }

  return (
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
          icon={<SafetySVGStyled/>}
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
        <span style={{ color: 'white', fontWeight: 600, marginLeft: 7 }}>Account Recovery</span>
      </div>

      <div style={{ height: 10 }}/>

      {page === 0 && (
        <Field
          maxCharCount ={50}
          initText ="Email"
          title ={'Recovery Email'}
          stateMirror={state => setEmail(state)}
          sx={{
            margin: 0,
            '& > div > div:nth-child(1)': {
              fontSize: '16px !important'
            },
            '& > div > div:nth-child(2)': {
              backgroundColor: `${theme.atmosphericBay} !important`,
              borderColor: `${theme.ashBay} !important`,
              borderRadius: '0px !important',
              height: '50px !important'
            }
          }}
        />
      )}

      {page === 1 && (
        <Field
          maxCharCount ={6}
          initText ="1A2B3C"
          title ={'Recovery Code'}
          stateMirror={state => setCode(state)}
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
      )}

      {page === 2 && (
        <>
          <Field
            maxCharCount ={64}
            initText ="New Password"
            inputType="password"
            title ={'New Password'}
            stateMirror={state => setNewPassword(state)}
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
          <div style={{ height: 10 }}/>
          <Field
            maxCharCount ={64}
            initText ="Confirm Password"
            inputType="password"
            title ={'Confirm Password'}
            stateMirror={state => setConfirmPassword(state)}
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
          <div style={{
            margin: '-2px 0 15px 0',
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
          <div style={{ height: 10 }}/>
          <section style={{ height: 30, display: 'flex', color: 'white', margin: '10px 0', alignItems: 'center' }}>
            <Checkbox
              sx={{ marginRight: '7px !important' }}
              isToggled={invalidateSessions}
              onClick={_=>setInvalidateSessions(_=>!_)}
            />
            <span>Invalidate all active user sessions on reset?</span>
          </section>
        </>
      )}

      <div style={{ height: 15 }}/>

      <Button
        text={page === 0 ? (loading ? 'Sending...' : 'Send Code') : page === 1 ? (loading ? 'Verifying...' : 'Verify Code') : (loading ? 'Resetting...' : 'Reset Password')}
        onClick={async () => {
          if (page === 0) {
            const emailNorm = email.trim().toLowerCase()
            if (!emailNorm) { emitNotificationEvent('Recovery', 'Please enter your email', <BulbSVG/>, theme._p_orange); return }
            const { ok } = await apiRequest({ context: 'start', data: { email: emailNorm } })
            if (ok) {
              emitNotificationEvent('Recovery', 'If the account exists, an email was sent with your code', <BulbSVG/>, theme._p_orange)
              setPage(1)
            } else {
              emitNotificationEvent('Recovery Error', 'Failed to send recovery email. Try again later', <ErrorNotifySVG/>, theme._p_red)
            }
          } else if (page === 1) {
            const emailNorm = email.trim().toLowerCase()
            const codeTrim = code.trim().toUpperCase()
            if (!codeTrim) { emitNotificationEvent('Recovery', 'Please enter the recovery code', <BulbSVG/>, theme._p_orange); return }
            const codeRegex = /^[1-9A-Z]{6}$/
            if (!codeRegex.test(codeTrim)) { emitNotificationEvent('Recovery', 'Code must be 6 characters (1-9, A-Z, e.g., 1A2B3C)', <BulbSVG/>, theme._p_orange); return }
            const { ok } = await apiRequest({ context: 'verify', data: { email: emailNorm, code: codeTrim } })
            if (ok) {
              emitNotificationEvent('Recovery', 'Code verified. Please enter a new password', <GrinSVG/>, theme._p_green)
              setPage(2)
            } else {
              emitNotificationEvent('Recovery Error', 'Invalid code. Please try again', <ErrorNotifySVG/>, theme._p_red)
            }
          } else if (page === 2) {
            const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&()])[A-Za-z\d@$!%*?&()]{6,}$/
            if (!passwordRegex.test(newPassword)) { emitNotificationEvent('Recovery', 'Password does not meet complexity requirements', <BulbSVG/>, theme._p_orange); return }
            if (newPassword !== confirmPassword) { emitNotificationEvent('Recovery', 'Passwords do not match', <BulbSVG/>, theme._p_orange); return }
            const emailNorm = email.trim().toLowerCase()
            const codeTrim = code.trim().toUpperCase()
            
            // For 'reset' context, send body in the format expected by handleUserPasswordReset
            try {
              setLoading(true)
              const REQ_URI = buildApiUrl('core', '/api/v1/core/access/recovery')
              const REQ_HDR = { headers: { context: 'reset' } }
              const REQ_BDY = {
                opts: { invalidateSessions },
                reset: { oldPassword: null },
                recovery: { email: emailNorm, code: codeTrim },
                resolve: { newPassword }
              }

              const res = await axios.post(REQ_URI, REQ_BDY, REQ_HDR)
              const isOk = res.status >= 200 && res.status < 300
              if (isOk) {
                emitNotificationEvent('Recovery', 'Password updated. Redirecting to login...', <GrinSVG/>, theme._p_green)
                setTimeout(() => navigate('/account-portal/'), 1000)
              } else {
                emitNotificationEvent('Recovery Error', 'Failed to reset password. Try again', <ErrorNotifySVG/>, theme._p_red)
              }
            } catch (err) {
              const message = err?.response?.data?.['PubSub Response']?.header?.message || 'Failed to reset password. Try again'
              emitNotificationEvent('Recovery Error', message, <ErrorNotifySVG/>, theme._p_red)
            } finally {
              setLoading(false)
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

      {/* Notifications emitted via emitNotificationEvent; no inline message display */}

    </Form>
  )
}
