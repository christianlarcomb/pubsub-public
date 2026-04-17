// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import Button from '../core-components/button.component.jsx'

// All subscription tier SVGs
import Tier1SVG from '../../assets/svgs/access/t1.svg?react'
import Tier2SVG from '../../assets/svgs/access/t2.svg?react'
import Tier3SVG from '../../assets/svgs/access/t3.svg?react'
import Tier4SVG from '../../assets/svgs/access/t4.svg?react'
import Tier5SVG from '../../assets/svgs/access/t5.svg?react'
import Tier6SVG from '../../assets/svgs/access/t6.svg?react'
const AccessSelectorContainer = styled.div`
  display: grid;
  grid-template-columns: 60px 60px 60px 60px 60px 60px;
  grid-template-rows: 60px;
  gap: 4px;
  margin: 0 auto;
  justify-content: center;

  ${props => props.sx}
`

export default
function SelectAccess ({
  onSelect = () => {},
  selection = 0,
  sx = {}
}) {
  const theme = useContext(ThemeContext)

  return (<>
    <AccessSelectorContainer sx={sx}>
      <Button
        contents={<Tier1SVG style={{ height: '56%', width: '56%', fill: theme.textino + (selection !== 0 ? '30' : '') }}/>}
        height={'100%'}
        width={'100%'}
        borderRadius={0}
        borderWidth={2}
        backgroundColor={theme.deepSpaceBay}
        borderColor={selection === 0 ? theme.ashBay : theme.liteSpaceBay}
        margin={0}
        padding={0}
        onClick={() => onSelect(0)}
        tooltipContents={'Tier 1'}
      />
      <Button
        contents={<Tier2SVG style={{ height: '58%', width: '58%', fill: theme.textino + (selection !== 1 ? '30' : '') }}/>}
        height={'100%'}
        width={'100%'}
        borderRadius={0}
        borderWidth={2}
        backgroundColor={theme.deepSpaceBay}
        borderColor={selection === 1 ? theme.ashBay : theme.liteSpaceBay}
        margin={0}
        padding={0}
        onClick={() => onSelect(1)}
        tooltipContents={'Tier 2'}
      />
      <Button
        contents={<Tier3SVG style={{ height: '60%', width: '60%', fill: theme.textino + (selection !== 2 ? '30' : '') }}/>}
        height={'100%'}
        width={'100%'}
        borderRadius={0}
        borderWidth={2}
        backgroundColor={theme.deepSpaceBay}
        borderColor={selection === 2 ? theme.ashBay : theme.liteSpaceBay}
        margin={0}
        padding={0}
        onClick={() => onSelect(2)}
        tooltipContents={'Tier 3'}
      />
      <Button
        contents={<Tier4SVG style={{ height: '62%', width: '62%', fill: theme.textino + (selection !== 3 ? '30' : '') }}/>}
        height={'100%'}
        width={'100%'}
        borderRadius={0}
        borderWidth={2}
        backgroundColor={theme.deepSpaceBay}
        borderColor={selection === 3 ? theme.ashBay : theme.liteSpaceBay}
        margin={0}
        padding={0}
        onClick={() => onSelect(3)}
        tooltipContents={'Tier 4'}
      />
      <Button
        contents={<Tier5SVG style={{ height: '64%', width: '64%', fill: theme.textino + (selection !== 4 ? '30' : '') }}/>}
        height={'100%'}
        width={'100%'}
        borderRadius={0}
        borderWidth={2}
        backgroundColor={theme.deepSpaceBay}
        borderColor={selection === 4 ? theme.ashBay : theme.liteSpaceBay}
        margin={0}
        padding={0}
        onClick={() => onSelect(4)}
        tooltipContents={'Tier 5'}
      />
      <Button
        contents={<Tier6SVG style={{ height: '66%', width: '66%', fill: theme.textino + (selection !== 5 ? '30' : '') }}/>}
        height={'100%'}
        width={'100%'}
        borderRadius={0}
        borderWidth={2}
        backgroundColor={theme.deepSpaceBay}
        borderColor={selection === 5 ? theme.ashBay : theme.liteSpaceBay}
        margin={0}
        padding={0}
        onClick={() => onSelect(5)}
        tooltipContents={'Tier 6'}
      />
    </AccessSelectorContainer>
  </>)
}

SelectAccess.displayName = 'Select Access'
SelectAccess.propTypes = {
  selection: PropTypes.number,
  onSelect: PropTypes.func,
  sx: PropTypes.object
}
