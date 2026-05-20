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
  max-width: calc(100vw - 32px);
  box-sizing: border-box;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
`

const Header = styled.div`
  padding: 20px;
  text-align: center;
`

const Body = styled.div`
  display: grid;
  gap: 20px;
  max-height: 60vh;
  overflow: auto;
  padding: 0 20px 20px 20px;
  font-size: 16px;
`

const SetupContent = styled.div`
  display: grid;
  gap: 10px;
`

const SetupGrid = styled.div`
  display: grid;
  grid-template-columns: auto 1px 1fr;
  gap: 8px;
  align-items: center;
  justify-items: stretch;

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
    justify-items: center;
  }
`

const QrPanel = styled.div`
  display: grid;
  justify-items: center;
`

const QrFrame = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 175px;
  width: 175px;
  padding: 10px;
  border: 1px solid ${props => props.theme.ashBay};
  background: #fff;
  box-sizing: border-box;
`

const QrUnavailable = styled.div`
  display: grid;
  place-items: center;
  height: 175px;
  width: 175px;
  margin: 0 auto;
  border: 1px solid ${props => props.theme.ashBay};
  background: ${props => props.theme.atmosphericBay};
  font-size: 12px;
  opacity: 0.6;
`

const HelperText = styled.div`
  padding-top: 6px;
  font-size: 12px;
  opacity: 0.5;
`

const Separator = styled.div`
  height: 120px;
  width: 1px;
  margin: 0 10px;
  background-color: ${props => `${props.theme.ashBay}40`};

  @media (max-width: 560px) {
    display: none;
  }
`

const SecretPanel = styled.div`
  padding: 0 15px 0 25px;

  @media (max-width: 560px) {
    width: 100%;
    padding: 0;
  }
`

const SecretRow = styled.div`
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 4px;
`

const SecretValue = styled.div`
  margin: 0 0 auto 0;
  border-width: 0 0 1px 0;
  border-color: ${props => props.theme.ashBay};
  border-style: solid;
  font-size: 16px;
  line-height: 31px;
  word-break: break-all;
`

const CopyIcon = styled(CopySVG)`
  height: 16px;
  fill: ${props => props.theme.textino};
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
      } catch (_err) {
        emitNotificationEvent('Two-Factor Authentication (2FA)', 'Authenticator enabled, but account data refresh failed.', <AlertNotifySVG />, theme._p_orange)
      }
      
      emitModalPopEvent()
    }
    else { emitModalPopEvent() }
  }

  return (
    <Wrap>
      <Header>Enable Authenticator App</Header>
      <Body>
        <SetupContent>
          
          {/* QR Code + Information */}
          <SetupGrid>
            {/* QR Code */}
            <QrPanel>
              {otpauthUrl ? (
                <QrFrame theme={theme}>
                  <QRCodeCanvas
                    value={otpauthUrl}
                    size={155}
                    bgColor={'#ffffff'}
                    fgColor={'#000000'}
                    level={'L'}
                    includeMargin={false}
                  />
                </QrFrame>
              ) : (
                <QrUnavailable theme={theme}>
                  {loading ? 'Preparing…' : 'QR unavailable'}
                </QrUnavailable>
              )}
              <HelperText>
                Scan this QR with your authenticator app
              </HelperText>
            </QrPanel>

            {/* Separator */}
            <Separator theme={theme} />

            {/* Text */}
            <SecretPanel>
              <SecretRow>
                <SecretValue theme={theme}>
                  {otpauthUrl ? new URL(otpauthUrl).searchParams.get('secret') : 'Loading...'}
                </SecretValue>
                <Button
                  tooltipContents={'Copy to clipboard'}
                  contents={<CopyIcon theme={theme} />}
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
              </SecretRow>
              <HelperText>
                Alternatively, copy this into your app:
              </HelperText>
            </SecretPanel>
          </SetupGrid>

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
                height: '50px !important' 
              }
            }}
          />
          <Button text={loading ? 'Verifying…' : 'Confirm'} onClick={handleConfirm} sx={{ '& > button': { height: 48, width: '160px' } }} />
        </SetupContent>
      </Body>
    </Wrap>
  )
}


