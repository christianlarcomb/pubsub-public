// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled from 'styled-components'
import IndexNavBar from './navbar.index.jsx'
import { Outlet } from 'react-router-dom'
import { ThemeContext } from 'styled-components'

const IndexContainer = styled.div`
  overflow-y: auto;
  height: 100%;
  background-color: ${props => props?.theme.deepSpaceBay};

  user-select: none;
  -webkit-user-select: none; /* Safari */
  -ms-user-select: none;     /* IE10+ */
`

export default
function Index () {
  const theme = useContext(ThemeContext)

  return (
    <IndexContainer theme={theme}>
      <IndexNavBar/>
      <Outlet/>
    </IndexContainer>
  )
}
