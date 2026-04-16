// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React, { useMemo, useState, useEffect, useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import ArrowUpSvg from '../../assets/svgs/up-arrow.svg?react'
const Wrap = styled.div`
  display: flex;
  align-items: stretch;
  align-items: center;
  gap: 5px;
  width: fit-content;
  background-color: ${props => props.theme.deepSpaceBay + 'A0'};
`

const Viewport = styled.div`
  overflow: hidden;
  min-width: 0; /* critical */
  height: auto;
`

const Track = styled.div`
  display: flex;
  gap: ${p => p.$gap}px;
  transition: transform 300ms ease;
  will-change: transform;
  height: auto;
`

const Slot = styled.div`
  flex: 0 0 auto; /* fixed px, no flex-basis calc to cause clipping */
  height: auto;
`

const NavBtn = styled.button`
  background: ${props => props.theme.deepSpaceBay + 'E0'};
  backdrop-filter: blur(50px);
  color: #fff;
  border: none;
  width: 40px;
  cursor: pointer;
  border-radius: 0;
  align-self: stretch;   /* <— fill parent height */
  display: flex;
  align-items: center;
  justify-content: center;
  &:disabled {
    opacity: 0.3;
    cursor: default;
  }
  & > svg {
    fill: #fff;
  }
`

export default function Carousel({
  children,
  visible = 4,
  gap = 16,
  itemWidth = 200,
  step = 1
}) {
  const theme = useContext(ThemeContext)
  const items = React.Children.toArray(children)
  const [idx, setIdx] = useState(0)

  const maxIdx = Math.max(0, items.length - visible)
  useEffect(() => { setIdx(i => Math.min(i, maxIdx)) }, [visible, items.length])

  const stepPx = itemWidth + gap
  const viewportPx = (visible * itemWidth) + (gap * (visible - 1))
  const translate = useMemo(() => `translateX(-${idx * stepPx}px)`, [idx, stepPx])

  const prev = () => setIdx(i => Math.max(0, i - step))
  const next = () => setIdx(i => Math.min(maxIdx, i + step))

  return (
    <Wrap theme={theme}>
      <NavBtn onClick={prev} disabled={idx === 0} theme={theme}>
        <ArrowUpSvg style={{ height: 10, transform: 'rotate(-90deg)' }}/>
      </NavBtn>
      <Viewport style={{ width: `${viewportPx}px` }}>
        <Track $gap={gap} style={{ transform: translate }}>
          {items.map((child, i) => (
            <Slot key={i} style={{ width: `${itemWidth}px` }}>
              {child}
            </Slot>
          ))}
        </Track>
      </Viewport>
      <NavBtn onClick={next} disabled={idx === maxIdx} theme={theme}>
        <ArrowUpSvg style={{ height: 10, transform: 'rotate(90deg)' }}/>
      </NavBtn>
    </Wrap>
  )
}
