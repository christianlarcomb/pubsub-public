// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Container
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext } from 'react'
import { useNavigate, Outlet } from 'react-router-dom'
import styled, { ThemeContext } from 'styled-components'

import Button from '../../components/core-components/button.component.jsx'

import PubSubEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'
const AccountPortalContainer = styled.div`
  height:          100vh;
  width:           100vw;
  position:        relative;
  display:         flex;
  justify-content: center;
  align-items:     center;
`

const Wrapper = styled.div`
  position: absolute;
  left: 3px;
  top: 7px;
  fill: white;
  color: white;
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-width: 320px;
  max-width: 1200px;
  padding: 0 20px;
  
  & > ul {
    display: flex;
    align-items: center;
    list-style: none;
    padding: 0;
    margin: 0;
    
    & > li {
      margin: auto 0;
      float:   left;
      padding: 0 6px;
      font-size: 14px;
      
      & > a {
        &:hover {
          cursor: pointer;
          filter: brightness(0.8);
        }
        &:active {
          filter: brightness(0.6);
        }
        all: unset;
      }
    }
  }
`

export default
function AccountPortal () {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  return (
    <AccountPortalContainer
      style={{ backgroundColor: theme.deepSpaceBay }}
    >
      {/* Once all the assets are acquired, insert them here... */}
      <Wrapper>
        <Button
          onClick={() => {
            navigate('/')
          }}
          contents={<>
            <PubSubEmblem style={{ fill: 'white', height: 25 }}/>
          </>}
          sx={{
            height: 30,
            width: 'auto',
            '& > button': {
              backgroundColor: 'rgba(0,0,0,0)',
              borderStyle: 'none'
            }
          }}
        />
      </Wrapper>

      {/* Render the centered Fields */}
      <Outlet/>

    </AccountPortalContainer>
  )
}
