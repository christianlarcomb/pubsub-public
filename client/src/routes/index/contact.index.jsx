// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'

const TextContainer = styled.div`
  height: calc(100% - 80px);
  width: 100%;
  color: ${props => props?.theme?.textino};
  padding-top: 80px;

  display: grid;
  place-items: center;
`

const TextBlock = styled.div`
  display: flex;
  flex-direction: column;
  width: 325px;
  height: auto;
  font-size: 18px;
  gap: 20px;
  padding: 40px 0;

  p { margin: 0; }

  & > div > p:nth-child(2) {
    font-size: 16px;
    opacity: 0.5;
  }
`

export default
function Contact () {
  const theme = useContext(ThemeContext)

  return (
    <TextContainer theme={theme}>
      <TextBlock>
        <div>
          <p style={{ fontSize: 24 }}>Contact Us</p>
        </div>
        <div style={{ height: 1, width: '100%', backgroundColor: theme.ashBay}}/>
        <div>
          <p>General Inquiries</p>
          <p><a href="mailto:contact@pubsubllc.com">contact@pubsubllc.com</a></p>
        </div>
        <div>
          <p>Request Early Access</p>
          <p><a href="mailto:request-early-access@pubsubllc.com">request-early-access@pubsubllc.com</a></p>
        </div>
        <div>
          <p>Report Suspicious Behavior</p>
          <p><a href="mailto:report@pubsubllc.com">report@pubsubllc.com</a></p>
        </div>
        <div>
          <p>Legal Inquiries</p>
          <p><a href="mailto:legal@pubsubllc.com">legal@pubsubllc.com</a></p>
        </div>
        <div>
          <p>Need help using pubsub?</p>
          <p><a href="mailto:help@pubsubllc.com">help@pubsubllc.com</a></p>
        </div>
      </TextBlock>
    </TextContainer>
  )
}
