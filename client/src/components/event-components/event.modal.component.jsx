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

export default
function Modal () {
  const theme = useContext(ThemeContext)
  const [modals, setModals] = useState([])
  const [show, setShow] = useState(false)
  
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

  // No modals? Don't attempt to display container
  return modals?.map((modalObj, i) => (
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
        backgroundColor: 'rgba(16,16,16,0.85)',
        backdropFilter: 'blur(5px) saturate(1.3)',
        overflow: 'hidden'
      }}
      key={`modal-layer-${i}`}
    >
      <Form
        sx={{
          display: 'block !important',
          position: 'relative',
          backgroundColor: `${theme.liteSpaceBay} !important`,
          borderWidth: '2px !important',
          borderRadius: '0px !important',
          borderColor: `${theme.atmosphericBay} !important`,
          padding: '0 !important',
          margin: '0 !important',
          filter: modals.length > (i+1) && 'blur(10px)' // if not last element - blur
        }}
      >
        {
          modalObj?.showCloseIndicator && (
            <Button
              contents={<XSVG style={{ height: 17 }}/>}
              tooltipContents={'Close'}
              sx={{
                padding: 7,
                position: 'absolute',
                top: 0,
                right: 0,
                height: '45px !important',
                width: '45px !important',
                zIndex: 1301,
                '& > button': {
                  height: '45px !important',
                  width: '45px !important',
                  borderRadius: '0 !important',
                  fill: theme?.textino,
                  backgroundColor: `${theme?.liteSpaceBay + 'C8'} !important`,
                  backdropFilter: 'blur(10px) saturate(110%)',
                  borderStyle: 'none',
                  margin: 0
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
  ))
}

Modal.displayName = 'Modal'
Modal.propTypes = {}
Modal.defaultProps = {}
