// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/*
* Note: Colors are in descending order from darkest to brightest
*/

export const SECTION_COLORS = Object.freeze({
  signUp: ['#35bd71', '#148d4a'],
  signIn: ['#4b78db', '#1442aa'],
  recovery: ['#35bd71', '#148d4a'],
  guest: ['#9861cd', '#7735bb'],
  homepage: ['#e19350', '#ce7121']
})

export const SUBJECT_COLORS = Object.freeze({
  welcome: ['#35bd71', '#148d4a'],
  safety: ['#4b78db', '#1442aa'],
  legal: ['#e19350', '#ce7121'],
  credentials: ['#9861cd', '#7735bb'],
  verification: ['#cd6161', '#bb3535']
})

export const NOTIFICATION_COLORS = Object.freeze({
  default: '#555555',
  warning: '#e7cc35',
  info: '#e78735',
  error: '#e73535',
  update: '#358be7',
  success: '#1ecc2a'
})

export const MISC_COLORS = Object.freeze({
  requirementRed: '#e81c1c',
  availableGreen: '#49a34f',
  link: {
    default: '#4c94ff',
    hover: '#88b8ff'
  },
  app: {
    primary: 'rgb(111, 49, 200)',
    second: 'rgb(92, 2, 228)'
  },
  disclaimer: {
    borderColor: '#e7cc35',
    backgroundColor: 'rgba(231,204,53,0.12)'
  }
})

export const COLOR_PALETTE = Object.freeze({
  _p_gray: '#303030',
  _p_clubhouse_green: '#3F777B',
  _p_tan: '#FFCCCC',
  _p_maroon: '#7B3030',
  _s_maroon: '#7B303020',
  _p_white: '#ffffff',
  _p_salmon: '#F26060',
  _s_salmon: '#F2606020',
  _p_mustard: '#EBB369',
  _s_mustard: '#EBB36920',
  _p_green: '#61CB2B',
  _s_green: '#60cb2b2e',
  _p_blue: '#5865F2',
  _s_blue: '#5865f22e',
  _p_pink: '#FF9EF2',
  _s_pink: '#ff9ef23b',
  _p_purple: '#6127AD',
  _s_purple: '#9046ff3d',
  _p_orange: '#ffa726',
  _s_orange: '#ffa8263b',
  _p_red: '#FF0000',
  _s_red: '#ff000031',
  _p_yellow: '#e7cc35',
  _s_yellow: '#e7cc353c',
  _p_pubsub: '#aa7aff',
  _s_pubsub: '#ab7aff2a'
})

export const DARK_MONOTONE_COLORS = Object.freeze({
  void: '#000000',
  textino: '#ffffff',
  deeperSpaceBay: '#0a0a0a',
  deepSpaceBay: '#0f0f0f',
  liteSpaceBay: '#141414',
  atmosphericBay: '#1E1E1E',
  ashBay: '#363636',
  composerField: '#363636',
  scrollbarThumb: 'rgba(255, 255, 255, 0.42)',
  scrollbarThumbHover: 'rgba(255, 255, 255, 0.62)',
  scrollbarTrack: 'rgba(0, 0, 0, 0)'
})

export const LIGHT_MONOTONE_COLORS = Object.freeze({
  void: '#ffffff',
  textino: '#26272b',
  deeperSpaceBay: '#e8eaef',
  deepSpaceBay: '#f4f5f8',
  liteSpaceBay: '#f4f5f8',
  atmosphericBay: '#edeef3',
  ashBay: '#c6cad3',
  composerField: '#edeef3',
  scrollbarThumb: 'rgba(38, 39, 43, 0.4)',
  scrollbarThumbHover: 'rgba(38, 39, 43, 0.58)',
  scrollbarTrack: 'rgba(0, 0, 0, 0)'
})

/* Global Theming */
export const DARK_THEME = Object.freeze({
  SECTION_COLORS,
  SUBJECT_COLORS,
  NOTIFICATION_COLORS,
  MISC_COLORS,

  ...COLOR_PALETTE,
  ...DARK_MONOTONE_COLORS
})

export const LIGHT_THEME = Object.freeze({
  SECTION_COLORS,
  SUBJECT_COLORS,
  NOTIFICATION_COLORS,
  MISC_COLORS,

  ...COLOR_PALETTE,
  ...LIGHT_MONOTONE_COLORS
})
