// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import Button from '../core-components/button.component.jsx'

import { UpgradeAccessOverlay } from './upgrade_access_overlay.component.jsx'

// All subscription tier SVGs
import Tier1SVG from '../../assets/svgs/access/t1.svg?react'
import Tier2SVG from '../../assets/svgs/access/t2.svg?react'
import Tier3SVG from '../../assets/svgs/access/t3.svg?react'
import Tier4SVG from '../../assets/svgs/access/t4.svg?react'
import Tier5SVG from '../../assets/svgs/access/t5.svg?react'
import Tier6SVG from '../../assets/svgs/access/t6.svg?react'
const AccessSelectorContainer = styled.div`
  display: grid;
  grid-template-columns: 60px 60px 60px;
  grid-template-rows: 60px 60px;
  gap: 4px;
  margin: 0 auto;
  justify-content: center;

  ${props => props.sx}
`

export default
function AccessSelector ({
  accessLevel,
  restrictedLevel,
  stateMirror,
  sx,
  displayIcons = false
}) {
  const theme = useContext(ThemeContext)

  const selections = {
    0: {
      label: 'Tier 1',
      icon: <Tier1SVG style={{ height: '56%', width: '56%', fill: theme.textino }}/>,
      color: theme._p_green + (displayIcons ? '20' : '')
    },
    1: {
      label: 'Tier 2',
      icon: <Tier2SVG style={{ height: '58%', width: '58%', fill: theme.textino }}/>,
      color: theme._p_blue + (displayIcons ? '20' : '')
    },
    2: {
      label: 'Tier 3',
      icon: <Tier3SVG style={{ height: '60%', width: '60%', fill: theme.textino }}/>,
      color: theme._p_red + (displayIcons ? '20' : '')
    },
    3: {
      label: 'Tier 4',
      icon: <Tier4SVG style={{ height: '62%', width: '62%', fill: theme.textino }}/>,
      color: theme._p_yellow + (displayIcons ? '20' : '')
    },
    4: {
      label: 'Tier 5',
      icon: <Tier5SVG style={{ height: '64%', width: '64%', fill: theme.textino }}/>,
      color: theme._p_purple + (displayIcons ? '20' : '')
    },
    5: {
      label: 'Tier 6',
      icon: <Tier6SVG style={{ height: '66%', width: '66%', fill: theme.textino }}/>,
      color: theme.textino + (displayIcons ? '20' : '')
    }
  }

  return (<>
    <AccessSelectorContainer sx={sx}>
      {Object.keys(selections).map(tierIdx => {
        tierIdx = Number(tierIdx) // forcing number
        return (
          <UpgradeAccessOverlay
            key={`tier-access-sel=${tierIdx}`}
            accessLevelRequired={tierIdx}
            label={`Upgrade to ${selections[tierIdx]?.label}`}
            disabled={!displayIcons}
          >
            <Button
              contents={displayIcons && selections[tierIdx]?.icon}
              height={'100%'}
              width={'100%'}
              borderRadius={0}
              borderWidth={2}
              backgroundColor={restrictedLevel === tierIdx ? selections[tierIdx]?.color : theme.atmosphericBay}
              borderColor={accessLevel <= tierIdx ? theme._p_green : theme._p_red}
              margin={0}
              padding={0}
              onClick={() => restrictedLevel >= tierIdx && stateMirror(tierIdx)}
              tooltipContents={`${selections[tierIdx]?.label} ${accessLevel <= tierIdx ? 'is invited' : 'is not invited'}`}
            />
          </UpgradeAccessOverlay>
        )
      })}
    </AccessSelectorContainer>
  </>)
}

AccessSelector.displayName = 'Access Selector'
AccessSelector.propTypes = {
  stateMirror: PropTypes.func,
  accessLevel: PropTypes.number,
  restrictedLevel: PropTypes.number,
  displayIcons: PropTypes.bool,
  sx: PropTypes.object
}
AccessSelector.defaultProps = {
  stateMirror: () => {},
  accessLevel: 0,
  restrictedLevel: 0,
  sx: {}
}
