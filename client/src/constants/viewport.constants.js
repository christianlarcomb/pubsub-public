// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

export const MOBILE_VIEWPORT_MAX_WIDTH_PX = 700
export const MOBILE_VIEWPORT_MEDIA_QUERY = `(max-width: ${MOBILE_VIEWPORT_MAX_WIDTH_PX}px)`
export const MOBILE_VIEWPORT_MEDIA = `@media ${MOBILE_VIEWPORT_MEDIA_QUERY}`

/** Account panel etc.: stack multi-column body below this width (CSS px). */
export const DESKTOP_CONTENT_COLLAPSE_WIDTH_PX = 1000
export const DESKTOP_CONTENT_COLLAPSE_MEDIA_QUERY = `(max-width: ${DESKTOP_CONTENT_COLLAPSE_WIDTH_PX}px)`

/** Phone/tablet landscape with too little vertical space (CSS px); tune if overlays fire too early/late. */
export const CRAMPED_LANDSCAPE_MAX_HEIGHT_PX = 520
/** Skip ultra-wide short desktop strips; phone landscape widths usually stay below this. */
export const CRAMPED_LANDSCAPE_MAX_WIDTH_PX = 1100
export const ROTATE_TO_PORTRAIT_MEDIA_QUERY = `(orientation: landscape) and (max-height: ${CRAMPED_LANDSCAPE_MAX_HEIGHT_PX}px) and (max-width: ${CRAMPED_LANDSCAPE_MAX_WIDTH_PX}px)`
