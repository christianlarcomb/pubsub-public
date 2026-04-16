// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import { ThemeContext } from 'styled-components'
import Button from '../../components/core-components/button.component.jsx'
import PropTypes from 'prop-types'

export default
function TabSelection (props) {
  const theme = useContext(ThemeContext)
  const [tabSelected, setTabSelected] = useState(props.initTab)

  return (
    <div style={{
      display: 'flex',
      backgroundColor: theme.atmosphericBay,
      borderRadius: 0,
      borderWidth: 1.5,
      borderStyle: 'solid',
      borderColor: theme?.ashBay,
      margin: '5px 0',
      ...props?.sx
    }}>
      { props.tabs.map((tab, i) => (
        <Button
          key={tab + '-' + i}
          text={tab}
          sx={{
            width: '100%',
            '& > button': {
              margin: 0,
              backgroundColor: tab.toLowerCase() === tabSelected ? theme?.ashBay : theme?.atmosphericBay,
              borderStyle: 'none',
              height: 45,
              borderRadius: '0 !important',
              color: tab.toLowerCase() === tabSelected ? theme?.textino : theme?.textino + '35'
            }
          }}
          onClick={() => {
            const lower_case_state = tab.toLowerCase()
            setTabSelected(lower_case_state)
            props.stateMirror(lower_case_state)
          }}
        />
      )) }
    </div>
  )
}

TabSelection.propTypes = {
  stateMirror: PropTypes.func,
  initTab: PropTypes.string,
  tabs: PropTypes.arrayOf(PropTypes.string),
  sx: PropTypes.object
}
TabSelection.defaultProps = {
  stateMirror: () => {},
  tabs: ['foo', 'bar'],
  sx: {}
}
