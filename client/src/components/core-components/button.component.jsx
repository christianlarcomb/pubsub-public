// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Button
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useState, useContext, useRef, useEffect } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate } from 'react-router-dom'
import PropTypes from 'prop-types'
import { usePopper } from 'react-popper'
import { Tooltip } from '@mui/material'
import { Portal } from 'react-portal'
import Foco from 'react-foco'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState'
import useMobileViewport from '../../state_management/hooks/useMobileViewport.js'

const clampColorChannel = value => Math.max(0, Math.min(255, Math.round(value)))

const parseHexColor = color => {
  if (typeof color !== 'string') return null
  const sanitized = color.trim().replace('#', '')
  if (![3, 4, 6, 8].includes(sanitized.length)) return null

  const expanded = sanitized.length <= 4
    ? sanitized.split('').map(char => char + char).join('')
    : sanitized

  const hasAlpha = expanded.length === 8
  const r = parseInt(expanded.slice(0, 2), 16)
  const g = parseInt(expanded.slice(2, 4), 16)
  const b = parseInt(expanded.slice(4, 6), 16)
  const a = hasAlpha ? parseInt(expanded.slice(6, 8), 16) / 255 : 1

  if ([r, g, b].some(Number.isNaN) || Number.isNaN(a)) return null
  return { r, g, b, a }
}

const parseRgbColor = color => {
  if (typeof color !== 'string') return null
  const match = color.trim().match(/^rgba?\(([^)]+)\)$/i)
  if (!match) return null

  const parts = match[1].split(',').map(part => part.trim())
  if (parts.length < 3) return null

  const r = Number(parts[0])
  const g = Number(parts[1])
  const b = Number(parts[2])
  const a = parts[3] === undefined ? 1 : Number(parts[3])

  if ([r, g, b, a].some(Number.isNaN)) return null
  return { r, g, b, a }
}

const darkenColor = (color, intensity) => {
  const parsed = parseHexColor(color) || parseRgbColor(color)
  if (!parsed) return color

  const factor = Math.max(0, 1 - intensity)
  const r = clampColorChannel(parsed.r * factor)
  const g = clampColorChannel(parsed.g * factor)
  const b = clampColorChannel(parsed.b * factor)

  if (parsed.a < 1) {
    return `rgba(${r}, ${g}, ${b}, ${parsed.a})`
  }

  return `rgb(${r}, ${g}, ${b})`
}

const ButtonContainer = styled.div`
  position: ${props => props.position};
  display: flex;
  height: ${props => (props.autoHeight ? '100%' : undefined)};

  & > button {
    position: relative;

    display: flex;
    justify-content: center;
    align-items: center;

    flex-grow: ${props => props.flexGrow};

    width: ${props => props.width};
    min-width: ${props => props.minWidth}px;
    max-width: ${props => props.maxWidth}px;

    height: ${props => props.height};
    min-height: ${props => props.minHeight}px;
    max-height: ${props => props.maxHeight}px;

    /* Default border behavior (solid, etc.) */
    border-style: ${props => (props.borderStyle === 'bracket' ? 'none' : props.borderStyle)};
    border-width: ${props => props.borderWidth}px;
    border-color: ${props => props.borderColor};

    background-color: ${props => props.backgroundColor};
    border-radius: ${props => props.borderRadius};
    color: ${props => props.color};

    margin: ${props => props.margin};
    padding: ${props => props.padding};

    font-size: ${props => props.fontSize}px;
    transition: background-color 0.16s ease;

    /* Prevent Text Selection */
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    -khtml-user-select: none;
    -moz-user-select: none;
    -ms-user-select: none;
    user-select: none;

    /* Hover / Active */
    &:hover {
      cursor: ${props => props.disabled ? 'not-allowed' : 'pointer'};
      background-color: ${props => props.disabled ? props.backgroundColor : (props.hoverColor || props.backgroundColor)};
    }
    &:active { background-color: ${props => props.disabled ? props.backgroundColor : (props.activeColor || props.backgroundColor)}; }

    &:disabled {
      cursor: not-allowed;
    }

    /* RAINBOW-GLOW EFFECT (kept from your original) */
    ${props => {
    if (props.effect === 'rainbow-glow') {
      return `
        &:before {
          content: '';
          background: linear-gradient(
            45deg,
            #fff, #3b3b3b, #c9c9c9, #a5a5a5, #292929,
            #616161, #e5e5e5, #fff, #292929, #858585
          );
          position: absolute;
          top: -2px;
          left: -2px;
          background-size: 400%;
          z-index: -1;
          filter: blur(5px);
          width: calc(100% + 6px);
          height: calc(100% + 6px);
          animation: glowing 50s linear infinite;
          opacity: 0;
          transition: opacity .3s ease-in-out;
          border-radius: ${props.borderRadius};
        }
        &:active { color: #fff; }
        &:hover:before { opacity: 1; }
        &:after {
          z-index: -1;
          content: '';
          position: absolute;
          margin: 1px;
          width: calc(100% - 2px);
          height: calc(100% - 2px);
          background: ${props.theme.atmosphericBay};
          left: 0;
          top: 0;
          border-radius: ${props.borderRadius};
          filter: brightness(110%);
        }
        @keyframes glowing {
          0% { background-position: 0 0; }
          50% { background-position: 400% 0; }
          100% { background-position: 0 0; }
        }
      `
    }
    return ''
  }}
  }

  /* Component Style Overriding */
  ${props => props.sx}
`

export default function Button (props) {
  const theme = useContext(ThemeContext)
  const { preferencesState } = usePreferencesReduxState()

  const [displayMenu, setDisplayMenu] = useState(false)
  const [referenceElement, setReferenceElement] = useState(null)
  const [popperElement, setPopperElement] = useState(null)
  const { styles, attributes } = usePopper(referenceElement, popperElement, props.menuOptions)
  const buttonRef = useRef(null)
  const isMobileViewport = useMobileViewport()
  const hasMenuContents = Boolean(props.menuContents)

  useEffect(() => {
    if (!isMobileViewport || !hasMenuContents) return
    setDisplayMenu(false)
  }, [isMobileViewport, hasMenuContents])
  const navigate = useNavigate()
  const resolvedBaseBackground = props.backgroundColor ?? theme.atmosphericBay
  const resolvedHoverColor = props.hoverColor === 'blue'
    ? theme.liteSpaceBay
    : (props.hoverColor || darkenColor(resolvedBaseBackground, 0.12))
  const resolvedActiveColor = props.activeColor || darkenColor(resolvedBaseBackground, 0.22)

  const mousePressEventHandler = (e) => {
    if (props.disabled) return
    if (props.linkTo) navigate(props.linkTo)
    if (props.menuContents) setDisplayMenu(!displayMenu)
    props.onClick(e)
  }

  return <>
    {(() => {
      if (displayMenu && props.menuContents) {
        return (
          <Portal node={document && document.getElementById('misc-portal-landing')}>
            <Foco onClickOutside={(e) => {
              const isButtonClick = buttonRef.current.contains(e.target)
              !isButtonClick && setDisplayMenu(false)
            }}>
              <div
                ref={setPopperElement}
                id='button-menu-portal-wrapper'
                {...attributes.popper}
                style={{ ...styles.popper, position: 'absolute', zIndex: 9999 }}
              >
                {props.menuContents}
              </div>
            </Foco>
          </Portal>
        )
      }
    })()}
    <Tooltip
      title={props.tooltipContents === undefined ? '' : props.tooltipContents}
      placement={props.tooltipPlacement}
      disableInteractive={true}
      componentsProps={{
        tooltip: {
          sx: {
            backgroundColor: `${theme?.deepSpaceBay || '#111216'}E8`,
            borderColor: theme?.ashBay,
            color: theme?.textino,
            borderRadius: '10px',
            backdropFilter: 'blur(14px) saturate(120%)',
            WebkitBackdropFilter: 'blur(14px) saturate(120%)'
          }
        }
      }}
    >
      <ButtonContainer
        ref={buttonRef}

        display={props.display}

        backgroundColor={props.backgroundColor ?? theme.atmosphericBay}
        borderColor={props.borderColor ?? theme.ashBay}
        hoverColor={resolvedHoverColor}
        focusColor={props.focusColor}
        activeColor={resolvedActiveColor}
        color={props.color || theme.textino}

        borderRadius={props.borderRadius}
        borderWidth={props.borderWidth}
        borderStyle={props.borderStyle}
        borderInset={props.borderInset}

        height={props.height}
        minHeight={props.minHeight}
        maxHeight={props.maxHeight}
        width={props.width}
        minWidth={props.minWidth}
        maxWidth={props.maxWidth}

        margin={props.margin}
        padding={props.padding}
        fontSize={props.fontSize}

        effect={props.effect}
        disabled={props.disabled}
        flexGrow={props.flexGrow}
        autoHeight={props.autoHeight}
        position={props.position}
        darkmode={preferencesState?.darkmode}
        sx={props.sx}
        theme={theme}
      >
        <button
          type={props.type}
          onPointerDown={e => props?.preventDefault && e.preventDefault()}
          data-no-drag
          onClick={mousePressEventHandler}
          disabled={props.disabled}
          ref={setReferenceElement}
        >
          {typeof props.contents !== 'undefined' ? props.contents : props.text}
        </button>
      </ButtonContainer>
    </Tooltip>
  </>
}

Button.displayName = 'Button'

Button.propTypes = {
  preventDefault: PropTypes.bool,
  disabled: PropTypes.bool,
  onClick: PropTypes.func,
  linkTo: PropTypes.string,
  text: PropTypes.string,
  contents: PropTypes.element,
  type: PropTypes.oneOf(['button', 'submit', 'reset']),

  modalContents: PropTypes.element,

  tooltipContents: PropTypes.element,
  tooltipPlacement: PropTypes.oneOf(['top', 'right', 'bottom', 'left']),

  menuContents: PropTypes.element,
  menuOptions: PropTypes.object,

  popupContent: PropTypes.element,
  popupLocation: PropTypes.oneOf(['']),
  popupDistance: PropTypes.number,

  backgroundColor: PropTypes.string,
  borderColor: PropTypes.string,
  hoverColor: PropTypes.string,
  focusColor: PropTypes.string,
  activeColor: PropTypes.string,
  color: PropTypes.string,

  /* keep effect hook from your original (e.g., 'rainbow-glow') */
  effect: PropTypes.oneOf(['rainbow-glow']),

  display: PropTypes.string,

  borderStyle: PropTypes.string,   // 'solid' | 'bracket' | etc.
  borderRadius: PropTypes.string,
  borderWidth: PropTypes.number,
  borderInset: PropTypes.number,   // NEW: bracket length along each edge (used when borderStyle="bracket")

  height: PropTypes.string,
  minHeight: PropTypes.number,
  maxHeight: PropTypes.number,

  width: PropTypes.string,
  minWidth: PropTypes.number,
  maxWidth: PropTypes.number,

  margin: PropTypes.string,
  padding: PropTypes.string,

  fontSize: PropTypes.number,
  flexGrow: PropTypes.number,

  autoHeight: PropTypes.bool,
  position: PropTypes.string,

  sx: PropTypes.object
}

Button.defaultProps = {
  preventDefault: false,
  disabled: false,
  onClick: () => {},
  display: 'flex',
  text: 'Button',
  tooltipPlacement: 'top',
  type: 'button',

  backgroundColor: undefined,
  borderColor: undefined,
  hoverColor: undefined,
  focusColor: undefined,
  activeColor: undefined,

  borderStyle: 'none',     // switch to 'bracket' for corner brackets
  borderRadius: '8px',
  borderWidth: 1.5,
  borderInset: -1,          // default bracket length from each corner (only used in bracket mode)

  height: '42px',
  width: '100%',
  margin: '3px 0',
  position: 'relative',

  /* keep effect hook available */
  effect: undefined,

  menuOptions: {}
}