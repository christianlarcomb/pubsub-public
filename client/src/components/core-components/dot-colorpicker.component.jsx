// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useState, useContext, useRef, useEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import Button from '../core-components/button.component.jsx'

import PaintRollerSVG from '../../assets/svgs/paint-roller.svg?react'
const CustomColorIcon = styled(PaintRollerSVG)`
  filter: drop-shadow(0px 2px 7px rgb(0, 0, 0));
`

const DotColorPickerContainer = styled.div`
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-rows: auto;
  grid-template-columns: 1fr 1fr 1fr 1fr 1fr 1fr;
  gap: 10px;
  place-items: center;
  margin: 10px 0;
  ${props => props.sx};
`

const ColorSelector = styled.div`
  height: 100%;
  width: 100%;

  position: relative;

  &:hover {
    cursor: pointer;
    filter: brightness(70%);
  }

  & > input {
    height: 100%;
    width: 100%;
    opacity: 0;

    position: absolute;

    left: 0;
    top: 0;

    z-index: 99;

    &:hover {
      cursor: pointer;
    }
  }
`

export default
function DotColorPicker (props) {
  const theme = useContext(ThemeContext)
  const colorWheelRef = useRef(null)
  const [colorSelected, setColorSelected] = useState(props?.initSelection)
  const [custColor, setCustColor] = useState(null)
  
  // monitoring color wheel
  useEffect(() => {
    const el = colorWheelRef.current

    if (!el) return

    const handleInput = e => {
      const selectedColor = e.target.value
      setCustColor(selectedColor) // store in React state
      setColorSelected(null)
      props.stateMirror([selectedColor])
    }

    el.addEventListener('input', handleInput)

    return () => { el.removeEventListener('input', handleInput) }
  }, [props])

  return (
    <DotColorPickerContainer
      sx={props.sx}
    >
      { props.colorTuples.map((colorTuple, i) => (
        <Button
          key={i}
          contents={<></>}
          onClick={() => {
            setColorSelected(i)
            setCustColor(null) // clear
            props.stateMirror(colorTuple)
          }}
          sx={{
            height: '55px',
            width: '55px',
            '& > button': {
              height: '100%',
              width: '100%',
              overflow: 'hidden',
              margin: 0,
              padding: 0,
              borderRadius: '0',
              background: `linear-gradient(0.32turn, ${colorTuple[0]}, ${colorTuple[1] ? colorTuple[1] : colorTuple[0]}) !important`,
              borderWidth: 2,
              borderStyle: 'solid',
              borderColor: colorSelected === i ? theme._p_green : theme.ashBay
            }
          }}
        />
      ))}
      { props?.colorWheelEnabled && (
        <Button
          contents={
            <ColorSelector theme={theme}>
              <input
                type='color'
                ref={colorWheelRef}
              />
              <div style={{
                height: '100%',
                width: '100%',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                position: 'absolute',
                zIndex: 9
              }}>
                <CustomColorIcon
                  style={{
                    fill: theme.textino + 'D0',
                    height: 21
                  }}
                />
              </div>
            </ColorSelector>
          }
          tooltipContents={'Color Selector'}
          sx={{
            height: '55px',
            width: '55px',
            '& > button': {
              height: '100%',
              width: '100%',
              overflow: 'hidden',
              margin: 0,
              padding: 0,
              borderRadius: '0',
              borderWidth: 2,
              borderStyle: 'solid',
              borderColor: custColor ? theme._p_green : theme.ashBay,
              backgroundColor: custColor
            }
          }}
        />
      )}
      
    </DotColorPickerContainer>
  )
}

DotColorPicker.displayName = 'Dot Color Picker'
DotColorPicker.propTypes = {
  stateMirror: PropTypes.func,
  initSelection: PropTypes.number,
  colorTuples: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.string)),
  displayFollowSystem: PropTypes.bool,
  colorWheelEnabled: PropTypes.bool,
  sx: PropTypes.object
}
DotColorPicker.defaultProps = {
  stateMirror: () => {},
  initSelection: 0,
  colorTuples: [['#18181d', '#3a3c55']],
  displayFollowSystem: false,
  colorWheelEnabled: true,
  sx: undefined
}
