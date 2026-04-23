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
  position: relative;

  min-height: 100dvh;
  overflow-x: hidden;

  background-color: #000;

  z-index: 1;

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
