// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Selector_Account-Portal
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'

import { useNavigate } from 'react-router-dom'
import { SECTION_COLORS } from '../../constants/themes.constants.js'
import Button from '../../components/core-components/button.component.jsx'
import Emblem from '../../components/core-components/emblem.component.jsx'

/* SVG Imports */
import ArrowSVG from '../../assets/svgs/angle-left.svg?react'
import HomeSVG from '../../assets/svgs/home.svg?react'
import SignInSVG from '../../assets/svgs/sign-in.svg?react'
import SignUpSVG from '../../assets/svgs/sign-up.svg?react'
const HomeSVGStyled = styled(HomeSVG)`
  fill: white;
  height: 35px;
`

const SignInSVGStyled = styled(SignInSVG)`
  fill: white;
  height: 35px;
`

const SignUpSVGStyled = styled(SignUpSVG)`
  fill: white;
  height: 35px;
`

const SELECTIONS = [
  {
    title: 'Home',
    description: 'Go to landing page',
    colors: [SECTION_COLORS.homepage[0], SECTION_COLORS.homepage[1]],
    linkTo: '/',
    svg: <HomeSVGStyled/>,
    rgb: [230, 134, 134],
    callback: () => { }
  },
  {
    title: 'Sign In',
    description: 'Welcome back',
    colors: [SECTION_COLORS.signIn[0], SECTION_COLORS.signIn[1]],
    linkTo: '/account-portal/sign-in',
    svg: <SignInSVGStyled/>,
    rgb: [134, 160, 230],
    callback: () => {}
  },
  {
    title: 'Sign Up',
    description: 'Join',
    colors: [SECTION_COLORS.signUp[0], SECTION_COLORS.signUp[1]],
    linkTo: '/account-portal/sign-up',
    svg: <SignUpSVGStyled/>,
    rgb: [134, 230, 158],
    callback: () => {}
  }
  // {
  //   title: 'Guest',
  //   description: 'Join in on the conversation as a guest.',
  //   colors: [SECTION_COLORS.guest[0], SECTION_COLORS.guest[1]],
  //   linkTo: '/account-portal/guest',
  //   svg: <GuestSVGStyled/>,
  //   callback: () => {}
  // }
]

const SelectionsContainer = styled.div`
  position: relative;
  min-height: 100px;
  min-width: 100px;
  border-style: solid;
  border-width: 2px;
  border-radius: 0px;
  z-index: 1;
  display: flex;
`

export default
function AccountSelector () {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()

  const SelectionStyled = (selection) => (
    <Button
      onClick={() => navigate(selection.linkTo)}
      contents={<div style={{
        display: 'grid',
        width: '100%',
        gridTemplateRows: '1fr auto',
        gap: 20,
        justifyContent: 'center',
        alignItems: 'center '
      }}>
        {/* Images */}
        <div style={{
          height: 'auto',
          width: 150,
          position: 'relative'
        }}>
          <Emblem
            colorOne={selection.colors[0]}
            colorTwo={selection.colors[1]}
            icon={selection.svg}
            sx={{ div: { background: 'none' } }}
          />
        </div>
        {/* Details */}
        <div style={{
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{
            padding: 10,
            margin: '0 auto',
            borderRadius: '0px',
            // borderStyle: 'solid',
            borderWidth: '2px',
            // borderColor: theme.liteSpaceBay,
            // backgroundColor: theme.liteSpaceBay,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 5
          }}>
            <div>{selection.title}</div>
            <ArrowSVG style={{
              fill: 'white',
              height: 10,
              width: 10,
              transform: 'rotate(180deg)'
            }}/>
          </div>
          <div style={{ fontSize: 11, opacity: 0.35, marginTop: 5 }}>{selection.description}</div>
        </div>
      </div>}
      sx={{
        height: 260,
        width: 195,
        '& > button': {
          backgroundColor: 'rgba(0,0,0,0)',
          borderRadius: '0',
          margin: 0,
          padding: 0,
          height: 260,
          width: 195,
          borderStyle: 'none',
          '&:hover': {
            filter: 'brightness(100%)',
            // background: `linear-gradient(rgba(${selection.rgb[0]}, ${selection.rgb[1]}, ${selection.rgb[2]}, 0.603), rgba(0,0,0,0)) !important`,
            background: 'linear-gradient(rgba(255,255,255,0.2), rgba(0,0,0,0)) !important'
          },
          '&:active': {
            filter: 'brightness(90%)'
          }
        }
      }}
    />
  )

  return (
    <SelectionsContainer
      style={{
        backgroundColor: theme.liteSpaceBay,
        borderColor: theme.atmosphericBay,
        overflow: 'hidden'
      }}
    >
      { SELECTIONS.map((obj) => SelectionStyled(obj)) }
      <div style={{
        width: '100%',
        position: 'absolute',
        bottom: 0,
        color: 'white',
        textAlign: 'center',
        opacity: 0.35,
        marginBottom: 8,
        fontSize: 14
      }}>Account Portal</div>
    </SelectionsContainer>
  )
}
