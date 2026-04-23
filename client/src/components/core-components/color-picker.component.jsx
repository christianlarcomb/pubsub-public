// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import PropTypes from 'prop-types'

const DotColorPickerContainer = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 0;
  ${props => props.sx};
`

const SliderShell = styled.div`
  height: 35px;
  width: min(300px, 100%);
  position: relative;
  border-radius: 8px;
  overflow: visible;
  /* border: 1px solid ${props => props.theme.ashBay}; */
  cursor: crosshair;
  background:
    linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.82) 100%),
    linear-gradient(
      90deg,
      #ff0000 0%,
      #ffff00 17%,
      #00ff00 33%,
      #00ffff 50%,
      #0000ff 67%,
      #ff00ff 83%,
      #ff0000 100%
    );
`

const PickerThumb = styled.div`
  position: absolute;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid #ffffff;
  background: ${props => props.$fill || 'rgba(0, 0, 0, 0.58)'};
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.42);
  transform: translate(-50%, -50%);
  pointer-events: none;
`

const SwatchGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
`

const SwatchButton = styled.button`
  height: 55px;
  width: 100%;
  margin: 0;
  padding: 0;
  border-radius: 0;
  border-width: 2px;
  border-style: solid;
  border-color: ${props => props.$active ? props.theme._p_green : props.theme.ashBay};
  background: ${props => props.$bg};
  cursor: pointer;
`

export default
function ColorPicker (props) {
  const [colorSelected, setColorSelected] = useState(props?.initSelection)
  const [hue, setHue] = useState(270)
  const [brightness, setBrightness] = useState(1)
  const [isDragging, setIsDragging] = useState(false)
  const sliderRef = useRef(null)

  const toHex = n => n.toString(16).padStart(2, '0')
  const hsvToHex = (h, s = 0.88, v = 1) => {
    const c = v * s
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
    const m = v - c
    let r = 0; let g = 0; let b = 0

    if (h < 60) [r, g, b] = [c, x, 0]
    else if (h < 120) [r, g, b] = [x, c, 0]
    else if (h < 180) [r, g, b] = [0, c, x]
    else if (h < 240) [r, g, b] = [0, x, c]
    else if (h < 300) [r, g, b] = [x, 0, c]
    else [r, g, b] = [c, 0, x]

    const rr = Math.round((r + m) * 255)
    const gg = Math.round((g + m) * 255)
    const bb = Math.round((b + m) * 255)
    return `#${toHex(rr)}${toHex(gg)}${toHex(bb)}`
  }

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
  const selectedHex = hsvToHex(hue, 0.88, brightness)

  const setColorFromPointer = (clientX, clientY) => {
    const slider = sliderRef.current
    if (!slider) return
    const rect = slider.getBoundingClientRect()

    const xRatio = clamp((clientX - rect.left) / rect.width, 0, 1)
    const yRatio = clamp((clientY - rect.top) / rect.height, 0, 1)
    const nextHue = Math.round(xRatio * 360)
    const nextBrightness = Number((1 - yRatio).toFixed(3))

    setHue(nextHue)
    setBrightness(nextBrightness)
    setColorSelected(null)
    props.stateMirror([hsvToHex(nextHue, 0.88, nextBrightness)])
  }

  useEffect(() => {
    if (!isDragging) return
    const onPointerMove = e => setColorFromPointer(e.clientX, e.clientY)
    const onPointerUp = () => setIsDragging(false)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [isDragging])

  return (
    <DotColorPickerContainer
      sx={props.sx}
    >
      {props?.colorWheelEnabled
        ? (
          <SliderShell
            ref={sliderRef}
            onPointerDown={e => {
              e.preventDefault()
              setIsDragging(true)
              setColorFromPointer(e.clientX, e.clientY)
            }}
            aria-label='Color selector'
            role='slider'
          >
            <PickerThumb
              $fill={selectedHex}
              style={{
                left: `${(hue / 360) * 100}%`,
                top: `${(1 - brightness) * 100}%`
              }}
            />
          </SliderShell>
        )
        : (
          <SwatchGrid>
            {props.colorTuples.map((colorTuple, i) => (
              <SwatchButton
                key={i}
                type='button'
                $active={colorSelected === i}
                $bg={`linear-gradient(0.32turn, ${colorTuple[0]}, ${colorTuple[1] ? colorTuple[1] : colorTuple[0]})`}
                onClick={() => {
                  setColorSelected(i)
                  props.stateMirror(colorTuple)
                }}
              />
            ))}
          </SwatchGrid>
        )}
    </DotColorPickerContainer>
  )
}

ColorPicker.displayName = 'Color Picker'
ColorPicker.propTypes = {
  stateMirror: PropTypes.func,
  initSelection: PropTypes.number,
  colorTuples: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.string)),
  displayFollowSystem: PropTypes.bool,
  colorWheelEnabled: PropTypes.bool,
  sx: PropTypes.object
}
ColorPicker.defaultProps = {
  stateMirror: () => {},
  initSelection: 0,
  colorTuples: [['#18181d', '#3a3c55']],
  displayFollowSystem: false,
  colorWheelEnabled: true,
  sx: undefined
}
