// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useState, useContext } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

import HideSVG from '../../assets/svgs/eye-crossed.svg?react'
import RefreshSVG from '../../assets/svgs/refresh.svg?react'
import { useEffect } from 'react'
import Button from './button.component'

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;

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
  width: 100%;
  background-color: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 8px;
  box-sizing: border-box;
`

const LayoutSelectionShell = styled.div`
  display: flex;
  position: relative;
  border-radius: 11px;
  justify-content: center;
  align-items: center;
  pointer-events: auto;

  &:hover {
    filter: brightness(110%);
    cursor: pointer;
  }
`

const SelectorSlotLabel = styled.div`
  font-size: 9px;
  line-height: 1.15;
  text-align: center;
  color: ${props => props.theme?.textino || '#fff'};
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  word-break: break-word;
  overflow-wrap: anywhere;
`

const LayerSelector = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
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
  min-height: 76px;
  aspect-ratio: 1.45;
  width: 100%;
  background-color: #4C4C4C;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 12px;
  overflow: hidden;
  font-size: 10px;
  line-height: 1.15;

  &:hover {
    cursor: pointer;
    filter: brightness(110%);
  }

  &:active {
    filter: brightness(90%);
  }
`

const DEFAULT_STREAM_LAYOUT = ['L0L0', 'L1LX']

const topLayerSlotStyle = {
  height: '24%',
  aspectRatio: 1.6
}

function LayoutSelection ({ children, id, ...props }) {
  return (
    <LayoutSelectionShell id={id} {...props}>
      <div style={{ position: 'relative', zIndex: 1, pointerEvents: 'none' }}>
        {children}
      </div>
    </LayoutSelectionShell>
  )
}

const determinedSlotLabel = ({
  props,
  layoutLayerSlot
}) => {
  const isSelector = !!props?.isSelector
  const isSlotAssigned = !!props?.slotAssignments?.[layoutLayerSlot]
  const isOP = props?.isOP

  // visual cues only present for host
  if (!isOP) return ''

  if (!isSelector && !isSlotAssigned) {
    return <div style={{ opacity: 0.2 }}>Click to Add Stream</div>
  }

  const label = props?.slotAssignments?.[layoutLayerSlot]?.label
  if (!label) return ''

  if (isSelector) {
    return <SelectorSlotLabel title={label}>{label}</SelectorSlotLabel>
  }

  return label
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
            ...topLayerSlotStyle,
            borderRadius: 6,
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
            ...topLayerSlotStyle,
            borderRadius: 6,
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
  L1LX,
  DEFAULT_STREAM_LAYOUT,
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
      props?.setSelectedLayout(DEFAULT_STREAM_LAYOUT)
    }
  }, [])

  return (
    <Container sx={props?.sx}>
      <LayerSelector>
        <button
          type='button'
          onClick={decLayer}
          style={{
            height: 34,
            borderRadius: 9,
            border: layer === 0 ? `1px solid ${theme?._p_purple}` : '1px solid rgba(255,255,255,0.12)',
            background: layer === 0 ? `${theme?._p_purple}33` : 'rgba(255,255,255,0.04)',
            color: theme?.textino,
            cursor: 'pointer'
          }}
        >
          Base Layer
        </button>
        <button
          type='button'
          onClick={incLayer}
          style={{
            height: 34,
            borderRadius: 9,
            border: layer === 1 ? `1px solid ${theme?._p_purple}` : '1px solid rgba(255,255,255,0.12)',
            background: layer === 1 ? `${theme?._p_purple}33` : 'rgba(255,255,255,0.04)',
            color: theme?.textino,
            cursor: 'pointer'
          }}
        >
          Top Layer
        </button>
      </LayerSelector>

      <SelectionBox>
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
        height={'34px'}
        width={'100%'}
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
