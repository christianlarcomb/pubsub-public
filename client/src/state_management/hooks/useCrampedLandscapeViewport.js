// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { useEffect, useState } from 'react'
import { ROTATE_TO_PORTRAIT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

export default
function useCrampedLandscapeViewport (query = ROTATE_TO_PORTRAIT_MEDIA_QUERY) {
  const getMatches = () => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia(query).matches
  }

  const [isCrampedLandscape, setIsCrampedLandscape] = useState(getMatches)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return

    const mediaQueryList = window.matchMedia(query)
    const handleChange = () => setIsCrampedLandscape(mediaQueryList.matches)

    handleChange()
    mediaQueryList.addEventListener?.('change', handleChange)
    mediaQueryList.addListener?.(handleChange)

    return () => {
      mediaQueryList.removeEventListener?.('change', handleChange)
      mediaQueryList.removeListener?.(handleChange)
    }
  }, [query])

  return isCrampedLandscape
}
