// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useState, useContext } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

import HideSVG from '../../assets/svgs/eye-crossed.svg?react'
import LayerMinusSVG from '../../assets/svgs/layer-minus.svg?react'
import LayerPlusSVG from '../../assets/svgs/layer-plus.svg?react'
import AngleRightSVG from '../../assets/svgs/angle-right.svg?react'
import RefreshSVG from '../../assets/svgs/refresh.svg?react'
import { useEffect } from 'react'
import Button from './button.component'

const Container = styled.div`
  display: flex;
  gap: 6px;

  -webkit-touch-callout: none; /* iOS Safari */
    -webkit-user-select: none; /* Safari */
     -khtml-user-select: none; /* Konqueror HTML */
       -moz-user-select: none; /* Old versions of Firefox */
        -ms-user-select: none; /* Internet Explorer/Edge */
            user-select: none; /* Non-prefixed version, currently
                                  supported by Chrome, Edge, Opera and Firefox */

  filter: drop-shadow(0 4px 15px rgba(0, 0, 0, 0.4));

  ${props => props?.sx}
`

const SelectionBox = styled.div`
  height: 110px;
  width: 498px;
  background-color: #292929;
  border-style: solid;
  border-color: #3b3b3b;
  border-width: 1px;
  border-radius: 0px;
  display: grid;
  grid-template-columns: 42px 414px 42px;
  overflow: hidden;

  // Left and right buttons
  & > div:nth-child(1), & > div:nth-child(3) {
    background-color: #1C1C1C;
    &:hover {
      filter: brightness(130%);
      cursor: pointer;
    }
  }

  // Layouts
  & > div:nth-child(2) {
    height: 100%;
    width: 100%;
  }
`

const LayoutSelection = styled.div`
  display: flex;
  position: relative;
  border-radius: 0px;
  display: flex;
  justify-content: center;
  align-items: center;
  pointer-events: auto;

  &:hover {
    filter: brightness(110%);
    cursor: pointer;
  }
`

const LayerSelection = styled.div`
  height: 110px;
  width: 55px;
  border-radius: 0px;
  overflow: hidden;
  display: grid;
  grid-template-rows: 1fr 18px 1fr;

  & > div {
    width: 100%;
    height: 100%;
    background-color: #1C1C1C;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  // Layer Inc/Dec Buttons
  & > div:nth-child(1),
  & > div:nth-child(3) 
  {
    &:hover {
      cursor: pointer;
      filter: brightness(130%) 
    }
  }

  // Layer Number Display
  & > div:nth-child(2) > div {
    text-align: center;
    color: #ffffff84;
    font-size: 11px;
    transform: translateY(-1.5px);
  }
`

const LayoutBox = styled.div`
  height: 100%;
  width: 100%;
  position: relative;

  inset: 0;
  pointer-events: none;

  -webkit-touch-callout: none; /* iOS Safari */
    -webkit-user-select: none; /* Safari */
     -khtml-user-select: none; /* Konqueror HTML */
       -moz-user-select: none; /* Old versions of Firefox */
        -ms-user-select: none; /* Internet Explorer/Edge */
            user-select: none; /* Non-prefixed version, currently
                                  supported by Chrome, Edge, Opera and Firefox */
  
  ${props => props?.sx}
`

const LayoutSelectWrapper = styled.div`
  height: 90px;
  width: 130px;
  background-color: #4C4C4C;
  border-radius: 0;
  flex-shrink: 0;
  margin: 0 4px;

  &:hover {
    cursor: pointer;
    filter: brightness(110%);
  }

  &:active {
    filter: brightness(90%);
  }
`

const determinedSlotLabel = ({
  props,
  layoutLayerSlot
}) => {
  const isSelector = !!props?.isSelector
  const isSlotAssigned = !!props?.slotAssignments[layoutLayerSlot]
  const isOP = props?.isOP

  // visual cues only present for host
  if (!isOP) return ''

  if (!isSelector && !isSlotAssigned) {
    return <div style={{ opacity: 0.2 }}>Click to Add Stream</div>
  } else {
    return props?.slotAssignments[layoutLayerSlot]?.label
  }
}

function L0L0 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        margin: 5,
        height: 'calc(100% - 10px)',
        width: 'calc(100% - 10px)',
        display: 'grid'
      }}>
        {/* Render Each Slot */}
        <LayoutSelection
          id={!props?.isSelector && `media-anchor-key=L0L0S0`}
          key={`media-anchor-key=L0L0S0`}
          style={{
            zIndex: 2, // 2 for L0, 4 for L1
            backgroundColor: props?.theme?.atmosphericBay
          }}
          onClick={_ => {
            props?.onSlotSelect({
              tag: `L0L0S0`,
              anchor: `media-anchor-ref=L0L0S0`
            })
          }}
        >
          { determinedSlotLabel({ props, layoutLayerSlot: `L0L0S0` }) }
        </LayoutSelection>
      </div>
    </LayoutBox>
  )
}

function L0L1 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        margin: 5,
        height: 'calc(100% - 10px)',
        width: 'calc(100% - 10px)',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 3
      }}>
        {/* Render Each Slot */}
        {[0, 0].map((_, i) => (
          <LayoutSelection
            id={!props?.isSelector && `media-anchor-key=L0L1S${i}`}
            key={`media-anchor-key=L0L1S${i}`}
            onClick={_ => {
              props?.onSlotSelect({
                tag: `L0L1S${i}`,
                anchor: `media-anchor-ref=L0L1S${i}`
              })
            }}
            style={{
              zIndex: 2, // 2 for L0, 4 for L1
              backgroundColor: props?.theme?.atmosphericBay
            }}
            needsStream={!props?.isSelector && (!props?.slotAssignments[`L0L1S${i}`])}
          >
            {/* If not in selector mode and the key has no assigned value - return instruction text */}
            { determinedSlotLabel({ props, layoutLayerSlot: `L0L1S${i}` }) }
          </LayoutSelection>
        ))}
      </div>
    </LayoutBox>
  )
}

function L0L2 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        margin: 5,
        height: 'calc(100% - 10px)',
        width: 'calc(100% - 10px)',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: 3
      }}>
        {/* Render Each Slot */}
        {[0, 0, 0].map((_, i) => (
          <LayoutSelection
            id={!props?.isSelector && `media-anchor-key=L0L2S${i}`}
            key={`media-anchor-key=L0L2S${i}`}
            style={{
              zIndex: 2, // 2 for L0, 4 for L1
              backgroundColor: props?.theme?.atmosphericBay
            }}
            onClick={_ => {
              props?.onSlotSelect({
                tag: `L0L2S${i}`,
                anchor: `media-anchor-ref=L0L2S${i}`
              })
            }}
          >
            {/* If not in selector mode and the key has no assigned value - return instruction text */}
            { determinedSlotLabel({ props, layoutLayerSlot: `L0L2S${i}` }) }
          </LayoutSelection>
        ))}
      </div>
    </LayoutBox>
  )
}

function L0L3 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        margin: 5,
        height: 'calc(100% - 10px)',
        width: 'calc(100% - 10px)',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gridTemplateRows: '1fr 1fr',
        gap: 3,
        pointerEvents: 'none',
        overflow: 'hidden'
      }}>
        {/* Render Each Slot */}
        {[0, 0, 0, 0].map((_, i) => (
          <LayoutSelection
            id={!props?.isSelector && `media-anchor-key=L0L3S${i}`}
            key={`media-anchor-key=L0L3S${i}`}
            onClick={_ => props?.onSlotSelect({ tag: `L0L3S${i}`, anchor: `media-anchor-ref=L0L3S${i}` })}
            needsStream={!props?.isSelector && !props?.slotAssignments[`L0L3S${i}`]}
            style={{
              zIndex: 2, // 2 for L0, 4 for L1
              backgroundColor: props?.theme?.atmosphericBay
            }}
          >
            {/* If not in selector mode and the key has no assigned value - return instruction text */}
            {determinedSlotLabel({ props, layoutLayerSlot: `L0L3S${i}` })}
          </LayoutSelection>
        ))}
      </div>
    </LayoutBox>
  )
}

function L0L4 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        margin: 5,
        height: 'calc(100% - 10px)',
        width: 'calc(100% - 10px)',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gridTemplateRows: '1fr 1fr',
        gap: 3
      }}>
        {/* Render Each Slot */}
        {[0, 0, 0].map((_, i) => (
          <LayoutSelection
            id={!props?.isSelector && `media-anchor-key=L0L4S${i}`}
            key={`media-anchor-key=L0L4S${i}`}
            style={{
              gridArea: i === 1 && '1 / 2 / span 2 / auto',
              zIndex: 2, // 2 for L0, 4 for L1
              backgroundColor: props?.theme?.atmosphericBay
            }}
            onClick={_ => { props?.onSlotSelect({ tag: `L0L4S${i}`, anchor: `media-anchor-ref=L0L4S${i}` }) }}
          >
            {/* If not in selector mode and the key has no assigned value - return instruction text */}
            {determinedSlotLabel({ props, layoutLayerSlot: `L0L4S${i}` })}
          </LayoutSelection>
        ))}
      </div>
    </LayoutBox>
  )
}

function L0L5 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        margin: 5,
        height: 'calc(100% - 10px)',
        width: 'calc(100% - 10px)',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gridTemplateRows: '1fr 1fr',
        gap: 3
      }}>
        {/* Render Each Slot */}
        {[0, 0, 0].map((_, i) => (
          <LayoutSelection
            id={!props?.isSelector && `media-anchor-key=L0L5S${i}`}
            key={`media-anchor-key=L0L5S${i}`}
            style={{
              gridArea: i === 0 && '1 / 1 / span 2 / auto',
              zIndex: 2, // 2 for L0, 4 for L1
              backgroundColor: props?.theme?.atmosphericBay
            }}
            onClick={_ => { props?.onSlotSelect({ tag: `L0L5S${i}`, anchor: `media-anchor-ref=L0L5S${i}` }) }}
          >
            {/* If not in selector mode and the key has no assigned value - return instruction text */}
            {determinedSlotLabel({ props, layoutLayerSlot: `L0L5S${i}` })}
          </LayoutSelection>
        ))}
      </div>
    </LayoutBox>
  )
}

function L1L0 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      {/* Render Each Slot */}
      {[0, 0, 0, 0].map((_, i) => (
        <LayoutSelection
          id={!props?.isSelector && `media-anchor-key=L1L0S${i}`}
          key={`media-anchor-key=L1L0S${i}`}
          onClick={_ => {
            props?.onSlotSelect({
              tag: `L1L0S${i}`,
              anchor: `media-anchor-ref=L1L0S${i}`
            })
          }}
          style={{
            position: 'absolute',
            height: '20%',
            aspectRatio: 1.6,
            borderRadius: 0,
            zIndex: 4,
            backgroundColor: props?.isOP && props?.theme?.ashBay + 'D0',
            filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.4))',
            backdropFilter: props?.isOP && 'blur(20px) saturate(110%)',
            ...(() => {
              switch (i){
              case 0: return { top: 14,    left: 14 }
              case 1: return { top: 14,    right: 14 }
              case 2: return { bottom: 14, left: 14 }
              case 3: return { bottom: 14, right: 14 }
              }
            })()
          }}
        >
          {/* If not in selector mode and the key has no assigned value - return instruction text */}
          {determinedSlotLabel({ props, layoutLayerSlot: `L1L0S${i}` })}
        </LayoutSelection>
      ))}
    </LayoutBox>
  )
}

function L1L1 (props) {
  return (
    <LayoutBox sx={props?.sx}>
      {/* Render Each Slot */}
      {[0, 0, 0, 0].map((_, i) => (
        <LayoutSelection
          id={!props?.isSelector && `media-anchor-key=L1L1S${i}`}
          key={`media-anchor-key=L1L1S${i}`}
          onClick={_ => {
            props?.onSlotSelect({
              tag: `L1L1S${i}`,
              anchor: `media-anchor-ref=L1L1S${i}`
            })
          }}
          style={{
            position: 'absolute',
            height: '20%',
            aspectRatio: 1.6,
            borderRadius: 0,
            zIndex: 4,
            backgroundColor: props?.isOP && props?.theme?.ashBay + 'D0',
            filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.4))',
            backdropFilter: props?.isOP && 'blur(20px) saturate(110%)',
            ...(() => {
              switch (i){
              case 0: return { top: 14,     left: '50%', transform: 'translate(-50%, 0)' }
              case 1: return { bottom: 14,  left: '50%', transform: 'translate(-50%, 0)' }
              case 2: return { top: '50%', left: 14,     transform: 'translate(0, -50%)' }
              case 3: return { top: '50%', right: 14,    transform: 'translate(0, -50%)' }
              }
            })()
          }}
        >
          {/* If not in selector mode and the key has no assigned value - return instruction text */}
          {determinedSlotLabel({ props, layoutLayerSlot: `L1L1S${i}` })}
        </LayoutSelection>
      ))}
    </LayoutBox>
  )
}

function L1LX (props) {
  return (
    <LayoutBox sx={props?.sx}>
      <div style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center'
      }}>
        {props?.isSelector && <HideSVG style={{
          height: 16,
          width: 16,
          fill: props?.theme?.textino,
          opacity: 0.5
        }}/>}
      </div>
    </LayoutBox>
  )
}

// psuedo-enums
const IS_UNLOCK = 0
const LAYER_CONFIG_MAP = [
  [ // Layer 0
    { // Layout 0
      isSpecial: false,
      anchorCount: 4
    },
    { // Layout 1
      isSpecial: false,
      anchorCount: 3
    },
    { // Layout 2
      isSpecial: false,
      anchorCount: 3
    },
    { // Layout 3
      isSpecial: false,
      anchorCount: 1
    },
    { // Layout 4
      isSpecial: false,
      anchorCount: 2
    },
    { // Layout 5
      isSpecial: false,
      anchorCount: 3
    },
    { // Layout 6
      isSpecial: true,
      specialty: IS_UNLOCK
    }
  ],
  [ // Layer 1
    {
      isSpecial: false,
      anchorCount: 4
    },
    {
      isSpecial: false,
      anchorCount: 4
    },
    {
      isSpecial: true,
      specialty: IS_UNLOCK
    }
  ]
]

export {
  L0L0,
  L0L1,
  L0L2,
  L0L3,
  L0L4,
  L0L5,
  L1L0,
  L1L1,
  LAYER_CONFIG_MAP
}

// Custom Layer State Hook to Manage Layer Properties
function useLayerState () {
  const [layer, setLayer] = useState(0)
  const CURR_MIN = 0
  const CURR_MAX = 1

  const handleLayerInc = () => {
    if (layer < CURR_MAX) { setLayer(lay => ++lay) }
  }

  const handleLayerDec = () => {
    if (layer > CURR_MIN) { setLayer(lay => --lay) }
  }

  return [
    layer,
    handleLayerInc,
    handleLayerDec
  ]
}

// Custom Page Hook to Manager Avail Pages
function usePageState (numElements) {
  const [page, setPage] = useState(0)

  const layersRemaining = numElements - (page * 3)

  const handlePageInc = () => {
    if (layersRemaining / 3 > 1) { setPage(lay => ++lay) }
  }

  const handlePageDec = () => {
    if (layersRemaining !== numElements) { setPage(lay => --lay) }
  }

  const resetPage = () => setPage(0)

  return [
    page,
    handlePageInc,
    handlePageDec,
    resetPage
  ]
}

export default
function LayoutSelector (props) {
  const theme = useContext(ThemeContext)

  const layouts = [
    // Layer 0
    [L0L0, L0L1, L0L2, L0L3, L0L4, L0L5],
    // Layer 1
    [L1L0, L1L1, L1LX]
  ]

  const [layer, incLayer, decLayer] = useLayerState()
  const [page, incPage, decPage, resetPage] = usePageState(layouts[layer].length)

  const stringToFuncMap = {
    [L0L0.name]: L0L0,
    [L0L1.name]: L0L1,
    [L0L2.name]: L0L2,
    [L0L3.name]: L0L3,
    [L0L4.name]: L0L4,
    [L0L5.name]: L0L5,

    [L1L0.name]: L1L0,
    [L1L1.name]: L1L1,
    [L1LX.name]: L1LX
  }

  // on mount send up the default layout
  useEffect(() => { props?.availLayouts(stringToFuncMap) }, [])
  // no state yet - pass it up
  useEffect(() => { 
    const containsUndefined = props?.selectedLayout?.includes(undefined)
    if (containsUndefined) {
      props?.setSelectedLayout([L0L0.name, L1L0.name]) 
    }
  }, [])

  return (
    <Container sx={props?.sx}>
      <LayerSelection>
        <div onClick={() => {
          incLayer()
          resetPage()
        }}>
          <LayerPlusSVG style={{
            height: 18,
            width: 18,
            fill: '#ffffff88'
          }}/>
        </div>
        <div>
          <div>Layer {layer}</div>
        </div>
        <div onClick={() => {
          decLayer()
          resetPage()
        }}>
          <LayerMinusSVG style={{
            height: 18,
            width: 18,
            fill: '#ffffff88'
          }}/>
        </div>
      </LayerSelection>

      <SelectionBox>
        <div
          onClick={_ => decPage()}
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
          }}
        >
          <AngleRightSVG style={{
            height: 20,
            width: 20,
            fill: 'white',
            transform: 'rotate(180deg)',
            opacity: 0.5
          }}/>
        </div>
        <div style={{
          display: 'flex',
          overflow: 'hidden',
          alignItems: 'center',
          width: '414px'
        }}>
          <div style={{
            marginLeft: page * -414,
            width: '100%',
            display: 'flex',
            transition: '100ms margin ease-in-out'
          }}>
            {layouts[layer].map((layout, i) => {
              return (
                <LayoutSelectWrapper
                  key={`layout-id=${i}`}
                  style={{ boxShadow: layout?.name === props?.selectedLayout[layer] && `inset 0 0 0 2px ${theme._p_green}` }}
                  onClick={() => {
                    // only op can select layer
                    if (!props?.isOP) return

                    // Set selection given layout
                    props?.setSelectedLayout(props?.selectedLayout?.map((e,i) => i === layer ? layout?.name : e))
                  }}
                >
                  {/* Added isSelector to prevent unwanted rendering/styling for selector */}
                  {(() => {
                    if (props?.isOP) {
                      return layout({ ... props, isSelector: true, slotAssignments: props?.slotAssignments })
                    }
                  })()}
                </LayoutSelectWrapper>
              )
            })}
          </div>
        </div>
        <div
          onClick={_ => incPage()}
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
          }}
        >
          <AngleRightSVG style={{
            height: 20,
            width: 20,
            fill: 'white',
            opacity: 0.5
          }}/>
        </div>
      </SelectionBox>

      <Button
        onClick={_=>props?.onLayerClear(layer)}
        tooltipContents={`Reset Layer ${layer} Assignments`}
        contents={
          <RefreshSVG style={{
            height: 20,
            width: 20,
            fill: 'white'
          }}/>
        }
        backgroundColor={theme._p_blue}
        margin={0}
        padding={0}
        height={'110px'}
        width={'55px'}
      />
    </Container>
  )
}

LayoutSelector.propTypes = {
  selectedLayout: PropTypes.array,
  setSelectedLayout: PropTypes.func,

  slotAssignments: PropTypes.object,

  onSlotSelect: PropTypes.func,
  onLayerClear: PropTypes.func,

  onAnchorRefs: PropTypes.func,

  isOP: PropTypes.bool,

  sx: PropTypes.object,
}
LayoutSelector.defaultProps = {
  selectedLayout: [undefined, undefined],
  setSelectedLayout: () => {},

  slotAssignments: {},

  onSlotSelect: () => {},
  onLayerClear: () => {},
  
  onAnchorRefs: () => {},

  isOP: false,

  sx: {}
}
