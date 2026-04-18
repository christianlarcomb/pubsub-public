// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useState, useEffect, useContext } from 'react'
import { ThemeContext } from 'styled-components'
import { usePopper } from 'react-popper'
import { emitter } from './index.jsx'

import Button from '../core-components/button.component.jsx'
import Form from '../core-components/form.component.jsx'

import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'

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

  const { preferencesState } = usePreferencesReduxState()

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
          // {
          //   name: 'debug',
          //   enabled: true,
          //   phase: 'main',
          //   fn ({ state }) {
          //     console.log(state.options)
          //     console.log('popper state -> preventOverflow adjustment modifier:', state?.modifiersData?.preventOverflow)
          //   }
          // }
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
      <Form
        sx={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: '155px !important',
          width: undefined,
          minHeight: '60px !important',
          backgroundColor: `${theme?.deepSpaceBay} !important`,
          borderWidth: '2px !important',
          borderRadius: '0px !important',
          padding: '5px !important',
          gap: '3px !important',
          borderColor: `${theme?.atmosphericBay} !important`,
          filter: 'drop-shadow(0 1mm 2mm rgba(255, 255, 255, 0.1))',
          position: 'relative',
          zIndex: 9999,
          pointerEvents: 'auto'
        }}
      >
        {
          contextMenuState?.list?.map(set => (<>
            <div style={{ color: theme?.textino, opacity: 0.6, padding: '0 6px', marginTop: 4, fontSize: 13.5 }}>{set?.title}</div>
            {
              set?.items?.map((item, i) => (
                <Button
                  key={`ctx-menu-i=${i}`}
                  onClick={() => item?.callback && item?.callback()}
                  modalContents={item?.modal}
                  sx={{
                    height: '36px !important',
                    '& > button': {
                      padding: '0 10px',
                      display: 'grid',
                      gridTemplateColumns: '1fr 15px',
                      height: '36px !important',
                      margin: 0,
                      backgroundColor: theme.deepSpaceBay,
                      borderStyle: 'none',
                      textAlign: 'left',
                      fontSize: 13,
                      color: `${theme?.textino} !important`,
                      borderRadius: '0px !important',
                      '& > svg': { fill: theme?.textino },

                      '&:hover': {
                        backgroundColor: item?.color ? item.color : theme._p_purple,
                        filter: 'brightness(1) !important',
                        color: `${!preferencesState.darkmode && theme?.deepSpaceBay} !important`,
                        '& > svg': { fill: !preferencesState.darkmode && theme?.deepSpaceBay }
                      }
                    }
                  }}
                  contents={<>
                    <div>{item?.text}</div>
                    {item?.icon}
                  </>}
                />
              ))
            }
          </>))
        }
      </Form>
    </div>
  )
}

ContextMenu.displayName = 'Context Menu'
ContextMenu.propTypes = {
}
ContextMenu.defaultProps = {
}
