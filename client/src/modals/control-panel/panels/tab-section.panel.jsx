// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import PropTypes from 'prop-types'
import { ThemeContext } from 'styled-components'

import Button from '../../../components/core-components/button.component'

export default
function TabSection (props) {
  const theme = useContext(ThemeContext)
  const [selectedTab, setSelectedTab] = useState(props?.initSelection)

  return (
    <section style={{
      color: theme?.textino,
      margin: '0',
      paddingTop: '20px'
    }}>
      <section style={{
        margin: '0 10px'
      }}>
        <h3 style={{ margin: '5px 0', fontSize: 24 }}>{props.header}</h3>
        <h4 style={{ margin: '3px 0', opacity: 0.5 }}>{props.subHeader}</h4>
      </section>
      <section style={{ marginTop: 0 }}>
        <div style={{ display: 'flex' }}>
          {props?.tabs?.map((tab, i) => (
            <Button
              key={tab + '-' + i}
              onClick={() => { props.onSelect(tab.selection); setSelectedTab(tab.selection) }}
              text={tab.text}
              sx={{
                '& > button': {
                  height: 45,
                  padding: '0 15px',
                  margin: 5,
                  borderRadius: 0,
                  backgroundColor: theme.liteSpaceBay,
                  borderStyle: 'none',
                  color: theme?.textino,
                  opacity: tab?.selection === selectedTab ? 1 : 0.25
                }
              }}
            />
          ))}
        </div>
      </section>

      <div
        style={{
          height: 2,
          backgroundColor: theme.ashBay,
          borderRadius: 0
        }}
      />
    </section>
  )
}

TabSection.displayName = 'Tab Section'
TabSection.propTypes = {
  header: PropTypes.string,
  subHeader: PropTypes.string,
  tabs: PropTypes.arrayOf(PropTypes.objectOf(PropTypes.string)),
  onSelect: PropTypes.func,
  initSelection: PropTypes.string
}
TabSection.defaultProps = {
  header: 'Foo',
  subHeader: 'Bar',
  tabs: [{ text: 'Foo', selection: 'foo' }, { text: 'Bar', selection: 'bar' }],
  onSelect: () => {},
  initSelection: 'foo'
}
