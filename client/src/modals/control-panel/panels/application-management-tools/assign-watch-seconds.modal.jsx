// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

import Button from '../../../../components/core-components/button.component.jsx'
import { emitModalPopEvent, emitNotificationEvent } from '../../../../components/event-components/index.jsx'
import { SESSION_SOCKET } from '../../../../state_management/managers/SocketStateManager.js'
import ShieldSVG from '../../../../assets/svgs/shield-solid.svg?react'

const WATCH_QUALITY_KEYS = [
  '480p_60fps', '480p_120fps', '720p_60fps', '720p_120fps',
  '1080p_60fps', '1080p_120fps', '1440p_60fps', '1440p_120fps',
  '2160p_60fps', '2160p_120fps'
]

const Root = styled.div`
  padding: 15px;
  color: ${props => props.theme?.textino};
  max-width: 420px;
  box-sizing: border-box;
`

const FieldGrid = styled.div`
  display: grid;
  gap: 10px;
  margin: 12px 0;
  font-size: 13px;
`

const Label = styled.label`
  display: grid;
  gap: 4px;
`

const Select = styled.select`
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid ${props => props.theme.ashBay};
  background: ${props => props.theme.atmosphericBay};
  color: ${props => props.theme.textino};
  font-size: 13px;
`

const NumberInput = styled.input`
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid ${props => props.theme.ashBay};
  background: ${props => props.theme.atmosphericBay};
  color: ${props => props.theme.textino};
  font-size: 13px;
  width: 100%;
  box-sizing: border-box;
`

const ModeRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
`

const ModeOption = styled.label`
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
`

const BalancesReadout = styled.pre`
  margin: 8px 0 0;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid ${props => props.theme.ashBay};
  background: ${props => props.theme.deepSpaceBay};
  font-size: 11px;
  max-height: 120px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
`

const previewSeconds = (amountStr, unit) => {
  const n = parseInt(amountStr, 10)
  if (!Number.isInteger(n) || n < 0) return null
  if (unit === 'seconds') return n
  if (unit === 'minutes') return n * 60
  if (unit === 'hours') return n * 3600
  if (unit === 'days') return n * 24 * 3600
  return null
}

export default
function AssignWatchSecondsModal ({ _id, onApplied }) {
  const theme = useContext(ThemeContext)
  const [userDoc, setUserDoc] = useState(null)
  const [qualityKey, setQualityKey] = useState(WATCH_QUALITY_KEYS[0])
  const [amount, setAmount] = useState('0')
  const [unit, setUnit] = useState('hours')
  const [balanceMode, setBalanceMode] = useState('set')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const SES_REQ_BODY = {
      query: { _id },
      modes: { arrayFlatten: false }
    }
    SESSION_SOCKET?.emit('query#user', SES_REQ_BODY, doc => setUserDoc(doc))
  }, [_id])

  const balancesText = useMemo(() => {
    const ws = userDoc?.status?.balances?.watchSeconds
    if (!ws || typeof ws !== 'object') return 'Loading…'
    return WATCH_QUALITY_KEYS.map(k => `${k}: ${ws[k] ?? 0}`).join('\n')
  }, [userDoc])

  const preview = previewSeconds(amount, unit)

  const handleSubmit = () => {
    const n = parseInt(amount, 10)
    if (!Number.isInteger(n) || n < 0) {
      emitNotificationEvent('Error', 'Amount must be a non-negative whole number.', <ShieldSVG/>, theme._p_red)
      return
    }
    if (!WATCH_QUALITY_KEYS.includes(qualityKey)) {
      emitNotificationEvent('Error', 'Invalid quality key.', <ShieldSVG/>, theme._p_red)
      return
    }

    setSubmitting(true)
    const body = {
      _id,
      qualityKey,
      amount: n,
      unit,
      balanceMode
    }
    SESSION_SOCKET.emit('mod-panel-action#assign-watch-seconds', body, ({ success, message }) => {
      setSubmitting(false)
      if (success) {
        emitNotificationEvent('Done', message || 'Watch seconds updated.', <ShieldSVG/>, theme._p_green)
        onApplied && onApplied()
        emitModalPopEvent()
      } else {
        emitNotificationEvent('Error', message || 'Update failed.', <ShieldSVG/>, theme._p_red)
      }
    })
  }

  return (
    <Root theme={theme}>
      <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>Assign watch-seconds</h2>
      <div style={{ fontSize: 12, opacity: 0.75 }}>User id: {_id}</div>

      <div style={{ marginTop: 10, fontSize: 12, fontWeight: 600 }}>Current balances (seconds)</div>
      <BalancesReadout theme={theme}>{balancesText}</BalancesReadout>

      <FieldGrid>
        <Label>
          Quality tier
          <Select
            theme={theme}
            value={qualityKey}
            onChange={e => setQualityKey(e.target.value)}
          >
            {WATCH_QUALITY_KEYS.map(k => (
              <option key={k} value={k}>{k}</option>
            ))}
          </Select>
        </Label>

        <Label>
          Amount
          <NumberInput
            theme={theme}
            type="number"
            min={0}
            step={1}
            value={amount}
            onChange={e => setAmount(e.target.value)}
          />
        </Label>

        <Label>
          Unit
          <Select
            theme={theme}
            value={unit}
            onChange={e => setUnit(e.target.value)}
          >
            <option value="seconds">Seconds</option>
            <option value="minutes">Minutes</option>
            <option value="hours">Hours</option>
            <option value="days">Days (24h × amount)</option>
          </Select>
        </Label>

        <div>
          <div style={{ marginBottom: 6, fontWeight: 600 }}>Apply mode</div>
          <ModeRow>
            <ModeOption>
              <input
                type="radio"
                name="balanceMode"
                checked={balanceMode === 'set'}
                onChange={() => setBalanceMode('set')}
              />
              <span>Hard-set balance</span>
            </ModeOption>
            <ModeOption>
              <input
                type="radio"
                name="balanceMode"
                checked={balanceMode === 'accumulate'}
                onChange={() => setBalanceMode('accumulate')}
              />
              <span>Accumulate (add to existing)</span>
            </ModeOption>
          </ModeRow>
        </div>

        {preview !== null && (
          <div style={{ fontSize: 12, opacity: 0.85 }}>
            Delta applied: <strong>{preview}</strong> seconds (server recomputes)
          </div>
        )}
      </FieldGrid>

      <Button
        text={submitting ? 'Applying…' : 'Apply'}
        height="40px"
        width="100%"
        borderRadius="10px"
        backgroundColor={theme.atmosphericBay}
        borderColor={theme.atmosphericBay}
        onClick={() => { if (!submitting) handleSubmit() }}
      />
    </Root>
  )
}

AssignWatchSecondsModal.displayName = 'AssignWatchSecondsModal'
AssignWatchSecondsModal.propTypes = {
  _id: PropTypes.string.isRequired,
  onApplied: PropTypes.func
}
