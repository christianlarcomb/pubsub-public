// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

import Button from '../../../../components/core-components/button.component.jsx'
import { emitModalPopEvent, emitNotificationEvent } from '../../../../components/event-components/index.jsx'
import { SESSION_SOCKET } from '../../../../state_management/managers/SocketStateManager.js'
import ShieldSVG from '../../../../assets/svgs/shield-solid.svg?react'

const Root = styled.div`
  padding: 15px;
  color: ${props => props.theme?.textino};
  max-width: 380px;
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

export default
function AssignAccessLevelModal ({ _id, onApplied }) {
  const theme = useContext(ThemeContext)
  const [accessLevel, setAccessLevel] = useState('0')
  const [watchSecondsMode, setWatchSecondsMode] = useState('append')
  const [durationUnit, setDurationUnit] = useState('day')
  const [amount, setAmount] = useState('1')
  const [submitting, setSubmitting] = useState(false)

  const buildAccessDuration = () => {
    if (durationUnit === 'infinite') {
      return { unit: 'infinite' }
    }
    const n = parseInt(amount, 10)
    if (!Number.isFinite(n) || n < 1) {
      return null
    }
    return { unit: durationUnit, amount: n }
  }

  const handleSubmit = () => {
    const accessDuration = buildAccessDuration()
    if (!accessDuration) {
      emitNotificationEvent('Error', 'Enter a positive whole number for the duration.', <ShieldSVG/>, theme._p_red)
      return
    }
    const accessLevelNum = parseInt(accessLevel, 10)
    if (!Number.isInteger(accessLevelNum) || accessLevelNum < -1 || accessLevelNum > 5) {
      emitNotificationEvent('Error', 'Invalid access level.', <ShieldSVG/>, theme._p_red)
      return
    }

    setSubmitting(true)
    const body = {
      _id,
      accessLevel: accessLevelNum,
      watchSecondsMode,
      accessDuration
    }
    SESSION_SOCKET.emit('mod-panel-action#assign-access-level', body, ({ success, message }) => {
      setSubmitting(false)
      if (success) {
        emitNotificationEvent('Done', message || 'Access updated.', <ShieldSVG/>, theme._p_green)
        onApplied && onApplied()
        emitModalPopEvent()
      } else {
        emitNotificationEvent('Error', message || 'Update failed.', <ShieldSVG/>, theme._p_red)
      }
    })
  }

  return (
    <Root theme={theme}>
      <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>Assign access level</h2>
      <div style={{ fontSize: 12, opacity: 0.75 }}>User id: {_id}</div>

      <FieldGrid>
        <Label>
          Access tier
          <Select
            theme={theme}
            value={accessLevel}
            onChange={e => setAccessLevel(e.target.value)}
          >
            <option value="-1">Guest (-1)</option>
            <option value="0">Tier 1 (0)</option>
            <option value="1">Tier 2 (1)</option>
            <option value="2">Tier 3 (2)</option>
            <option value="3">Tier 4 (3)</option>
            <option value="4">Tier 5 (4)</option>
            <option value="5">Tier 6 (5)</option>
          </Select>
        </Label>

        <Label>
          Watch seconds (per quality bucket)
          <Select
            theme={theme}
            value={watchSecondsMode}
            onChange={e => setWatchSecondsMode(e.target.value)}
          >
            <option value="omit">Do not change watch seconds</option>
            <option value="append">Append this tier&apos;s seconds (add to existing)</option>
            <option value="hard_set">Hard-set to this tier&apos;s allotment (reset)</option>
          </Select>
        </Label>

        <Label>
          Access length
          <Select
            theme={theme}
            value={durationUnit}
            onChange={e => setDurationUnit(e.target.value)}
          >
            <option value="day">Day(s)</option>
            <option value="week">Week(s)</option>
            <option value="month">Month(s)</option>
            <option value="year">Year(s)</option>
            <option value="infinite">Infinite</option>
          </Select>
        </Label>

        {durationUnit !== 'infinite' && (
          <Label>
            Amount
            <NumberInput
              theme={theme}
              type="number"
              min={1}
              step={1}
              value={amount}
              onChange={e => setAmount(e.target.value)}
            />
          </Label>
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

AssignAccessLevelModal.displayName = 'AssignAccessLevelModal'
AssignAccessLevelModal.propTypes = {
  _id: PropTypes.string.isRequired,
  onApplied: PropTypes.func
}
