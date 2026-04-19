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
  overflow-y: scroll;
  overflow-x: hidden;
  height: 100%;
  min-height: 0;
  background-color: #000;
  overscroll-behavior-y: contain;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.34) rgba(255, 255, 255, 0.08);

  &::-webkit-scrollbar {
    width: 10px;
  }

  &::-webkit-scrollbar-track {
    background: rgba(255, 255, 255, 0.08);
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.34);
    border-radius: 999px;
    border: 2px solid rgba(0, 0, 0, 0);
    background-clip: padding-box;
  }

  &::-webkit-scrollbar-thumb:hover {
    background: rgba(255, 255, 255, 0.5);
  }

  user-select: none;
  -webkit-user-select: none; /* Safari */
  -ms-user-select: none;     /* IE10+ */
`

export default
function Index () {
  const theme = useContext(ThemeContext)

  return (
    <IndexContainer theme={theme} data-public-scroll-root='true'>
      <IndexNavBar/>
      <Outlet/>
    </IndexContainer>
  )
}
