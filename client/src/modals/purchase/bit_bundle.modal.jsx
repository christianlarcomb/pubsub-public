// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/* eslint-disable react/prop-types */
import React from 'react'
import styled from 'styled-components'

import StarBitIcon from '../../components/fun-components/star-bits.component.jsx'

const Container = styled.div`
  min-height: 250px;
  width: 235px;
  padding: 15px;

  display: flex;
  align-items: center;
  flex-direction: column;

  // Main Credit/Debit Indicator
  & > div:nth-child(2) {
    & > span {
      font-size: 29px;
    }
    & > span:nth-child(2) {
      opacity: 0.4;
    }

    margin-bottom: 1px;
  }

  // Transition indication
  & > div:nth-child(3) {
    font-size: 15px;
    opacity: 0.4;

    margin-bottom: 12px;
  }

  //
  & > div:nth-child(4) {
    opacity: 0.4;
    font-size: 14px;
  }
`

export default
function BitBundleModal ({
  content={}
}) {
  return (<>
    <Container>
      <StarBitIcon size='65px' sx={{ margin: '35px 0' }}/>
      <div><span>{content?.bits_delta >= 0 ? '+' : ''}{Number(content?.bits_delta).toLocaleString()}</span> <span>bits</span></div>
      <div>{Number(content?.balance_before).toLocaleString()} → {Number(content?.balance_after).toLocaleString()}</div>
      <div>Balance updated</div>
    </Container>
  </>)
}

BitBundleModal.propTypes = {
}
