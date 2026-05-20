// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import PropTypes from 'prop-types'

const ColorPickerContainer = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 10px 0;
  ${props => props.sx};
`

const InlineColorPickerShell = styled.div`
  width: min(300px, 100%);
  padding: 8px;
  border: 1px solid ${props => props.theme.textino + '28'};
  border-radius: 10px;
  background: ${props => props.theme.deepSpaceBay};
  box-sizing: border-box;
`

const ColorPlane = styled.div`
  position: relative;
  height: 138px;
  width: 100%;
  box-sizing: border-box;
  border: 1px solid ${props => props.theme.textino + '20'};
  border-radius: 6px;
  background:
    linear-gradient(to top, #000000, rgba(0, 0, 0, 0)),
    linear-gradient(to right, #ffffff, hsl(var(--picker-hue), 100%, 50%));
  background-clip: padding-box;
  background-origin: border-box;
  background-size: 100% 100%;
  cursor: crosshair;
  overflow: hidden;
  touch-action: none;
`

const PlaneThumb = styled.div`
  position: absolute;
  height: 13px;
  width: 13px;
  border: 2px solid #ffffff;
  border-radius: 999px;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.68), 0 2px 8px rgba(0, 0, 0, 0.32);
  transform: translate(-50%, -50%);
  pointer-events: none;
`

const PickerControlRow = styled.div`
  margin-top: 8px;
  display: grid;
  grid-template-columns: 28px 28px 1fr;
  align-items: center;
  gap: 8px;
`

const ColorSamplerButton = styled.button`
  height: 28px;
  width: 28px;
  padding: 0;
  border: none;
  border-radius: 100%;
  background: ${props => props.theme.atmosphericBay};
  color: ${props => props.theme.textino};
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: ${props => props.disabled ? 'not-allowed' : 'pointer'};
  opacity: ${props => props.disabled ? 0.45 : 1};

  svg {
    height: 15px;
    width: 15px;
    fill: currentColor;
  }
`

const ColorPreview = styled.div`
  height: 28px;
  width: 28px;
  border: 1px solid ${props => props.theme.textino + '28'};
  border-radius: 999px;
  background: var(--picker-color);
`

const HueInput = styled.input`
  appearance: none;
  -webkit-appearance: none;
  height: 12px;
  width: 100%;
  border-radius: 999px;
  background: linear-gradient(
    90deg,
    #ff0000 0%,
    #ffff00 17%,
    #00ff00 33%,
    #00ffff 50%,
    #0000ff 67%,
    #ff00ff 83%,
    #ff0000 100%
  );
  cursor: pointer;

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    height: 16px;
    width: 16px;
    border: 2px solid #ffffff;
    border-radius: 999px;
    background: var(--picker-color);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.64);
  }

  &::-moz-range-thumb {
    height: 16px;
    width: 16px;
    border: 2px solid #ffffff;
    border-radius: 999px;
    background: var(--picker-color);
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.64);
  }
`

const ValueInputRow = styled.div`
  margin-top: 8px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
`

const ValueModeSelect = styled.select`
  height: 30px;
  width: 58px;
  border: none;
  border-radius: 7px;
  background: ${props => props.theme.atmosphericBay};
  color: ${props => props.theme.textino};
  font-size: 11px;
  text-align: center;
  cursor: pointer;
`

const ValueInputs = styled.div`
  display: flex;
  gap: 6px;
  min-width: 0;
`

const ColorValueInputShell = styled.label`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  text-align: center;
  color: ${props => props.theme.textino};

  input {
    height: 30px;
    width: ${props => props.$wide ? '132px' : '48px'};
    box-sizing: border-box;
    border: none;
    border-radius: 7px;
    background: ${props => props.theme.atmosphericBay};
    color: ${props => props.theme.textino};
    text-align: center;
  }
`

const normalizeHexColor = (value, fallback = '#000000') => {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return `#${trimmed.slice(1).split('').map(char => char + char).join('')}`
  }
  return fallback
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const toHex = value => clamp(value, 0, 255).toString(16).padStart(2, '0')

const hexToRgb = hex => {
  const normalized = normalizeHexColor(hex)
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16)
  }
}

const rgbToHex = ({ r, g, b }) => `#${toHex(r)}${toHex(g)}${toHex(b)}`
const toOctalChannel = value => clamp(value, 0, 255).toString(8).padStart(3, '0')
const rgbToOctal = ({ r, g, b }) => `${toOctalChannel(r)} ${toOctalChannel(g)} ${toOctalChannel(b)}`

const octalToRgb = value => {
  const parts = String(value || '').trim().split(/\s+/)
  if (parts.length !== 3) return null

  const [r, g, b] = parts.map(part => parseInt(part, 8))
  if ([r, g, b].some(channel => Number.isNaN(channel))) return null
  return { r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255) }
}

const rgbToHsv = ({ r, g, b }) => {
  const red = r / 255
  const green = g / 255
  const blue = b / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min

  let hue = 0
  if (delta !== 0) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6)
    else if (max === green) hue = 60 * (((blue - red) / delta) + 2)
    else hue = 60 * (((red - green) / delta) + 4)
  }

  return {
    h: Math.round(hue < 0 ? hue + 360 : hue),
    s: max === 0 ? 0 : delta / max,
    v: max
  }
}

const hsvToRgb = ({ h, s, v }) => {
  const chroma = v * s
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1))
  const match = v - chroma
  let red = 0
  let green = 0
  let blue = 0

  if (h < 60) [red, green, blue] = [chroma, x, 0]
  else if (h < 120) [red, green, blue] = [x, chroma, 0]
  else if (h < 180) [red, green, blue] = [0, chroma, x]
  else if (h < 240) [red, green, blue] = [0, x, chroma]
  else if (h < 300) [red, green, blue] = [x, 0, chroma]
  else [red, green, blue] = [chroma, 0, x]

  return {
    r: Math.round((red + match) * 255),
    g: Math.round((green + match) * 255),
    b: Math.round((blue + match) * 255)
  }
}

const ColorSamplerIcon = () => (
  <svg
    aria-hidden='true'
    focusable='false'
    viewBox='0 0 24 24'
  >
    <path d='M16.72 3.22a2.75 2.75 0 0 1 3.89 3.89l-2.28 2.28.78.78a.75.75 0 0 1-1.06 1.06l-.25-.25-7.51 7.51a3.75 3.75 0 0 1-2.3 1.08l-3.13.3a.75.75 0 0 1-.82-.82l.3-3.13a3.75 3.75 0 0 1 1.08-2.3l7.51-7.51-.25-.25a.75.75 0 0 1 1.06-1.06l.78.78 2.2-2.2ZM6.48 14.77a2.25 2.25 0 0 0-.65 1.38l-.21 2.16 2.16-.21a2.25 2.25 0 0 0 1.38-.65l7.15-7.15-2.68-2.68-7.15 7.15Z'/>
  </svg>
)

const DEFAULT_COLOR = '#d6c5ec'

export default
function ColorPicker (props) {
  const initialColor = normalizeHexColor(DEFAULT_COLOR)
  const initialHsv = rgbToHsv(hexToRgb(initialColor))
  const [colorSelected, setColorSelected] = useState(initialColor)
  const [hsv, setHsv] = useState(initialHsv)
  const [valueMode, setValueMode] = useState('rgb')
  const [isSamplingColor, setIsSamplingColor] = useState(false)
  const planeRef = useRef(null)
  const planeThumbRef = useRef(null)
  const previewRef = useRef(null)
  const hueInputRef = useRef(null)
  const rgbInputRefs = useRef({})
  const textValueInputRef = useRef(null)
  const hsvRef = useRef(initialHsv)
  const frameRef = useRef(null)
  const pendingHsvRef = useRef(null)

  const syncPickerVisuals = (nextHsv, nextColor = rgbToHex(hsvToRgb(nextHsv))) => {
    const nextRgb = hexToRgb(nextColor)

    if (planeRef.current) {
      planeRef.current.style.setProperty('--picker-hue', nextHsv.h)
    }
    if (planeThumbRef.current) {
      planeThumbRef.current.style.left = `${nextHsv.s * 100}%`
      planeThumbRef.current.style.top = `${(1 - nextHsv.v) * 100}%`
    }
    if (previewRef.current) {
      previewRef.current.style.setProperty('--picker-color', nextColor)
    }
    if (hueInputRef.current) {
      hueInputRef.current.value = nextHsv.h
      hueInputRef.current.style.setProperty('--picker-color', nextColor)
    }

    Object.entries(nextRgb).forEach(([channel, value]) => {
      if (rgbInputRefs.current[channel]) rgbInputRefs.current[channel].value = value
    })

    if (textValueInputRef.current) {
      textValueInputRef.current.value = valueMode === 'oct' ? rgbToOctal(nextRgb) : nextColor
    }
  }

  const emitColor = nextColor => props.stateMirror([nextColor])

  const commitColor = (nextHsv, { mirror = true } = {}) => {
    const nextColor = rgbToHex(hsvToRgb(nextHsv))
    hsvRef.current = nextHsv
    syncPickerVisuals(nextHsv, nextColor)
    setHsv(nextHsv)
    setColorSelected(nextColor)
    if (mirror) emitColor(nextColor)
  }

  const scheduleColorCommit = nextHsv => {
    pendingHsvRef.current = nextHsv
    if (frameRef.current) return

    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null
      if (!pendingHsvRef.current) return
      const nextHsv = pendingHsvRef.current
      hsvRef.current = nextHsv
      syncPickerVisuals(nextHsv)
      pendingHsvRef.current = null
    })
  }

  const flushColorCommit = () => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    if (pendingHsvRef.current) {
      commitColor(pendingHsvRef.current, { mirror: false })
      pendingHsvRef.current = null
    }

    emitColor(rgbToHex(hsvToRgb(hsvRef.current)))
  }

  const finalizeHueCommit = () => {
    const nextColor = rgbToHex(hsvToRgb(hsvRef.current))
    setHsv(hsvRef.current)
    setColorSelected(nextColor)
    emitColor(nextColor)
  }

  const commitRgb = nextRgb => {
    const nextColor = rgbToHex(nextRgb)
    setColorSelected(nextColor)
    const nextHsv = rgbToHsv(hexToRgb(nextColor))
    hsvRef.current = nextHsv
    syncPickerVisuals(nextHsv, nextColor)
    setHsv(nextHsv)
    emitColor(nextColor)
  }

  const handleSampleColor = async () => {
    if (!window?.EyeDropper || isSamplingColor) return

    try {
      setIsSamplingColor(true)
      const eyeDropper = new window.EyeDropper()
      const result = await eyeDropper.open()
      const sampledColor = normalizeHexColor(result?.sRGBHex, colorSelected)
      commitRgb(hexToRgb(sampledColor))
    } catch (_) {
      // Canceling the eyedropper is expected; keep the current color.
    } finally {
      setIsSamplingColor(false)
    }
  }

  const setColorFromPlanePointer = (clientX, clientY) => {
    const plane = planeRef.current
    if (!plane) return
    const rect = plane.getBoundingClientRect()
    const saturation = clamp((clientX - rect.left) / rect.width, 0, 1)
    const value = 1 - clamp((clientY - rect.top) / rect.height, 0, 1)
    scheduleColorCommit({ ...hsvRef.current, s: saturation, v: value })
  }

  useEffect(() => {
    syncPickerVisuals(hsvRef.current, colorSelected)

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
    }
  }, [])

  const rgb = hexToRgb(colorSelected)
  const handleTextValueCommit = value => {
    if (valueMode === 'hex') {
      const nextColor = normalizeHexColor(value, colorSelected)
      commitRgb(hexToRgb(nextColor))
      return
    }

    if (valueMode === 'oct') {
      const nextRgb = octalToRgb(value)
      if (nextRgb) commitRgb(nextRgb)
    }
  }

  return (
    <ColorPickerContainer sx={props.sx}>
      <InlineColorPickerShell>
        <ColorPlane
          ref={planeRef}
          style={{ '--picker-hue': hsv.h }}
          onPointerDown={event => {
            event.preventDefault()
            event.currentTarget.setPointerCapture?.(event.pointerId)
            setColorFromPlanePointer(event.clientX, event.clientY)
          }}
          onPointerMove={event => {
            if (event.buttons !== 1) return
            setColorFromPlanePointer(event.clientX, event.clientY)
          }}
          onPointerUp={event => {
            flushColorCommit()
            event.currentTarget.releasePointerCapture?.(event.pointerId)
          }}
          onPointerCancel={flushColorCommit}
        >
          <PlaneThumb
            ref={planeThumbRef}
            style={{
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`
            }}
          />
        </ColorPlane>

        <PickerControlRow>
          <ColorSamplerButton
            type='button'
            disabled={!window?.EyeDropper || isSamplingColor}
            onClick={handleSampleColor}
            title={window?.EyeDropper ? 'Sample color from screen' : 'Color sampling is not supported in this browser'}
          >
            <ColorSamplerIcon/>
          </ColorSamplerButton>
          <ColorPreview ref={previewRef} style={{ '--picker-color': colorSelected }}/>
          <HueInput
            ref={hueInputRef}
            type='range'
            min={0}
            max={360}
            defaultValue={hsv.h}
            style={{ '--picker-color': colorSelected }}
            onChange={event => {
              const nextHsv = { ...hsvRef.current, h: Number(event.target.value) }
              hsvRef.current = nextHsv
              syncPickerVisuals(nextHsv)
            }}
            onPointerUp={finalizeHueCommit}
            onBlur={finalizeHueCommit}
            aria-label='Hue'
          />
        </PickerControlRow>

        <ValueInputRow>
          <ValueInputs>
            {valueMode === 'rgb' && ['r', 'g', 'b'].map(channel => (
              <ColorValueInputShell key={channel}>
                <input
                  ref={node => { rgbInputRefs.current[channel] = node }}
                  type='number'
                  min={0}
                  max={255}
                  defaultValue={rgb[channel]}
                  onChange={event => commitRgb({
                    ...rgb,
                    [channel]: clamp(Number(event.target.value) || 0, 0, 255)
                  })}
                />
                <span>{channel.toUpperCase()}</span>
              </ColorValueInputShell>
            ))}

            {valueMode === 'hex' && (
              <ColorValueInputShell $wide>
                <input
                  ref={textValueInputRef}
                  type='text'
                  defaultValue={colorSelected}
                  onChange={event => handleTextValueCommit(event.target.value)}
                />
                <span>HEX</span>
              </ColorValueInputShell>
            )}

            {valueMode === 'oct' && (
              <ColorValueInputShell $wide>
                <input
                  ref={textValueInputRef}
                  type='text'
                  defaultValue={rgbToOctal(rgb)}
                  onChange={event => handleTextValueCommit(event.target.value)}
                />
                <span>OCT</span>
              </ColorValueInputShell>
            )}
          </ValueInputs>

          <ValueModeSelect value={valueMode} onChange={event => setValueMode(event.target.value)}>
            <option value='rgb'>RGB</option>
            <option value='hex'>HEX</option>
            <option value='oct'>OCT</option>
          </ValueModeSelect>
        </ValueInputRow>
      </InlineColorPickerShell>
    </ColorPickerContainer>
  )
}

ColorPicker.displayName = 'Color Picker'
ColorPicker.propTypes = {
  stateMirror: PropTypes.func,
  initSelection: PropTypes.number,
  displayFollowSystem: PropTypes.bool,
  colorWheelEnabled: PropTypes.bool,
  sx: PropTypes.object
}
ColorPicker.defaultProps = {
  stateMirror: () => {},
  initSelection: 0,
  displayFollowSystem: false,
  colorWheelEnabled: true,
  sx: undefined
}
