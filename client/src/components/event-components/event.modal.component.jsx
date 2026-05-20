// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useState, useContext, useEffect } from 'react'
import { ThemeContext } from 'styled-components'

import Form from '../core-components/form.component'
import Button from '../core-components/button.component'
import XSVG from '../../assets/svgs/x.svg?react'
import { emitter } from '../event-components/index.jsx'
import { MOBILE_VIEWPORT_MEDIA, MOBILE_VIEWPORT_MAX_WIDTH_PX } from '../../constants/viewport.constants.js'

const CONTROL_PANEL_MOBILE_MENU_EVENT = 'control_panel.mobile_menu_open'
const MODAL_FORM_DESKTOP_MEDIA = `@media (min-width: ${MOBILE_VIEWPORT_MAX_WIDTH_PX + 1}px)`

export default
function Modal () {
  const theme = useContext(ThemeContext)
  const [modals, setModals] = useState([])
  const [show, setShow] = useState(false)
  const [controlPanelMobileMenuOpen, setControlPanelMobileMenuOpen] = useState(false)
  
  // Handles event-components/index event emission
  useEffect(() => {
    const handleModalPush = (modalJSX, showCloseIndicator) => {
      const newPush = {
        jsx: modalJSX,
        showCloseIndicator
      }
      setModals(prevArray => [...prevArray, newPush])
      setShow(true)
    }

    const handleModalPop = () => {
      setModals(prevArray => {
        const newSet = prevArray.slice(0, -1)
        if (newSet.length === 0) setShow(false)
        return newSet
      })
    }

    const handleModalPopAll = () => {
      setModals([])
      setShow(false)
    }

    emitter.on('modal.event.push', handleModalPush)
    emitter.on('modal.event.pop', handleModalPop)
    emitter.on('modal.event.pop_all', handleModalPopAll)

    return () => {
      emitter.off?.('modal.event.push', handleModalPush)
      emitter.off?.('modal.event.pop', handleModalPop)
      emitter.off?.('modal.event.pop_all', handleModalPopAll)
    }
  }, [])

  useEffect(() => {
    const onControlPanelMenu = (isOpen) => {
      setControlPanelMobileMenuOpen(!!isOpen)
    }
    emitter.on(CONTROL_PANEL_MOBILE_MENU_EVENT, onControlPanelMenu)
    return () => {
      emitter.off?.(CONTROL_PANEL_MOBILE_MENU_EVENT, onControlPanelMenu)
    }
  }, [])

  // No modals? Don't attempt to display container
  return modals?.map((modalObj, i) => {
    const modalConfig = modalObj?.jsx?.type?.modalConfig || {}
    const hideDefaultCloseButton = !!modalObj?.jsx?.props?.hideDefaultCloseButton
    const formSx = {
      display: 'block !important',
      position: 'relative',
      backgroundColor: `${theme.liteSpaceBay} !important`,
      borderWidth: '2px !important',
      borderRadius: '20px !important',
      borderColor: `${theme.atmosphericBay} !important`,
      padding: '0 !important',
      margin: '0 !important',
      overflow: 'hidden !important',
      filter: modals.length > (i+1) && 'blur(10px)' // if not last element - blur
    }

    if (modalConfig?.backgroundThemeKey && theme?.[modalConfig.backgroundThemeKey]) {
      formSx.backgroundColor = `${theme[modalConfig.backgroundThemeKey]} !important`
    }

    if (modalConfig?.transparentChrome) {
      formSx.backgroundColor = 'transparent !important'
      formSx.borderWidth = '0 !important'
      formSx.boxShadow = 'none !important'
    }

    if (!modalConfig?.transparentChrome) {
      formSx[MODAL_FORM_DESKTOP_MEDIA] = {
        backgroundColor: `${theme.liteSpaceBay} !important`
      }
    }

    if (modalConfig?.mobileFullscreen) {
      formSx[MOBILE_VIEWPORT_MEDIA] = {
        height: '100dvh !important',
        maxHeight: '100dvh !important',
        minHeight: '0 !important',
        width: '100vw !important',
        overflow: 'hidden !important',
        alignSelf: 'center !important',
        marginTop: '0 !important',
        borderRadius: '0 !important'
      }
    }

    if (modalConfig?.mobileTransparentChrome) {
      formSx[MOBILE_VIEWPORT_MEDIA] = {
        ...(formSx[MOBILE_VIEWPORT_MEDIA] || {}),
        backgroundColor: 'transparent !important',
        borderWidth: '0 !important',
        boxShadow: 'none !important'
      }
    }

    const scrimBackground = `${theme?.void ?? '#000000'}D9`

    return (
      <div
        id='btn-modal-portal-wrapper'
        style={{
          position: 'absolute',
          zIndex: 1300,
          height: '100vh',
          width: '100vw',
          display: show ? 'flex' : 'none',
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: scrimBackground,
          backdropFilter: 'blur(10px) saturate(1.3)',
          WebkitBackdropFilter: 'blur(10px) saturate(1.3)',
          overflow: 'hidden'
        }}
        key={`modal-layer-${i}`}
      >
        <Form sx={formSx}>
          {
            modalObj?.showCloseIndicator
            && !hideDefaultCloseButton
            && !(controlPanelMobileMenuOpen && modalConfig?.mobileTransparentChrome)
            && (
              <Button
                contents={<XSVG style={{ height: 17, fill: theme?.textino }}/>}
                tooltipContents={'Close'}
                sx={{
                  padding: 0,
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  height: '50px !important',
                  width: '50px !important',
                  zIndex: 1301,
                  '& > button': {
                    height: '50px !important',
                    width: '50px !important',
                    borderRadius: '100% !important',
                    fill: theme?.textino,
                    backgroundColor: 'transparent !important',
                    backdropFilter: 'blur(10px) saturate(110%)',
                    borderStyle: 'none',
                    margin: 0
                  },
                  [MOBILE_VIEWPORT_MEDIA]: {
                    top: modalConfig?.mobileTransparentChrome ? '8px !important' : '0 !important',
                    right: modalConfig?.mobileTransparentChrome ? '8px !important' : '0 !important',
                    height: '50px !important',
                    width: '50px !important',
                    '& > button': {
                      height: '50px !important',
                      width: '50px !important',
                      color: `${theme?.textino} !important`,
                      ...(modalConfig?.mobileTransparentChrome ? {
                        borderRadius: '100% !important',
                        backgroundColor: `${theme?.atmosphericBay} !important`,
                        backdropFilter: 'blur(22px) saturate(160%)',
                        WebkitBackdropFilter: 'blur(22px) saturate(160%)',
                        borderStyle: 'solid',
                        borderWidth: '1px',
                        borderColor: `${theme?.ashBay} !important`,
                        boxShadow: '0 10px 24px rgba(0, 0, 0, 0.12)'
                      } : {})
                    }
                  }
                }}
                onClick={() => {
                  setModals(prevArray => {
                    const newSet = prevArray.slice(0, -1)
                    if (newSet.length === 0) setShow(false)
                    return newSet
                  })
                }}
              />
            )
          }

          {modalObj.jsx}
        </Form>
      </div>
    )
  })
}

Modal.displayName = 'Modal'
Modal.propTypes = {}
Modal.defaultProps = {}
