// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useState, useEffect, useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { usePopper } from 'react-popper'
import { emitter } from './index.jsx'

import Button from '../core-components/button.component.jsx'

const defualtContextMenuState = {
  show: false,

  list: [{
    title: 'Set',
    items: [{
      icon: '',
      text: '',
      link: '',
      callback: () => {}
    }]
  }],

  config: {
    placement: 'right-start',
    modifiers: []
  }
}

const ContextMenuShell = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 176px;
  max-width: min(280px, calc(100vw - 16px));
  min-height: 52px;
  padding: 8px;
  box-sizing: border-box;
  gap: 2px;

  border: 1px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  background: ${props => `${props.theme.deepSpaceBay}F4`};
  backdrop-filter: blur(14px) saturate(120%);
  -webkit-backdrop-filter: blur(14px) saturate(120%);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.24);
`

const ContextMenuSectionLabel = styled.div`
  color: ${props => props.theme.textino};
  opacity: 0.42;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 6px 10px 4px;
  user-select: none;

  &:first-of-type {
    padding-top: 2px;
  }
`

export default
function ContextMenu () {
  const theme = useContext(ThemeContext)
  const [virtualReference, setVirtualReference] = useState({
    getBoundingClientRect: () => ({
      width: 0,
      height: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0
    }),
    contextElement: null
  })
  const [popperElement, setPopperElement] = useState(null)
  const [contextMenuState, setContextMenuState] = useState(defualtContextMenuState)

  const { styles, attributes, update } = usePopper(virtualReference, popperElement, contextMenuState?.config)

  const handleContextMenu = ({ clientY, clientX }) => {
    setVirtualReference({
      getBoundingClientRect: () => ({
        width: 0,
        height: 0,
        top: clientY,
        left: clientX,
        right: clientX,
        bottom: clientY
      })
    })
  }

  // Ensures closure on click
  useEffect(() => {
    const handleDocClick = () => {
      setContextMenuState(defualtContextMenuState)
    }

    document.addEventListener('click', handleDocClick)
    return () => document.removeEventListener('click', handleDocClick)
  }, [])

  // DATA FETCH
  // Handles event-components/index event emission
  useEffect(() => {
    const handleContextMenuEvent = (context_menu_state) => {
      // Preparing config object
      const config = {
        placement: 'right-start',
        modifiers: [
          {
            name: 'preventOverflow',
            options: {
              boundary: context_menu_state?.boundaryRef,
              altBoundary: true,
              padding: 8
            }
          },
          {
            name: 'flip',
            options: {
              fallbackPlacements: ['top-start', 'bottom-start', 'left-start']
            }
          },
          {
            name: 'offset',
            options: {
              offset: [0, 8]
            }
          }
        ]
      }
      // Adding config object
      context_menu_state.config = config
      // Updating states
      handleContextMenu(context_menu_state?.clientPos)
      setContextMenuState(_ => context_menu_state)
    }

    emitter.on('context_menu.event', handleContextMenuEvent)
    return () => emitter.off?.('context_menu.event', handleContextMenuEvent)
  }, [])

  // Updates popper on state update
  useEffect(() => { (async () => { update && await update() })() }, [contextMenuState?.show, contextMenuState?.xPos, contextMenuState?.yPos])

  // Render the menu
  return (
    <div
      ref={setPopperElement}
      {...attributes.popper}
      style={{
        ...styles.popper,
        visibility: contextMenuState.show ? 'visible' : 'hidden',
        position: 'fixed',
        zIndex: 9999999
      }}
      id='ctx-menu-portal-wrapper'
    >
      <ContextMenuShell theme={theme}>
        {
          contextMenuState?.list?.map((set, sectionIndex) => (
            <React.Fragment key={`ctx-menu-section-${sectionIndex}-${set?.title || ''}`}>
              <ContextMenuSectionLabel theme={theme}>{set?.title}</ContextMenuSectionLabel>
              {
                set?.items?.map((item, i) => {
                  const hoverBg = item?.color || theme.liteSpaceBay
                  return (
                    <Button
                      key={`ctx-menu-i=${sectionIndex}-${i}`}
                      onClick={() => item?.callback && item?.callback()}
                      modalContents={item?.modal}
                      sx={`
                      height: auto !important;
                      & > button {
                        padding: 0 10px;
                        display: grid;
                        grid-template-columns: 1fr auto;
                        column-gap: 10px;
                        align-items: center;
                        min-height: 38px;
                        height: auto !important;
                        margin: 0;
                        border-radius: 10px !important;
                        background-color: transparent;
                        border-style: none;
                        text-align: left;
                        font-size: 14px;
                        font-weight: 500;
                        color: ${theme.textino} !important;
                        transition: background-color 0.14s ease, filter 0.12s ease;
                        & > div:first-child {
                          min-width: 0;
                          overflow: hidden;
                          text-overflow: ellipsis;
                          white-space: nowrap;
                        }
                        & > svg {
                          flex-shrink: 0;
                          fill: ${theme.textino};
                          opacity: 0.85;
                        }
                        &:hover {
                          background-color: ${hoverBg} !important;
                          filter: none !important;
                          color: ${theme.textino} !important;
                          & > svg { fill: ${theme.textino}; opacity: 1; }
                        }
                        &:active {
                          background-color: ${item?.color ? hoverBg : theme.atmosphericBay} !important;
                          filter: brightness(0.94) !important;
                        }
                      }
                    `}
                      contents={<>
                        <div>{item?.text}</div>
                        {item?.icon}
                      </>}
                    />
                  )
                })
              }
            </React.Fragment>
          ))
        }
      </ContextMenuShell>
    </div>
  )
}

ContextMenu.displayName = 'Context Menu'
ContextMenu.propTypes = {
}
ContextMenu.defaultProps = {
}
