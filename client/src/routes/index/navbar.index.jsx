// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name IndexNavBar
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */
import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'

import AppLogoEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'
import Button from '../../components/core-components/button.component.jsx'
import { useJwt } from '../../state_management/contexts/JwtContextProvider.js'

const Container = styled.nav`
  z-index: 9999;
  height: 70px;
  width: calc(100% - 10px);
  position: fixed;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${props => props?.theme?.textino};
  fill: ${props => props?.theme?.textino};
  backdrop-filter: blur(50px);
  background-color: ${props => props.theme.deepSpaceBay + 'D0'};
  margin: 5px;
`

const Wrapper = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-width: 320px;
  max-width: 800px;
  padding: 0 20px;
  
  & > ul {
    display: flex;
    align-items: center;
    list-style: none;
    padding: 0;
    margin: 0;
    gap: 0px;
    
    & > li {
      margin: auto 0;
      float:   left;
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
function IndexNavBar () {
  const theme = useContext(ThemeContext)
  const { sjwt, ajwt } = useJwt()

  return (
    <Container
      theme={theme}
    >
      <Wrapper>
        <ul>
          <li style={{ height: 27, width: 'auto' }}><AppLogoEmblem style={{ height: 27, paddingRight: 5 }}/></li>
        </ul>
        <ul>
          <li>
            <Button
              linkTo={'/'}
              borderWidth={0}
              borderRadius={'0px'}
              padding={'12px'}
              height={'45px'}
              minWidth={100}
              backgroundColor={'rgba(0,0,0,0)'}
              borderColor={theme._p_purple}
              contents={'HOME'}
            />
          </li>
          <li>
            <Button
              linkTo={'about'}
              borderWidth={0}
              borderRadius={'0px'}
              padding={'12px'}
              height={'45px'}
              minWidth={100}
              backgroundColor={'rgba(0,0,0,0)'}
              borderColor={theme._p_purple}
              contents={'ABOUT'}
            />
          </li>
          <li>
            <Button
              linkTo={'contact'}
              borderWidth={0}
              borderRadius={'0px'}
              padding={'12px'}
              height={'45px'}
              minWidth={100}
              backgroundColor={'rgba(0,0,0,0)'}
              borderColor={theme._p_purple}
              contents={'CONTACT'}
            />
          </li>
          <li>
            <Button
              linkTo={'legal'}
              borderWidth={0}
              borderRadius={'0px'}
              padding={'12px'}
              height={'45px'}
              minWidth={100}
              backgroundColor={'rgba(0,0,0,0)'}
              borderColor={theme._p_purple}
              contents={'LEGAL'}
            />
          </li>
          <li>
            <Button
              linkTo={'early-access'}
              borderWidth={0}
              borderRadius={'0px'}
              padding={'12px'}
              height={'45px'}
              minWidth={100}
              backgroundColor={'rgba(0,0,0,0)'}
              borderColor={theme._p_purple}
              contents={'GET ACCESS'}
            />
          </li>
          <li>
            <Button
              linkTo={(sjwt && ajwt) ? 'app' : 'account-portal'}
              margin={'0 0 0 20px'}
              padding={'12px'}
              height={'45px'}
              minWidth={100}
              borderStyle={'none'}
              backgroundColor={theme.liteSpaceBay+'D0'}
              contents={(sjwt && ajwt) ? 'OPEN' : 'LOGIN'}
              sx={{
                '& > button': {
                  outlineStyle: 'solid',
                  outlineColor: theme._p_purple,
                  outlineWidth: 2,
                  outlineOffset: 2
                }
              }}
            />
          </li>
        </ul>
      </Wrapper>
    </Container>
  )
}
