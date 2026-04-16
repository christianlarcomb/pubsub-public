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
  width: 525px;
  height: auto;
  font-size: 18px;
  gap: 20px;
  margin: 0 auto;
  padding: 40px 0;

  p { margin: 0; }

  & > div {
    position: relative;
  }

  & > div > p:nth-child(2) {
    font-size: 16px;
    opacity: 0.5;
    padding: 4px 0;
    margin: 2px 0;
    margin-left: 25px;
    position: relative;
  }

  & > div > p:nth-child(1) {
    margin-bottom: 4px;
  }

  & > div > p:nth-child(2)::before {
    content: '';
    position: absolute;
    left: -16px;
    bottom: 0;
    width: 3px;
    height: 100%;
    background-color: #8080804b;
  }

  ul {
    margin: 0;
    font-size: 16px;
    opacity: 0.5;
    padding-left: 26px;
  }
`

export default
function Access () {
  const theme = useContext(ThemeContext)

  return (
    <TextContainer theme={theme}>
      <TextBlock>
        <div>
          <p style={{ fontSize: 24 }}>Get Early Access</p>
        </div>

        <div style={{ height: 1, width: '100%', backgroundColor: theme.ashBay }} />

        <div>
          <p>Early Access Overview</p>
          <p>
            PubSub is entering beta — a live test environment focused on creator and viewer stability.
            Access is limited to ensure performance, moderation, and core tools scale correctly.
            Each invite helps shape what comes next.
          </p>
        </div>

        <div>
          <p>Who We’re Looking For</p>
          <ul>
            <li>Creators who want direct control over their streams, podcasts, and chats.</li>
            <li>Viewers who value honest discovery and transparent recommendations.</li>
            <li>Developers, moderators, or designers who believe in the mission and can help refine it.</li>
          </ul>
        </div>

        <div>
          <p>What Participation Means</p>
          <ul>
            <li>Early users get hands-on with beta features and give structured feedback.</li>
            <li>Invited participants may sign a short NDA to protect ongoing development.</li>
            <li>Feedback influences performance, policy, and creator tools directly.</li>
          </ul>
        </div>

        <div>
          <p>How to Request Access</p>
          <p>
            Send a concise email to <a href="mailto:request-early-access@pubsubllc.com" style={{ opacity: 0.7 }}>request-early-access@pubsubllc.com</a>.
            Include your background, what draws you to PubSub, and where you think you can contribute value.
            If your profile aligns with the current beta phase, we’ll reach out.
          </p>
        </div>

        <div>
          <p>Purpose</p>
          <p>
            Early Access isn’t for exclusivity. It’s for calibration.
            The goal is to refine the foundation before scaling — stability, fairness, and clarity first.
          </p>
        </div>
      </TextBlock>
    </TextContainer>
  )
}
