// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Slider (log-scale)
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useEffect, useState, useContext, useMemo } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

const SliderContainer = styled.div`
  display: flex;
  align-items: center;

  gap: 10px;

  padding: 5px;
  
  & > input {
    flex:          6;
    width:         100%;
    height:        8px;
    border-radius: 999px;
    background:    #212121;

    -webkit-appearance: none;
    
    margin:  10px 0;
    padding: 0;
    
    /* Track */
    &::-webkit-slider-runnable-track { }
    &::-moz-range-track { }
    &::-ms-track { }
    
    /* Thumb */
    &::-webkit-slider-thumb {
      margin:             0;
      width:              8px;
      height:             24px;
      border-radius:      999px;
      background-color:   white;
      cursor:             ew-resize;
      opacity:            ${props => props.enabled ? 1 : 0};
      -webkit-transition: .1s;
      transition:         opacity .1s;
      -webkit-appearance: none;
      appearance:         none;
    }
    &::-moz-range-thumb { }
    &::-ms-thumb { }
  }

  & > div {
    font-size: 14px;
    color: ${props => props.theme.textino + '50'};
  }
`

const SlideLabel = styled.div`
  font-size: 12px; 
  font-weight: 500;
  opacity: 0.5;
`

export default function Slider ({
  onSlide = () => {},
  label = undefined,
  valuePrefix = '',
  valuePostfix = '',
  enabled = true,
  min = 2,
  max = 1000000,
  steps = 1000,        // number of slider notches (linear index)
  defaultValue,        // optional: start the knob near a specific number
  minLabel = '',
  maxLabel = '',
  sx = {}
}) {
  const theme = useContext(ThemeContext)

  // guardrails
  const safeMin = useMemo(() => (min >= 0 ? min : 0), [min])
  const safeMax = useMemo(() => (max > safeMin ? max : safeMin + 1), [max, safeMin])
  const safeSteps = Math.max(2, Math.floor(steps))

  // helpers
  const toLog = i => {
    const t = i / safeSteps
    const ratio = (safeMax + 1) / (safeMin + 1)
    const val = (safeMin + 1) * Math.pow(ratio, t) - 1
    return Math.max(0, val)
  }

  const fromLog = v => {
    const clamped = Math.min(Math.max(v, safeMin), safeMax)
    const linear = Math.log((clamped + 1) / (safeMin + 1)) / Math.log((safeMax + 1) / (safeMin + 1))
    return Math.round(linear * safeSteps)
  }

  // initial index (defaults to far left == ~min)
  const [idx, setIdx] = useState(() =>
    typeof defaultValue === 'number' ? fromLog(defaultValue) : 0
  )

  // current numeric value (rounded to int for stability)
  const currentValue = Math.round(toLog(idx))

  useEffect(() => {
    if (enabled) onSlide(currentValue)
  }, [idx, enabled])

  // if min/max/steps change at runtime, keep the same *numeric* value if possible
  useEffect(() => {
    setIdx(fromLog(currentValue))
  }, [safeMin, safeMax, safeSteps])

  return (<div style={sx}>
    { label && <SlideLabel>{label}: {valuePrefix}{Number(currentValue).toLocaleString()}{valuePostfix}</SlideLabel> }
    <SliderContainer enabled={enabled} theme={theme}>
      <div>{minLabel}</div>
      <input
        type='range'
        min={0}
        max={safeSteps}
        step={1}
        value={idx}
        onChange={e => setIdx(Number(e.target.value))}
        disabled={!enabled}
      />
      <div>{maxLabel}</div>
    </SliderContainer>
  </div>)
}

Slider.displayName = 'Slider'
Slider.propTypes = {
  valuePrefix: PropTypes.string,
  valuePostfix: PropTypes.string,
  enabled: PropTypes.bool,
  label: PropTypes.string,
  onSlide: PropTypes.func,
  minLabel: PropTypes.string,
  maxLabel: PropTypes.string,
  min: PropTypes.number,
  max: PropTypes.number,
  steps: PropTypes.number,
  defaultValue: PropTypes.number,
  sx: PropTypes.object
}

Slider.defaultProps = {
  onSlide: () => {},
  label: undefined,
  enabled: true,
  min: 2,
  max: 1000000,
  steps: 1000,
  minLabel: 'min',
  maxLabel: 'max',
  sx: {}
}