// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useContext, useEffect, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'

import Button from '../../components/core-components/button.component.jsx'

import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import ShowSVG from '../../assets/svgs/views.svg?react'
import HideSVG from '../../assets/svgs/eye-crossed.svg?react'
import UserSVG from '../../assets/svgs/user.svg?react'
import { Tooltip } from '@mui/material'

import { emitNotificationEvent } from '../../components/event-components/index.jsx'

const Container = styled.div`
  min-height: 100px;
  width: 400px;

  position: relative;

  & > div:nth-child(1) {
    background-color: ${props=>props.theme.liteSpaceBay + 'CC'};
    backdrop-filter: blur(10px);
    z-index: 3;
  }
`

const TitleContainer = styled.div`
  width: 100%;

  position: absolute;
  top: 0;
`

const TitleWrapper = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;

  margin: 7px 0;

  padding-left: 12px;
  padding-right: 55px;

  & > div {
    display: flex;
    gap: 4px;
  }
`

const GiftCodeContainer = styled.div`
  max-height: 50vh; // permit scroll
  overflow-y: auto;

  &::-webkit-scrollbar-track {
    margin-top: 59px;
  }
`

const GiftCodeWrapper = styled.div`
  font-size: 13px;
  padding: 0 10px 10px;
  padding-top: 60px;
`

const GiftCode = styled.div`
  min-height: 20px;

  // keep the content & actions split
  display: flex;
  justify-content: space-between;
  align-items: center;
`
const CodeView = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
`

const CodeTextWrapper = styled.div`
  min-width: 200px;

  background-color: ${props => props?.theme.atmosphericBay};
  height: 35px;
  padding: 0 8px;

  display: flex;
  justify-content: center;
  align-items: center;
`

const VisibleCode = styled.div`
  margin: auto 0;
`
const HiddenCode = styled.div`
  opacity: 0.8;
  margin: auto 0;
`

const Divider = styled.div`
  height: 1px;
  width: 100%;
  background-color: ${props => props?.theme.atmosphericBay};
  margin: 6px auto;
`

const splitAndCapitalize = (str) => {
  const tokens = str?.split('_')
  return tokens
    ?.map(s => s.charAt(0).toUpperCase() + s.slice(1))
    ?.join(' ')
}

export default
function AccessGiftModal ({
  action='',
  content={}
}) {
  const theme = useContext(ThemeContext)

  const [isCodeVisible, setIsCodeVisible] = useState({})
  const [showAll, setShowAll] = useState(false)

  // update all according to new showAll state
  useEffect(() => {
    setIsCodeVisible(_ => Array
      .from(
        { length: content?.generated_access_codes?.length },
        () => showAll
      )
    )
  }, [showAll])

  return (<>
    <Container theme={theme}>
      <TitleContainer>
        <TitleWrapper>
          <span>{splitAndCapitalize(action)} ▪︎ Codes</span>
          <div>
            <Button
              contents={showAll ? <HideSVG style={{ fill: 'white', height: 17 }}/> : <ShowSVG style={{ fill: 'white', height: 17 }}/>}
              height={'45px'}
              width={'45px'}
              tooltipContents={showAll ? 'Hide All' : 'Show All'}
              backgroundColor={theme.liteSpaceBay+'C8'}
              borderStyle={'none'}
              margin={'0px'}
              onClick={() => setShowAll(p=>!p)}
            />
            <Button
              contents={<CopySVG style={{ fill: 'white', height: 17 }}/>}
              height={'45px'}
              width={'45px'}
              tooltipContents={'Copy all to Clipboard'}
              backgroundColor={theme.liteSpaceBay+'C8'}
              borderStyle={'none'}
              margin={'0px'}
              onClick={async () => {
                await navigator.clipboard.writeText(content?.generated_access_codes?.map(o=>JSON.stringify({ isClaimed: !!o.consumed_by, code: o.code }))?.join(', '))
                emitNotificationEvent('Copied', 'Copied all Access Gift Code(s) to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
              }}
            />
          </div>
        </TitleWrapper>
      </TitleContainer>

      <GiftCodeContainer>
        <GiftCodeWrapper>
          {content?.generated_access_codes.map(({ consumed_by, code }, i) => (<>
            <GiftCode>
              <div>
                <Tooltip
                  title={!!consumed_by ? 'Claimed' : 'Unclaimed'}
                  placement={'top'}
                  disableInteractive={true}
                  componentsProps={{ tooltip: { sx: { backgroundColor: theme?.deepSpaceBay, borderColor: theme?.ashBay, color: theme?.textino, borderRadius: 0 } } }}
                >
                  <div style={{
                    height: 35,
                    width: 35,
                    backgroundColor: theme.atmosphericBay,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center'
                  }}>
                    <UserSVG style={{ fill: !!consumed_by ? theme.textino : theme.textino+'33', height: 13 }}/>
                  </div>
                </Tooltip>
              </div>

              {/* Content Section */}
              <CodeView>
                <CodeTextWrapper theme={theme}>
                  {isCodeVisible?.[i] ? <VisibleCode>{code}</VisibleCode> : <HiddenCode>■■■■■■■■■■■■-■■■■■■■■■■■■</HiddenCode>}
                </CodeTextWrapper>
                <Button
                  contents={isCodeVisible?.[i] ? <HideSVG style={{ fill: theme.textino+'A0', height: 13 }}/> : <ShowSVG style={{ fill: theme.textino+'A0', height: 13 }}/>}
                  height={'35px'}
                  width={'35px'}
                  tooltipContents={isCodeVisible?.[i] ? 'Hide Code' : 'Show Code'}
                  backgroundColor={theme.atmosphericBay}
                  borderStyle={'none'}
                  onClick={_=>setIsCodeVisible(p=>({...p, [i]: !!p?.[i] ? false : true }))}
                  margin={'0px'}
                />
              </CodeView>

              {/* Actions Section */}
              <div>
                {/* Copy Code */}
                <Button
                  contents={<CopySVG style={{ fill: 'white', height: 14 }}/>}
                  height={'35px'}
                  width={'35px'}
                  tooltipContents={'Copy to Clipboard'}
                  backgroundColor={theme.liteSpaceBay}
                  borderColor={theme.atmosphericBay}
                  margin={'0px'}
                  onClick={async () => {
                    await navigator.clipboard.writeText(JSON.stringify({ isClaimed: !!consumed_by, code }))
                    emitNotificationEvent('Copied', 'Copied Access Gift Code to Clipboard!', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
                  }}
                />
              </div>
            </GiftCode>
            {content?.generated_access_codes?.length !== (i+1) && <Divider theme={theme}/>}
          </>))}
        </GiftCodeWrapper>
      </GiftCodeContainer>
    </Container>
  </>)
}

AccessGiftModal.propTypes = {
}
