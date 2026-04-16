// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React from 'react'
import PropTypes from 'prop-types'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState'

export default
function PieChart ({ percentage }) {
  const { preferencesState } = usePreferencesReduxState()

  const getColorForPercentage = () => {
    const isDarkMode = preferencesState?.AppConfig_Appearance_Theme === 0
    const white = isDarkMode ? [255, 255, 255] : [50, 50, 50]
    const orange = [255, 165, 0]
    const red = [255, 0, 0]

    let color
    if (percentage > 50) {
      // Stay white until 50%
      color = white
    } else if (percentage > 10) {
      // Fade from white to orange between 50% and 10%
      const ratio = (50 - percentage) / 40
      color = white.map((start, i) => Math.round(start + ratio * (orange[i] - start)))
    } else {
      // Fade from orange to red between 10% and 0%
      const ratio = (10 - percentage) / 10
      color = orange.map((start, i) => Math.round(start + ratio * (red[i] - start)))
    }

    return `rgb(${color[0]}, ${color[1]}, ${color[2]})`
  }

  const polarToCartesian = (centerX, centerY, radius, angleInDegrees) => {
    const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0
    return {
      x: centerX + radius * Math.cos(angleInRadians),
      y: centerY + radius * Math.sin(angleInRadians)
    }
  }

  const describeArc = (x, y, radius, startAngle, endAngle) => {
    const start = polarToCartesian(x, y, radius, endAngle)
    const end = polarToCartesian(x, y, radius, startAngle)
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1'
    return [
      'M', start.x, start.y,
      'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y,
      'L', x, y,
      'Z'
    ].join(' ')
  }

  return (
    <svg width="25" height="25" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="16" fill="rgba(255,255,255,0)" />
      <path fill={getColorForPercentage()} d={describeArc(18, 18, 16, 0, (360 * percentage) / 100)}/>
    </svg>
  )
}

PieChart.displayName = 'Pie Chart'
PieChart.propTypes = {
  percentage: PropTypes.number
}
PieChart.defaultProps = {
  percentage: 99.9
}
