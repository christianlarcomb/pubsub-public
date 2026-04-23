// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { createContext, useState, useContext } from 'react'
import PropTypes from 'prop-types'

// Establishing the context object
const JwtContext = createContext({
  sjwt: null,
  ajwt: null,
  updateSjwt: () => {},
  updateAjwt: () => {}
})

// Defining it with a provider
export const JwtProvider = ({ children }) => {
  const [sjwt, setSjwt] = useState('')
  const [ajwt, setAjwt] = useState('')

  const updateSjwt = (newtoken) => setSjwt(newtoken)
  const updateAjwt = (newtoken) => setAjwt(newtoken)

  return (
    <JwtContext.Provider value={{ sjwt, ajwt, updateSjwt, updateAjwt }}>
      {children}
    </JwtContext.Provider>
  )
}

export function useJwt () {
  const ctx = useContext(JwtContext)
  if (!ctx) throw new Error('useMedia must be used inside <MediaProvider>')
  return ctx
}

JwtProvider.displayName = 'JwtProvider'
JwtProvider.propTypes = {
  children: PropTypes.element
}
