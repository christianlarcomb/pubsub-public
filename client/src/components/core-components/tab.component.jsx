// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useEffect, useMemo, useState } from 'react'
import { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

export default
function TabSelection (props) {
  const theme = useContext(ThemeContext)
  const tabItems = useMemo(() => {
    const values = Array.isArray(props.tabValues) && props.tabValues.length === props.tabs.length
      ? props.tabValues
      : props.tabs.map(tab => tab.toLowerCase())
    return props.tabs.map((label, index) => ({ label, value: values[index] }))
  }, [props.tabs, props.tabValues])

  const initialTab = (props.initTab || tabItems[0]?.value || '').toLowerCase()
  const [tabSelected, setTabSelected] = useState(initialTab)
  const selectedIndex = Math.max(0, tabItems.findIndex(tab => tab.value === tabSelected))
  const tabCount = Math.max(1, tabItems.length)
  const tabGap = 6
  const tabPadding = 4

  useEffect(() => {
    if (typeof props.initTab !== 'string' || props.initTab.length === 0) return
    const nextTab = props.initTab.toLowerCase()
    setTabSelected(prev => prev === nextTab ? prev : nextTab)
  }, [props.initTab])

  return (
    <div
      style={{
        '--tab-count': tabCount,
        '--tab-index': selectedIndex,
        '--tab-gap': `${tabGap}px`,
        '--tab-padding': `${tabPadding}px`,
        position: 'relative',
        display: 'grid',
        gridTemplateColumns: `repeat(${tabCount}, minmax(0, 1fr))`,
        gap: tabGap,
        width: '100%',
        margin: '5px 0',
        padding: tabPadding,
        border: '1px solid rgba(255,255,255,0.14)',
        borderRadius: 10,
        background: 'rgba(255,255,255,0.03)',
        boxSizing: 'border-box',
        overflow: 'hidden',
        ...props?.sx
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: tabPadding,
          left: tabPadding,
          width: 'calc((100% - (var(--tab-padding) * 2) - (var(--tab-gap) * (var(--tab-count) - 1))) / var(--tab-count))',
          height: 34,
          boxSizing: 'border-box',
          border: '1px solid rgba(255,255,255,0.22)',
          borderRadius: 6,
          background: theme?._p_purple || theme?._purple || 'rgba(97,39,173,0.35)',
          transform: 'translateX(calc(var(--tab-index) * (100% + var(--tab-gap))))',
          transition: 'transform 220ms ease',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />
      {tabItems.map((tab, i) => (
        <button
          key={tab.label + '-' + i}
          type='button'
          onClick={() => {
            setTabSelected(tab.value)
            props.stateMirror(tab.value)
          }}
          style={{
            minWidth: 0,
            height: 34,
            position: 'relative',
            zIndex: 1,
            border: '1px solid transparent',
            borderRadius: 6,
            background: 'rgba(255,255,255,0)',
            color: tab.value === tabSelected ? theme?.textino : 'rgba(255,255,255,0.72)',
            fontSize: 12,
            fontWeight: tab.value === tabSelected ? 560 : 460,
            letterSpacing: 0.1,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            overflow: 'hidden',
            transition: 'color 180ms ease, border-color 180ms ease'
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

TabSelection.propTypes = {
  stateMirror: PropTypes.func,
  initTab: PropTypes.string,
  tabs: PropTypes.arrayOf(PropTypes.string),
  tabValues: PropTypes.arrayOf(PropTypes.string),
  sx: PropTypes.object
}
TabSelection.defaultProps = {
  stateMirror: () => {},
  tabs: ['foo', 'bar'],
  tabValues: undefined,
  sx: {}
}
