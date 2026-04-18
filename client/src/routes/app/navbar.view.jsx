// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Navbar_Nav
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, {
  useContext
} from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate } from 'react-router-dom'
import PropTypes from 'prop-types'

/* Core-Components */
import Button from '../../components/core-components/button.component.jsx'
import Field from '../../components/core-components/field.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'
import Disclaimer from '../../components/core-components/disclaimer.component.jsx'

/* Cards Navbar */
import AppLogoEmblem from '../../assets/svgs/logo/logo.emblem.svg?react'
import AddSVG from '../../assets/svgs/plus.svg?react'
import SearchSVG from '../../assets/svgs/search.svg?react'
import { Tooltip } from '@mui/material'

import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'

import CardCreateModal from '../../modals/card_create.modal.jsx'
import { emitModalPushEvent } from '../../components/event-components/index.jsx'

const NavBarContainer = styled.div`
  display: flex;
  height:  100%;
  width:   calc(100% - 20px);
  justify-content: space-between;
  align-items: center;
  padding: 0 10px 0 10px;

  -webkit-user-select: none; /* chrome/safari */
  -moz-user-select: none;    /* firefox */
  -ms-user-select: none;     /* ie/edge */
  user-select: none;         /* modern browsers */

  section {
    display: flex;
    
    div {
      margin: 0 8px;
    }
  }
`

export default
function NavBarView (props) {
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()

  const { userState } = useUserReduxState()
  // const [mediaDevicesState] = useAvailableMediaDevicesReduxState()
  // const [selectedMediaDevicesState, setSelectedMediaDevicesState] = useSelectedMediaDevicesReduxState()

  const CardsNavBar = () => {
    return (
      <>
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {/* Left-Hand Buttons */}
          <div style={{ display: 'flex', gap: 5 }}>
            <Button
              sx={{
                '& > button': {
                  height: 40,
                  width: 42,
                  backgroundColor: theme.deepSpaceBay,
                  margin: 0,
                  borderRadius: '0px',
                  borderStyle: 'none !important'
                }
              }}
              contents ={
                <AppLogoEmblem
                  style={{
                    height: 26,
                    fill: theme?.textino
                  }}
                />
              }
              tooltipContents={'Home Page'}
              onClick={() => { navigate('/', { replace: false }) } }
            />
            <Button
              text={'Create'}
              contents={<>
                <AddSVG style={{ height: 14, width: 14 }}/>
                <div style={{ marginLeft: 6, color: theme.textino }}>Create</div>
              </>}
              sx={{
                filter: 'drop-shadow(0 3px 0.25rem rgba(0,0,0,0.15))',
                height: 40,
                '& > button': {
                  height: 40,
                  width: '80px',
                  margin: '0 !important',
                  padding: '0 10px',
                  backgroundColor: `${theme.atmosphericBay} !important`,
                  borderColor: theme.ashBay,
                  borderWidth: 1,
                  '&:hover': {
                    filter: 'brightness(100%) !important',
                    backgroundColor: `${theme.atmosphericBay} !important`
                  }
                }
              }}
              effect={'rainbow-glow'}
              borderRadius={'0px'}
              hoverColor={'blue'}
              onClick={() => emitModalPushEvent(<CardCreateModal/>)}
            />
          </div>

          {/* Center Section */}
          <div style={{ display: 'flex' }}>

            <Tooltip
              title={
                <Disclaimer
                  title={'Tip:'}
                  text={<>
                    <div>You can search <span style={{ color: theme._p_orange, backgroundColor: theme._s_orange }}>#hashtags</span> and <span style={{ color: theme._p_blue, backgroundColor: theme._s_blue }}>@usernames</span> -</div>
                    <div>Press space after entered!</div>
                  </>}
                  sx={{
                    margin: '-10px',
                    borderRadius: 0,
                    backgroundColor: theme.atmosphericBay
                  }}
                />
              }
              placement={'top'}
              disableInteractive={true}
              componentsProps={{ tooltip: { sx: { backgroundColor: theme?.deepSpaceBay, borderColor: theme?.ashBay, color: theme?.textino, borderRadius: 0 } } }}
            >
              <div style={{
                height: 38,
                width: 25,
                borderStyle: 'solid',
                borderWidth: '1px 0 1px 1px',
                backgroundColor: theme.atmosphericBay,
                borderColor: theme.ashBay,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                position: 'relative'
              }}>
                <SearchSVG style={{
                  marginLeft: 10,
                  height: 16,
                  width: 16,
                  fill: theme.textino + 'A0'
                }}/>
              </div>
            </Tooltip>
            <Field
              toggledTags={['mention', 'hashtag']}
              displayCharCount={false}
              initText={'Search...'}
              sx={{
                margin: 0,
                '& > div': {
                  minWidth: '300px !important',
                  maxWidth: '400px !important',
                  minHeight: '38px',
                  borderWidth: '1px 1px 1px 0'
                }
              }}
              onTokensExtracted={props?.stateMirror}
            />
          </div>

          {/* User Selections */}
          <div style={{
            display: 'flex',
            justifyContent: 'right',
            alignItems: 'center',
            gap: 5
          }}>
            <UserBox
              { ...userState }
              tooltipContents={'Profile'}
            />
          </div>
        </div>
      </>
    )
  }

  const CardNavBar = () => {
    return (
      <>
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {/* Left-Hand Buttons */}
          <div style={{ display: 'flex', gap: 5 }}>
            <Button
              sx={{
                '& > button': {
                  height: 40,
                  width: 42,
                  backgroundColor: theme.deepSpaceBay,
                  margin: 0,
                  borderRadius: '0px',
                  borderStyle: 'none !important'
                }
              }}
              contents ={
                <AppLogoEmblem
                  style={{
                    height: 26,
                    fill: theme?.textino
                  }}
                />
              }
              tooltipContents={'Home Page'}
              onClick={() => { navigate('/', { replace: false }) } }
            />
            {/* <Button
              text={'Create'}
              contents={<>
                <AddSVG style={{ height: 14, width: 14 }}/>
                <div style={{ marginLeft: 6, color: theme.textino }}>Create</div>
              </>}
              sx={{
                filter: 'drop-shadow(0 3px 0.25rem rgba(0,0,0,0.15))',
                height: 40,
                '& > button': {
                  height: 40,
                  width: '80px',
                  margin: '0 !important',
                  padding: '0 10px',
                  backgroundColor: `${theme.atmosphericBay} !important`,
                  borderColor: theme.ashBay,
                  borderWidth: 1,
                  '&:hover': {
                    filter: 'brightness(100%) !important',
                    backgroundColor: `${theme.atmosphericBay} !important`
                  }
                }
              }}
              effect={'rainbow-glow'}
              borderRadius={'0px'}
              hoverColor={'blue'}
              onClick={() => emitModalPushEvent(<CardCreateModal/>)}
            /> */}
          </div>

          {/* Center Options */}

          {/* User Selections */}
          <div style={{
            display: 'flex',
            justifyContent: 'right',
            alignItems: 'center',
            gap: 5
          }}>
            <UserBox
              { ...userState }
              tooltipContents={'Profile'}
            />
          </div>
        </div>
      </>
    )
  }

  return (
    <NavBarContainer>
      {(() => {
        switch (props?.navbarType) {
        case 'cards': return CardsNavBar()
        case 'card': return CardNavBar()
        // case 'control-panel': return ControlPanelNavBar()
        }
      })()}
    </NavBarContainer>
  )
}

NavBarView.displayName = 'Navbar'
NavBarView.propTypes = {
  stateMirror: PropTypes.func,
  navbarType: PropTypes.string,
  onClick: PropTypes.func
}
NavBarView.defaultProps = {
  stateMirror: () => {},
  navbarType: '',
  onClick: () => {}
}
