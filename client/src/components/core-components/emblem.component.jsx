// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Emblem
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React from 'react'
import styled from 'styled-components'
import TemplateSVG from '../../assets/svgs/add.svg?react'
import PropTypes from 'prop-types'

const EmblemContainer = styled.div`
  color:   white;
  width:   auto;
  margin:  5px 0;
  padding: 0;

  -webkit-touch-callout: none;
  -webkit-user-select:   none;
  -khtml-user-select:    none;
  -moz-user-select:      none;
  -ms-user-select:       none;
  user-select:           none;
  
  /* Span Across Multiple Columns? */
  grid-template-columns: auto;

  ${props => props.sx}
`

const EmblemWrapper = styled.div`
  display:         flex;
  justify-content: center;
  align-items:     center;
  position:        relative;
  border-radius:   100%;
  background:      radial-gradient(${props => props.colorOne}, ${props => props.colorTwo});
  height:          ${props => props.size};
  width:           ${props => props.size};
  margin:          0 auto;
`

const TextWrapper = styled.div`
  text-align: center;
  color:      white;
  max-width:  160px;
  margin:     0 auto;
`
const TitleWrapper = styled(TextWrapper)`
  font-size: ${props => props.titleSize};
`
const DescriptionWrapper = styled(TextWrapper)`
  font-size: ${props => props.descriptionSize};
  color:     gray;
`

const TemplateSVGStyled = styled(TemplateSVG)`
  height: 35px;
  fill:   white;
`

export default
function Emblem (props) {
  return (
    <EmblemContainer sx={props.sx}>
      {/* Emblem Container */}
      <EmblemWrapper
        colorOne={props.colorOne}
        colorTwo={props.colorTwo}
        size ={props.size}
      >
        { props.icon ? props.icon : <TemplateSVGStyled/> }
      </EmblemWrapper>

      {
        props.title && (
          <>
            <div style={{ height: props.gap }}/>
            <TitleWrapper
              titleSize={props.titleSize}
            >
              {props.title}
            </TitleWrapper>
          </>
        )
      }

      {
        props.description && (
          <>
            <div style={{ height: props.gap }}/>
            <DescriptionWrapper
              descriptionSize={props.descriptionSize}
            >
              {props.description}
            </DescriptionWrapper>
          </>
        )
      }

    </EmblemContainer>
  )
}

Emblem.displayName = 'Emblem'
Emblem.propTypes = {
  margin: PropTypes.string,
  gridColumn: PropTypes.number,
  colorOne: PropTypes.string,
  colorTwo: PropTypes.string,
  size: PropTypes.number,
  icon: PropTypes.element,
  gap: PropTypes.number,
  title: PropTypes.string,
  titleSize: PropTypes.number,
  descriptionSize: PropTypes.number,
  description: PropTypes.string,
  sx: PropTypes.object
}
Emblem.defaultProps = {
  colorOne: '#888888',
  colorTwo: '#666666',
  title: undefined,
  description: undefined,
  icon: undefined,
  size: '70px',
  titleSize: '20px',
  descriptionSize: '14px',
  sx: {}
}
