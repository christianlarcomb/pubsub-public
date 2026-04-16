// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState, useEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import axios from 'axios'
import { QRCodeCanvas } from 'qrcode.react'
import Button from '../../../../components/core-components/button.component.jsx'
import Field from '../../../../components/core-components/field.component.jsx'
import { emitModalPopEvent, emitNotificationEvent } from '../../../../components/event-components/index.jsx'
import { getCookie } from '../../../../scripts/authCookies.js'
import CopySVG from '../../../../assets/svgs/copy-alt.svg?react'
import AlertNotifySVG from '../../../../assets/svgs/alert.notify.svg?react'
import ErrorNotifySVG from '../../../../assets/svgs/error.notify.svg?react'
import SuccessNotifySVG from '../../../../assets/svgs/success.notify.svg?react'
import { fetchSelfUserData, updateInternalReduxStates } from '../../../../state_management/watchdogs/UserReduxStateWatchdog.js'
import useUserReduxState from '../../../../state_management/hooks/useUserReduxState.js'
import usePreferencesReduxState from '../../../../state_management/hooks/usePreferencesReduxState.js'
import { buildApiUrl } from '../../../../scripts/buildServiceUrl.js'

const Wrap = styled.div`
  min-height: 200px;
  width: 520px;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
  & > div:nth-child(1) { padding: 20px; text-align: center; }
  & > div:nth-child(2) { font-size: 16px; padding: 0 20px 20px 20px; max-height: 60vh; overflow: auto; display: grid; gap: 20px; }
`

export default function Enable2FATotpModal() {
  const theme = useContext(ThemeContext)
  const [loading, setLoading] = useState(false)
  const [otpauthUrl, setOtpauthUrl] = useState('')
  const [code, setCode] = useState('')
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
      const message = err?.response?.data?.['PubSub Response']?.header?.message || 'Failed to start. Try again later.'
      emitNotificationEvent('Two-Factor Authentication (2FA)', message, <ErrorNotifySVG />, theme._p_red)
    }
    finally { setLoading(false) }
  }

  const handleStart = async () => {
    const data = await api({ path: '/api/v1/core/2fa/enroll', context: 'enroll', data: { method: 'totp' } })
    const url = data?.['PubSub Response']?.payload?.otpauthUrl
    if (url) { setOtpauthUrl(url); emitNotificationEvent('Two-Factor Authentication (2FA)', 'Scan the code with your app', <AlertNotifySVG />, theme._p_orange) }
    else { emitModalPopEvent() }
  }

  useEffect(() => { handleStart() }, [])

  const handleConfirm = async () => {
    const codeTrim = (code || '').trim()
    if (codeTrim.length < 6) return emitNotificationEvent('Two-Factor Authentication (2FA)', 'Enter the 6-digit code', <AlertNotifySVG />, theme._p_orange)
    const data = await api({ path: '/api/v1/core/2fa/enroll', context: 'confirm', data: { method: 'totp', code: codeTrim } })
    const ok = data?.['PubSub Response']?.header?.status === 'Success'
    if (ok) {
      emitNotificationEvent('Two-Factor Authentication (2FA)', 'Authenticator enabled.', <SuccessNotifySVG />, theme._p_green)
      
      // Refresh user data to update 2FA status
      try {
        const updatedData = await fetchSelfUserData()
        if (!updatedData) throw new Error('Updated user data unavailable after TOTP enable')
        await updateInternalReduxStates({
          data: updatedData,
          cancelled: false,
          setUserState: setUserState,
          setUserPref: setPreferencesState
        })
      } catch (err) {
        console.error('Failed to refresh user data after 2FA enrollment:', err)
      }
      
      emitModalPopEvent()
    }
    else { emitModalPopEvent() }
  }

  return (
    <Wrap>
      <div>Enable Authenticator App</div>
      <div>
        <div style={{ display: 'grid', gap: 10 }}>
          
          {/* QR Code + Information */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1px 1fr',
            gap: 8,
            alignItems: 'center',
            justifyItems: 'space-between'
          }}>
            {/* QR Code */}
            <div>
              {otpauthUrl ? (
                <div style={{ background: '#fff', padding: 10, border: `1px solid ${theme.ashBay}`, width: 175, height: 175, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <QRCodeCanvas
                    value={otpauthUrl}
                    size={155}
                    bgColor={"#ffffff"}
                    fgColor={"#000000"}
                    level={"L"}
                    includeMargin={false}
                  />
                </div>
              ) : (
                <div style={{
                  margin: '0 auto',
                  height: 175,
                  width: 175,
                  display: 'grid',
                  placeItems: 'center',
                  background: theme.atmosphericBay,
                  border: `1px solid ${theme.ashBay}`,
                  fontSize: 12,
                  opacity: 0.6
                }}>
                  {loading ? 'Preparing…' : 'QR unavailable'}
                </div>
              )}
              <div style={{
                paddingTop: 6,
                fontSize: 12,
                opacity: 0.5
              }}>
                Scan this QR with your authenticator app
              </div>
            </div>

            {/* Separator */}
            <div style={{
              height: 120,
              width: 1,
              margin: '0 10px',
              backgroundColor: theme.ashBay+'40'
            }} />

            {/* Text */}
            <div style={{
              padding: '0 15px 0 25px'
            }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto',
                alignItems: 'center',
                gap: 4
              }}>
                <div style={{
                  fontSize: 16,
                  wordBreak: 'break-all',
                  borderWidth: '0 0 1px 0',
                  borderColor: theme.ashBay,
                  borderStyle: 'solid',
                  margin: '0 0 auto 0',
                  lineHeight: '31px'
                }}>
                  {otpauthUrl ? new URL(otpauthUrl).searchParams.get('secret') : 'Loading...'}
                </div>
                <Button
                  tooltipContents={'Copy to clipboard'}
                  contents={<CopySVG style={{ height: 16, fill: theme.textino }} />}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(new URL(otpauthUrl).searchParams.get('secret') || '')
                      emitNotificationEvent('Two-Factor Authentication (2FA)', 'Copied to clipboard', <SuccessNotifySVG />, theme._p_green)
                    } catch (_err) {
                      emitNotificationEvent('Two-Factor Authentication (2FA)', 'Failed to copy', <ErrorNotifySVG />, theme._p_red)
                    }
                  }}
                  sx={{
                    margin: 0,
                    '& > button': {
                      margin: 0,
                      height: 32,
                      width: 32,
                      borderRadius: 0,
                      backgroundColor: theme.liteSpaceBay,
                      borderColor: theme._p_blue,
                      borderWidth: '0 0 1px 0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 0
                    }
                  }}
                />
              </div>
              <div style={{
                fontSize: 12,
                opacity: 0.5,
                paddingTop: 6
              }}>
                Alternatively, copy this into your app:
              </div>
            </div>
          </div>

          {/* Code Input */}
          <Field
            maxCharCount={6}
            initText={'000000'}
            title={'Enter 6-digit code'}
            stateMirror={setCode}
            sx={{
              '& > div > div:nth-child(2)': { 
                backgroundColor: `${theme.atmosphericBay} !important`, 
                borderColor: `${theme.ashBay} !important`, 
                borderRadius: '0px !important', 
                height: '50px !important' 
              }
            }}
          />
          <Button text={loading ? 'Verifying…' : 'Confirm'} onClick={handleConfirm} sx={{ '& > button': { height: 48, width: '160px', borderRadius: '0 !important', backgroundColor: `${theme.atmosphericBay} !important`, borderStyle: 'none' } }} />
        </div>
      </div>
    </Wrap>
  )
}


