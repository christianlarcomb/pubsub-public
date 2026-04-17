// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import baseConfig from './playwright.config.js';

/**
 * API/CLI Playwright config
 *
 * Thin wrapper over the main config, kept for symmetry with the UI config
 * and to allow future API-only filtering (e.g., grep: /@api/).
 */
export default {
  ...baseConfig,
  // At the moment we just reuse the main behavior (including globalSetup).
};
